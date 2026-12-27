const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");
const { once } = require("node:events");
const test = require("node:test");

const databaseUrl = process.env.SMARTQUEUE_TEST_DATABASE_URL;

test("booking and auth API against PostgreSQL", { skip: !databaseUrl }, async (t) => {
  process.env.DATABASE_URL = databaseUrl;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.PORT = "0";
  process.env.DB_HOST = "127.0.0.1";
  process.env.DB_PORT = "1";
  const app = require("../app");
  const prisma = require("../src/utils/prisma");
  const { removeExpiredBookingData } = require("../src/services/bookingRetention");

  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    try {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    } finally {
      await prisma.$disconnect();
    }
  });
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  async function request(path, { method = "GET", data, token } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(data && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: data && JSON.stringify(data),
    });
    return { status: response.status, body: await response.json() };
  }

  const runId = randomUUID();
  const date = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  const bookingDate = date.toISOString().slice(0, 10);
  const authData = {
    businessName: "Integration Studio",
    email: `${runId}@example.com`,
    password: randomBytes(18).toString("hex"),
  };
  let token;
  let business;

  await t.test("validates account input, registers, logs in, and checks session", async () => {
    const invalidRegistration = await request("/auth/register", {
      method: "POST",
      data: { ...authData, businessName: "   " },
    });
    assert.equal(invalidRegistration.status, 400);
    const invalidLogin = await request("/auth/login", {
      method: "POST",
      data: { email: 123, password: authData.password },
    });
    assert.equal(invalidLogin.status, 400);

    const registration = await request("/auth/register", { method: "POST", data: authData });
    assert.equal(registration.status, 201);
    business = registration.body.business;

    const denial = await request("/auth/me");
    assert.equal(denial.status, 401);
    const login = await request("/auth/login", { method: "POST", data: authData });
    assert.equal(login.status, 200);
    token = login.body.token;
    const account = await request("/auth/me", { token });
    assert.equal(account.status, 200);
    assert.equal(account.body.user.email, authData.email);
    assert.equal(account.body.businesses[0].role, "OWNER");
  });
  if (!business || !token) return;

  await prisma.business.update({ where: { id: business.id }, data: { timezone: "UTC" } });
  const employee = await prisma.employee.create({
    data: {
      businessId: business.id,
      name: "Test Employee",
      workingHours: {
        create: {
          dayOfWeek: date.getUTCDay(),
          startTime: new Date("1970-01-01T09:00:00Z"),
          endTime: new Date("1970-01-01T17:00:00Z"),
        },
      },
    },
  });
  const service = await prisma.service.create({
    data: {
      businessId: business.id,
      name: "Consultation",
      durationMinutes: 30,
      price: 40,
      employeeServices: { create: { employeeId: employee.id } },
    },
  });
  const customerEmail = `customer-${runId}@example.com`;
  const dashboardPath = "/dashboard/bookings";
  const publicPath = `/public/businesses/${business.slug}/bookings`;
  const createBooking = (path, startTime, contact, bookingToken) =>
    request(path, {
      method: "POST",
      token: bookingToken,
      data: {
        businessId: business.id,
        serviceId: service.id,
        employeeId: employee.id,
        startAt: `${bookingDate}T${startTime}:00.000Z`,
        customerEmail,
        ...contact,
      },
    });

  await t.test("malformed request bodies and record IDs produce client errors", async () => {
    const malformedJson = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });
    assert.equal(malformedJson.status, 400);
    assert.deepEqual(await malformedJson.json(), { message: "Send valid JSON data." });

    const invalidWorkspace = await request("/dashboard?businessId=invalid", { token });
    assert.equal(invalidWorkspace.status, 400);
    const invalidBooking = await request(`${dashboardPath}/invalid`, {
      method: "PATCH",
      token,
      data: { businessId: business.id, status: "CONFIRMED" },
    });
    assert.equal(invalidBooking.status, 400);
    const invalidEmployee = await createBooking(publicPath, "09:00", {
      customerName: "Test Customer",
      employeeId: "invalid",
    });
    assert.equal(invalidEmployee.status, 400);
  });

  await t.test("health and both availability routes use the configured database", async () => {
    const health = await request("/health/database");
    assert.deepEqual(health, { status: 200, body: { database: "connected" } });

    await prisma.timeOff.create({
      data: {
        employeeId: employee.id,
        startAt: new Date(`${bookingDate}T14:15:00Z`),
        endAt: new Date(`${bookingDate}T14:45:00Z`),
      },
    });
    const query = new URLSearchParams({
      businessId: business.id,
      employeeId: employee.id,
      serviceId: service.id,
      date: bookingDate,
    });
    const publicAvailability = `/public/businesses/${business.slug}/availability`;
    const dashboard = await request(`/dashboard/availability?${query}`, { token });
    const publicPage = await request(`${publicAvailability}?${query}`);
    assert.equal(dashboard.status, 200);
    assert.deepEqual(publicPage, dashboard);
    assert.equal(dashboard.body.slots[0].startAt, `${bookingDate}T09:00:00.000Z`);
    assert.ok(!dashboard.body.slots.some(({ startAt }) => startAt === `${bookingDate}T14:30:00.000Z`));

    const duringTimeOff = await createBooking(publicPath, "14:30", { customerName: "Test Customer" });
    assert.equal(duringTimeOff.status, 409);

    query.set("date", "2030-02-30");
    assert.deepEqual(await request(`${publicAvailability}?${query}`), {
      status: 400,
      body: { message: "Choose a valid business date." },
    });
  });

  await t.test("public booking enforces the service assignment mode while staff can book by name", async (assignmentTest) => {
    const registration = await request("/auth/register", {
      method: "POST",
      data: { ...authData, businessName: "Assignment Test Studio", email: `assignment-${authData.email}` },
    });
    assert.equal(registration.status, 201);
    const { business, token } = registration.body;
    const publicBusinessPath = `/public/businesses/${business.slug}`;
    const publicPath = `${publicBusinessPath}/bookings`;
    await prisma.business.update({ where: { id: business.id }, data: { timezone: "UTC" } });
    const specialist = await prisma.employee.create({
      data: {
        businessId: business.id,
        name: "Assignment Test Specialist",
        workingHours: {
          create: {
            dayOfWeek: date.getUTCDay(),
            startTime: new Date("1970-01-01T09:00:00Z"),
            endTime: new Date("1970-01-01T17:00:00Z"),
          },
        },
      },
    });
    const serviceData = {
      businessId: business.id,
      name: "Assignment Test Service",
      durationMinutes: 30,
      price: 30,
      employeeIds: [specialist.id],
    };
    const created = await request("/dashboard/services", {
      method: "POST",
      token,
      data: { ...serviceData, bookingAssignmentMode: "AUTO_ONLY" },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.service.bookingAssignmentMode, "AUTO_ONLY");
    const serviceId = created.body.service.id;
    const dashboardServicePath = `/dashboard/services/${serviceId}`;
    const priceEdit = await request(dashboardServicePath, {
      method: "PATCH", token, data: { ...serviceData, price: 35 },
    });
    assert.equal(priceEdit.status, 200);
    assert.equal(priceEdit.body.service.bookingAssignmentMode, "AUTO_ONLY");
    const publicPage = await request(publicBusinessPath);
    assert.equal(publicPage.body.services.find((item) => item.id === serviceId).bookingAssignmentMode, "AUTO_ONLY");

    const query = `serviceId=${serviceId}&date=${bookingDate}`;
    const named = `employeeId=${specialist.id}`;
    const auto = "assignment=auto";
    const available = `${publicBusinessPath}/availability`;
    const next = `${available}/next`;
    assert.equal((await request(`${available}?${query}&${named}`)).status, 400);
    assert.equal((await request(`${next}?${query}&${named}`)).status, 400);
    assert.equal((await request(`${next}?${query}&${auto}`)).status, 200);
    const slots = await request(`${available}?${query}&${auto}`);
    assert.equal(slots.status, 200);
    assert.equal(slots.body.slots[0].startAt, `${bookingDate}T09:00:00.000Z`);

    const details = { serviceId, customerName: "Assignment Customer", customerEmail };
    const namedBooking = { ...details, employeeId: specialist.id, startAt: slots.body.slots[0].startAt };
    assert.equal((await request(publicPath, { method: "POST", data: namedBooking })).status, 400);
    const automatic = await request(publicPath, {
      method: "POST", data: { ...details, assignment: "auto", startAt: namedBooking.startAt },
    });
    assert.equal(automatic.status, 201);
    assert.equal(automatic.body.booking.employee.name, specialist.name);
    const staffBooking = await request(dashboardPath, {
      method: "POST", token, data: { ...namedBooking, businessId: business.id, startAt: `${bookingDate}T09:30:00Z` },
    });
    assert.equal(staffBooking.status, 201);

    const namedOnly = await request(dashboardServicePath, {
      method: "PATCH", token, data: { ...serviceData, bookingAssignmentMode: "NAMED_ONLY" },
    });
    assert.equal(namedOnly.body.service.bookingAssignmentMode, "NAMED_ONLY");
    assert.equal((await request(`${available}?${query}&${auto}`)).status, 400);
    assert.equal((await request(`${next}?${query}&${auto}`)).status, 400);
    assert.equal((await request(`${available}?${query}&${named}`)).status, 200);
    const startAt = `${bookingDate}T10:00:00Z`;
    assert.equal((await request(publicPath, { method: "POST", data: { ...details, assignment: "auto", startAt } })).status, 400);
    assert.equal((await request(publicPath, { method: "POST", data: { ...namedBooking, startAt } })).status, 201);

    await assignmentTest.test("automatic assignment uses both free specialists and rejects a third booking", async () => {
      const secondSpecialist = await prisma.employee.create({
        data: {
          businessId: business.id,
          name: "Second Assignment Test Specialist",
          workingHours: {
            create: {
              dayOfWeek: date.getUTCDay(),
              startTime: new Date("1970-01-01T11:00:00Z"),
              endTime: new Date("1970-01-01T11:30:00Z"),
            },
          },
        },
      });
      const both = await request(dashboardServicePath, {
        method: "PATCH",
        token,
        data: {
          ...serviceData,
          employeeIds: [specialist.id, secondSpecialist.id],
          bookingAssignmentMode: "BOTH",
        },
      });
      assert.equal(both.status, 200);
      assert.equal(both.body.service.bookingAssignmentMode, "BOTH");
      assert.equal((await request(publicPath, {
        method: "POST", data: { ...namedBooking, startAt: `${bookingDate}T10:30:00Z` },
      })).status, 201);

      const sharedStart = `${bookingDate}T11:00:00.000Z`;
      const before = await request(`${available}?${query}&${auto}`);
      assert.equal(before.status, 200);
      assert.equal(before.body.slots.filter((slot) => slot.startAt === sharedStart).length, 1);

      const results = await Promise.all([1, 2, 3].map((attempt) => request(publicPath, {
        method: "POST",
        data: {
          ...details,
          customerEmail: `assignment-capacity-${attempt}-${customerEmail}`,
          assignment: "auto",
          startAt: sharedStart,
        },
      })));
      assert.deepEqual(results.map(({ status }) => status).sort(), [201, 201, 409]);
      const confirmedNames = results.filter(({ status }) => status === 201)
        .map(({ body }) => body.booking.employee.name).sort();
      assert.deepEqual(confirmedNames, [specialist.name, secondSpecialist.name].sort());

      const after = await request(`${available}?${query}&${auto}`);
      assert.equal(after.status, 200);
      assert.ok(after.body.slots.every((slot) => slot.startAt !== sharedStart));
    });
  });

  await t.test("bookings keep their own names when staff and guests reuse a customer email", async () => {
    const originalContact = { customerName: "Existing Customer", customerPhone: "555-0101" };
    const original = await createBooking(dashboardPath, "09:00", originalContact, token);
    assert.equal(original.status, 201);

    const guest = await createBooking(publicPath, "09:30", {
      customerName: "Guest Provided Name",
      customerPhone: "555-0199",
    });
    assert.equal(guest.status, 201);
    assert.deepEqual(guest.body, {
      booking: {
        serviceName: service.name,
        startAt: `${bookingDate}T09:30:00.000Z`,
        employee: { name: employee.name },
      },
    });
    const existing = await prisma.customer.findUniqueOrThrow({
      where: { businessId_email: { businessId: business.id, email: customerEmail } },
    });
    assert.equal(existing.name, originalContact.customerName);
    assert.equal(existing.phone, originalContact.customerPhone);

    const updated = await createBooking(dashboardPath, "10:00", {
      customerName: "Staff Updated Name",
      customerPhone: "555-0102",
    }, token);
    assert.equal(updated.status, 201);
    assert.equal(updated.body.booking.customer.name, "Staff Updated Name");
    assert.equal(updated.body.booking.customer.phone, "555-0102");

    const range = new URLSearchParams({
      from: `${bookingDate}T09:00:00Z`,
      to: `${bookingDate}T10:30:00Z`,
    });
    const workspace = await request(`/dashboard?${range}`, { token });
    assert.equal(workspace.status, 200);
    const bookings = workspace.body.bookings.filter((booking) => booking.customerId === existing.id);
    assert.deepEqual(bookings.map((booking) => booking.customerName), [
      originalContact.customerName,
      "Guest Provided Name",
      "Staff Updated Name",
    ]);
  });

  await t.test("only one simultaneous guest booking can reserve a slot", async () => {
    const bookings = await Promise.all([
      createBooking(publicPath, "11:00", {
        customerName: "Guest One",
        customerEmail: `one-${runId}@example.com`,
      }),
      createBooking(publicPath, "11:00", {
        customerName: "Guest Two",
        customerEmail: `two-${runId}@example.com`,
      }),
    ]);
    assert.deepEqual(bookings.map((item) => item.status).sort(), [201, 409]);
    const saved = await prisma.booking.findMany({
      where: { businessId: business.id, startAt: new Date(`${bookingDate}T11:00:00Z`) },
      include: { customer: true },
    });
    assert.equal(saved.length, 1);
    assert.match(saved[0].customer.name, /^Guest (One|Two)$/);
  });

  await t.test("simultaneous bookings at different times can reuse a newly created customer", async () => {
    const newEmail = `new-${runId}@example.com`;
    const guest = { customerName: "New Customer", customerEmail: newEmail };
    const bookings = await Promise.all([
      createBooking(publicPath, "13:00", guest),
      createBooking(publicPath, "13:30", guest),
    ]);
    assert.deepEqual(bookings.map((item) => item.status), [201, 201]);

    const saved = await prisma.customer.findUniqueOrThrow({
      where: { businessId_email: { businessId: business.id, email: newEmail } },
      include: { _count: { select: { bookings: true } } },
    });
    assert.equal(saved._count.bookings, 2);
  });

  await t.test("reactivating a cancelled booking returns a conflict if the slot was rebooked", async () => {
    const original = await createBooking(dashboardPath, "12:00", { customerName: "Test Customer" }, token);
    assert.equal(original.status, 201);
    const statusPath = `${dashboardPath}/${original.body.booking.id}`;
    const changeStatus = (status) => request(statusPath, {
      method: "PATCH",
      token,
      data: { businessId: business.id, status },
    });
    assert.equal((await changeStatus("CANCELLED")).status, 200);
    assert.equal((await createBooking(publicPath, "12:00", { customerName: "Test Customer" })).status, 201);

    const conflict = await changeStatus("CONFIRMED");
    assert.deepEqual(conflict, {
      status: 409,
      body: { message: "This employee already has a booking at that time." },
    });
    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: original.body.booking.id },
    });
    assert.equal(booking.status, "CANCELLED");
  });

  await t.test("dashboard upcoming bookings span weeks and exclude cancelled and past appointments", async () => {
    const active = await createBooking(dashboardPath, "16:00", { customerName: "Upcoming Client" }, token);
    const past = await createBooking(dashboardPath, "16:30", { customerName: "Past Client" }, token);
    assert.equal(active.status, 201);
    assert.equal(past.status, 201);
    await prisma.booking.update({
      where: { id: active.body.booking.id },
      data: { createdAt: new Date(Date.now() - 40 * 86_400_000) },
    });
    await prisma.booking.update({
      where: { id: past.body.booking.id },
      data: {
        startAt: new Date(Date.now() - 86_400_000),
        endAt: new Date(Date.now() - 86_400_000 + 30 * 60_000),
      },
    });
    const range = new URLSearchParams({
      from: new Date(Date.now() - 14 * 86_400_000).toISOString(),
      to: new Date(Date.now() - 7 * 86_400_000).toISOString(),
    });
    const workspace = await request(`/dashboard?${range}`, { token });
    assert.equal(workspace.status, 200);
    assert.equal(workspace.body.bookings.length, 0);
    assert.ok(workspace.body.upcomingBookings.some(({ id }) => id === active.body.booking.id));
    assert.ok(!workspace.body.recentBookings.some(({ id }) => id === active.body.booking.id));
    assert.ok(workspace.body.recentBookings.some(({ id }) => id === past.body.booking.id));
    assert.ok(workspace.body.upcomingBookings.every(({ startAt, status }) =>
      new Date(startAt) > new Date() && ["PENDING", "CONFIRMED"].includes(status),
    ));
  });

  await t.test("dashboard queries today's bookings independently of the chosen week", async () => {
    const customer = await prisma.customer.findUniqueOrThrow({
      where: { businessId_email: { businessId: business.id, email: customerEmail } },
    });
    const entries = [
      ["2020-10-24T20:45:00Z", "COMPLETED"],
      ["2020-10-24T21:00:00Z", "CONFIRMED"],
      ["2020-10-25T10:00:00Z", "NO_SHOW"],
      ["2020-10-25T12:00:00Z", "CANCELLED"],
      ["2020-10-25T22:00:00Z", "CONFIRMED"],
    ].map(([timestamp, status]) => ({
      id: randomUUID(),
      businessId: business.id,
      employeeId: employee.id,
      serviceId: service.id,
      customerId: customer.id,
      customerName: customer.name,
      serviceName: service.name,
      durationMinutes: 30,
      price: 40,
      status,
      startAt: new Date(timestamp),
      endAt: new Date(Date.parse(timestamp) + 30 * 60_000),
    }));
    await prisma.booking.createMany({ data: entries });

    const query = new URLSearchParams({
      from: "2020-10-26T00:00:00Z",
      to: "2020-11-02T00:00:00Z",
      todayFrom: "2020-10-24T21:00:00Z",
      todayTo: "2020-10-25T22:00:00Z",
    });
    const workspace = await request(`/dashboard?${query}`, { token });
    assert.equal(workspace.status, 200);
    assert.deepEqual(workspace.body.bookings, []);
    assert.deepEqual(workspace.body.todaysBookings.map(({ id }) => id), [entries[1].id, entries[2].id]);
    assert.equal(workspace.body.todaysBookings[0].customer.id, customer.id);

    query.delete("todayTo");
    const incompleteRange = await request(`/dashboard?${query}`, { token });
    assert.equal(incompleteRange.status, 400);
  });

  await t.test("workspace membership scopes booking changes and preserves staff permissions", async () => {
    const otherAccount = await request("/auth/register", {
      method: "POST",
      data: { ...authData, businessName: "Other Studio", email: `other-${runId}@example.com` },
    });
    assert.equal(otherAccount.status, 201);
    const otherToken = otherAccount.body.token;
    const otherBusiness = otherAccount.body.business;

    const booking = await createBooking(dashboardPath, "15:00", { customerName: "Test Customer" }, token);
    assert.equal(booking.status, 201);

    const outsideWorkspace = await createBooking(
      dashboardPath, "15:30", { customerName: "Test Customer" }, otherToken,
    );
    assert.equal(outsideWorkspace.status, 404);
    const outsideBooking = await request(`${dashboardPath}/${booking.body.booking.id}`, {
      method: "PATCH",
      token: otherToken,
      data: { businessId: otherBusiness.id, status: "CANCELLED" },
    });
    assert.deepEqual(outsideBooking, {
      status: 404,
      body: { message: "Booking not found in this workspace." },
    });

    await prisma.businessMember.create({
      data: { businessId: business.id, userId: otherAccount.body.user.id, role: "STAFF" },
    });
    const changeSettings = await request("/dashboard/employees", {
      method: "POST",
      token: otherToken,
      data: { businessId: business.id, name: "Test Employee" },
    });
    assert.equal(changeSettings.status, 403);
    const staffBooking = await createBooking(
      dashboardPath, "15:30", { customerName: "Test Customer" }, otherToken,
    );
    assert.equal(staffBooking.status, 201);
  });

  await t.test("dashboard date picker lists days with bookable times in the requested month", async () => {
    const query = new URLSearchParams({
      businessId: business.id,
      employeeId: employee.id,
      serviceId: service.id,
      month: bookingDate.slice(0, 7),
    });
    const path = `/dashboard/availability/dates?${query}`;
    const available = await request(path, { token });
    assert.equal(available.status, 200);
    assert.ok(available.body.dates.includes(bookingDate));
    assert.ok(available.body.dates.every((day) => new Date(day).getUTCDay() === date.getUTCDay()));

    await prisma.timeOff.create({
      data: {
        employeeId: employee.id,
        startAt: new Date(`${bookingDate}T09:00:00Z`),
        endAt: new Date(`${bookingDate}T17:00:00Z`),
      },
    });
    const blocked = await request(path, { token });
    assert.deepEqual(blocked, {
      status: 200,
      body: { dates: available.body.dates.filter((day) => day !== bookingDate) },
    });

    query.set("month", "2026-13");
    const invalid = await request(`/dashboard/availability/dates?${query}`, { token });
    assert.equal(invalid.status, 400);
  });

  await t.test("public booking finds the next bookable date after a full day", async () => {
    const query = new URLSearchParams({ employeeId: employee.id, serviceId: service.id, date: bookingDate });
    const path = `/public/businesses/${business.slug}/availability/next`;
    const nextWeek = new Date(`${bookingDate}T00:00:00Z`);
    nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
    assert.deepEqual(await request(`${path}?${query}`), {
      status: 200,
      body: { date: nextWeek.toISOString().slice(0, 10) },
    });

    query.set("employeeId", randomUUID());
    assert.deepEqual(await request(`${path}?${query}`), { status: 200, body: { date: null } });
    query.set("date", "2026-02-30");
    assert.equal((await request(`${path}?${query}`)).status, 400);
  });

  await t.test("retention removes old guest details, preserves reporting and keeps newer bookings linked", async () => {
    const now = new Date();
    const cutoff = now.getTime() - 90 * 24 * 60 * 60 * 1000;
    const repeatGuest = await prisma.customer.create({
      data: { businessId: business.id, name: "Repeat Guest", email: `repeat-${runId}@example.com`, phone: "555-0101" },
    });
    const formerGuest = await prisma.customer.create({
      data: { businessId: business.id, name: "Former Guest", email: `former-${runId}@example.com` },
    });
    const createBooking = (customer, end, status) => prisma.booking.create({
      data: {
        businessId: business.id,
        employeeId: employee.id,
        serviceId: service.id,
        customerId: customer.id,
        customerName: customer.name,
        customerNotes: "Customer phone written in notes",
        internalNotes: "Contact this guest",
        serviceName: service.name,
        price: service.price,
        durationMinutes: service.durationMinutes,
        status,
        startAt: new Date(end - service.durationMinutes * 60 * 1000),
        endAt: new Date(end),
      },
    });
    const expired = await createBooking(repeatGuest, cutoff, "COMPLETED");
    const oldCancellation = await createBooking(formerGuest, cutoff - 60 * 60 * 1000, "CANCELLED");
    const justInsideRetention = await createBooking(repeatGuest, cutoff + 1, "COMPLETED");
    const upcoming = await createBooking(repeatGuest, now.getTime() + 30 * 24 * 60 * 60 * 1000, "CONFIRMED");
    await prisma.notification.create({
      data: { bookingId: expired.id, type: "BOOKING_CONFIRMATION", recipientEmail: repeatGuest.email },
    });

    assert.ok(await removeExpiredBookingData(now) >= 2);
    for (const original of [expired, oldCancellation]) {
      const saved = await prisma.booking.findUniqueOrThrow({ where: { id: original.id }, include: { customer: true } });
      assert.equal(saved.customer, null);
      assert.equal(saved.customerName, null);
      assert.equal(saved.customerNotes, null);
      assert.equal(saved.internalNotes, null);
      assert.equal(saved.status, original.status);
      assert.equal(saved.serviceName, original.serviceName);
      assert.equal(saved.durationMinutes, original.durationMinutes);
      assert.deepEqual(saved.startAt, original.startAt);
      assert.deepEqual(saved.endAt, original.endAt);
      assert.deepEqual(saved.price, original.price);
    }
    assert.equal(await prisma.notification.count({ where: { bookingId: expired.id } }), 0);
    assert.equal(await prisma.customer.findUnique({ where: { id: formerGuest.id } }), null);
    for (const booking of [justInsideRetention, upcoming]) {
      const saved = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id }, include: { customer: true } });
      assert.equal(saved.customerName, repeatGuest.name);
      assert.equal(saved.customer.email, repeatGuest.email);
      assert.equal(saved.customer.phone, repeatGuest.phone);
    }
    assert.equal(await removeExpiredBookingData(now), 0);
  });
});
