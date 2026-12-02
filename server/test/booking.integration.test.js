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

  await t.test("guest confirmation omits contact details and preserves an existing customer", async () => {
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
});
