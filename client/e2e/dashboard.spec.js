import { Buffer } from "node:buffer";
import { expect, test } from "@playwright/test";

const employeeId = "employee-test";
const serviceId = "service-test";
const businessId = "business-test";

function makeBooking() {
  const startAt = new Date(Date.now() + 60 * 60 * 1000);
  const endAt = new Date(startAt.getTime() + 30 * 60 * 1000);
  return {
    id: "booking-test",
    businessId,
    customer: {
      id: "customer-test",
      name: "Alex Client",
      email: "alex@example.com",
      phone: "555-0101",
    },
    employeeId,
    employee: { id: employeeId, name: "Mari Kas" },
    serviceId,
    serviceName: "Consultation",
    durationMinutes: 30,
    price: "25.00",
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    status: "PENDING",
    createdAt: new Date().toISOString(),
  };
}

function makeWorkspace() {
  const employee = {
    id: employeeId,
    name: "Mari Kas",
    isActive: true,
    workingHours: Array.from({ length: 7 }, (_, dayOfWeek) => {
      const regularHours = {
        id: `hours-${dayOfWeek}`,
        employeeId,
        dayOfWeek,
        startTime: new Date("1970-01-01T09:00:00.000Z").toISOString(),
        endTime: new Date("1970-01-01T17:00:00.000Z").toISOString(),
      };
      return dayOfWeek === 1
        ? [
            {
              ...regularHours,
              id: "hours-monday-morning",
              endTime: new Date("1970-01-01T12:00:00.000Z").toISOString(),
            },
            {
              ...regularHours,
              id: "hours-monday-afternoon",
              startTime: new Date("1970-01-01T13:00:00.000Z").toISOString(),
            },
          ]
        : [regularHours];
    }).flat(),
    employeeServices: [],
  };

  const booking = makeBooking();
  return {
    user: {
      id: "user-test",
      name: "Alex Admin",
      email: "alex.admin@example.com",
    },
    membership: { role: "OWNER" },
    business: {
      id: businessId,
      name: "Demo Studio",
      slug: "demo-shop",
      timezone: "Europe/Tallinn",
      currency: "EUR",
    },
    employees: [employee],
    services: [
      {
        id: serviceId,
        name: "Consultation",
        color: "#216b53",
        durationMinutes: 30,
        price: "25.00",
        isActive: true,
        employeeServices: [
          {
            employeeId,
            employee: { id: employeeId, name: employee.name, isActive: true },
          },
        ],
      },
    ],
    bookings: [booking],
    recentBookings: [booking],
    waitingList: [],
  };
}

async function openDashboard(page, workspace = makeWorkspace()) {
  await page.addInitScript(() => {
    window.localStorage.setItem("smartQueueToken", "playwright-test-token");
  });
  await page.route("**/api/dashboard?*", async (route) => {
    await route.fulfill({ json: workspace });
  });
  await page.route("**/api/dashboard/availability?*", async (route) => {
    const url = new URL(route.request().url());
    const date = url.searchParams.get("date");
    await route.fulfill({
      json: {
        slots: [
          {
            startAt: `${date}T08:00:00.000Z`,
            endAt: `${date}T08:30:00.000Z`,
          },
          {
            startAt: `${date}T08:30:00.000Z`,
            endAt: `${date}T09:00:00.000Z`,
          },
        ],
      },
    });
  });
  await page.route(
    "**/api/dashboard/employees/*/working-hours",
    async (route) => {
      await route.fulfill({ json: { workingHours: [] } });
    },
  );
  await page.route("**/api/dashboard/bookings", async (route) => {
    await route.fulfill({
      status: 409,
      json: { message: "This time is no longer available. Choose another slot." },
    });
  });
  await page.goto("/dashboard");
  await expect(page.locator(".dashboard-calendar-toolbar h2")).toBeVisible();
}

test("calendar view toggles and unread booking notification opens booking details", async ({
  page,
}) => {
  await openDashboard(page);
  const logo = page.locator(".dashboard-brand-logo");
  await expect(logo).toHaveAttribute("src", /\/SQcal(?:-[\w-]+)?\.svg$/);
  expect((await logo.boundingBox()).width).toBeGreaterThan(32);
  const toolbarDate = page.locator(".dashboard-calendar-toolbar h2");
  await expect(toolbarDate).toContainText("–");
  const calendarHeadings = page.locator(".dashboard-calendar").getByRole("heading");
  await page.getByRole("button", { name: "Päevavaade" }).click();
  await expect(toolbarDate).not.toContainText("–");
  await expect(calendarHeadings).toHaveCount(2);
  await expect(
    page.getByRole("button", { name: "Nädalavaade" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Nädalavaade" }).click();
  await expect(toolbarDate).toContainText("–");
  await expect(calendarHeadings).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Päevavaade" })).toBeVisible();

  const notifications = page.getByRole("button", { name: /Teavitused/ });
  await expect(notifications.locator(".notification-dot")).toBeVisible();
  await notifications.click();
  const popover = page.getByRole("dialog", { name: "Uued broneeringud" });
  await expect(popover.getByText("Alex Client")).toBeVisible();
  await popover.getByRole("button", { name: /Alex Client/ }).click();
  await expect(
    page.getByRole("dialog", { name: "Broneeringu üksikasjad" }),
  ).toBeVisible();
});

test("booking modal offers times and displays a server conflict inside the modal", async ({
  page,
}) => {
  await openDashboard(page);
  await page.getByRole("button", { name: "Uus broneering" }).click();
  const dialog = page.getByRole("dialog", { name: "Uus broneering" });

  await dialog.getByLabel("Kliendi nimi").fill("Test Customer");
  await dialog.getByLabel("Kliendi e-post").fill("test@example.com");
  await dialog.getByLabel("Vali teenus").selectOption(serviceId);
  await dialog.getByLabel("Vali töötaja").selectOption(employeeId);
  const firstSlot = dialog.locator(".available-time-option").first();
  await expect(firstSlot).toBeVisible();
  await firstSlot.click();
  await dialog.getByRole("button", { name: "Loo broneering" }).click();

  await expect(dialog.getByRole("alert")).toHaveText(
    "See aeg pole enam saadaval. Vali uus aeg.",
  );
});

test("the bookings list changes week without displaying stale rows", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const firstWorkspaceRequest = page.waitForRequest("**/api/dashboard?*");
  await openDashboard(page);
  const initialQuery = new URL((await firstWorkspaceRequest).url()).searchParams;
  await page.getByRole("navigation").getByRole("button", { name: "Broneeringud" }).click();
  await expect(page.getByRole("heading", { name: "Broneeringud" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Alex Client/ })).toBeVisible();
  const tableRegion = page.getByRole("region", { name: "Broneeringute tabel" });
  expect(await tableRegion.evaluate((region) => region.scrollWidth > region.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  const laterWorkspace = makeWorkspace();
  laterWorkspace.bookings[0].customer.name = "Next Week Customer";
  let releaseResponse;
  const deferred = new Promise((resolve) => { releaseResponse = resolve; });
  await page.route("**/api/dashboard?*", async (route) => {
    await deferred;
    await route.fulfill({ json: laterWorkspace });
  });

  try {
    const nextRequest = page.waitForRequest("**/api/dashboard?*");
    const bookingsSection = page.getByRole("region", { name: "Broneeringud", exact: true });
    await bookingsSection.getByRole("button", { name: /järgmine/i }).click();
    const nextQuery = new URL((await nextRequest).url()).searchParams;
    const days = (new Date(nextQuery.get("from")) - new Date(initialQuery.get("from"))) / 86_400_000;
    expect(Math.round(days)).toBe(7);
    await expect(page.getByRole("row", { name: /Alex Client/ })).toHaveCount(0);
    await expect(bookingsSection.getByRole("status")).toBeVisible();
  } finally {
    releaseResponse();
  }
  await expect(page.getByRole("row", { name: /Next Week Customer/ })).toBeVisible();

  await page.route("**/api/dashboard?*", (route) =>
    route.fulfill({ status: 503, json: { message: "Could not load the workspace." } }),
  { times: 1 });
  const bookingsSection = page.getByRole("region", { name: "Broneeringud", exact: true });
  await bookingsSection.getByRole("button", { name: /järgmine/i }).click();
  await expect(bookingsSection.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("row", { name: /Next Week Customer/ })).toHaveCount(0);
  await bookingsSection.getByRole("alert").getByRole("button").click();
  await expect(page.getByRole("row", { name: /Next Week Customer/ })).toBeVisible();
});

test("availability settings allow adding multiple work intervals", async ({
  page,
}) => {
  await openDashboard(page);
  await page.getByRole("button", { name: "Saadavus" }).click();
  await expect(
    page.getByRole("heading", { name: "Töötajad" }),
  ).toBeVisible();

  const employeeSchedule = page.locator(".employee-schedule-card").first();
  await expect(employeeSchedule.locator(".working-hours-row")).toHaveCount(0);
  await employeeSchedule.locator("summary").click();
  const scheduleDays = employeeSchedule.locator(".availability-schedule-day");
  await expect(scheduleDays.first()).toContainText("esmaspäev");
  await expect(scheduleDays.last()).toContainText("pühapäev");
  await expect(scheduleDays.first()).toContainText("09:00–12:00, 13:00–17:00");
  const inlineSaveRequest = page.waitForRequest(
    (request) =>
      request.url().includes("/working-hours") && request.method() === "PUT",
  );
  await scheduleDays.first().getByRole("button", { name: /Muuda/ }).click();
  await page.getByLabel("Esmaspäev Algus 1").fill("08:30");
  await page.getByLabel("Esmaspäev Lõpp 1").fill("12:00");
  await page.getByRole("button", { name: "Salvesta", exact: true }).click();
  const inlineRequest = await inlineSaveRequest;
  expect(
    inlineRequest
      .postDataJSON()
      .intervals.filter((interval) => interval.dayOfWeek === 1)
      .map(({ startTime, endTime }) => [startTime, endTime]),
  ).toEqual([
    ["08:30", "12:00"],
    ["13:00", "17:00"],
  ]);

  await page.getByLabel("Keel: English").click();
  await expect(scheduleDays.first()).toContainText("Sunday");
  await expect(scheduleDays.last()).toContainText("Saturday");
  await page.getByLabel("Language: Eesti").click();
  const sunday = scheduleDays.last();
  await sunday.getByRole("button", { name: /Muuda/ }).click();
  const sundayInputs = sunday.locator("input[type='time']");
  await expect(sundayInputs).toHaveCount(2);
  await sunday.getByRole("button", { name: /Lisa tööaeg/ }).click();
  await expect(sundayInputs).toHaveCount(4);
  await sundayInputs.nth(1).fill("12:00");
  await sundayInputs.nth(2).fill("13:00");
  await sundayInputs.nth(3).fill("17:00");
  const inlineSaveButton = sunday.getByRole("button", {
    name: "Salvesta",
    exact: true,
  });
  const saveButtonBox = await inlineSaveButton.boundingBox();
  expect(saveButtonBox.width).toBeLessThan(160);
  expect(saveButtonBox.height).toBeLessThan(44);
  const saveRequest = page.waitForRequest(
    (request) =>
      request.url().includes("/working-hours") && request.method() === "PUT",
  );
  await inlineSaveButton.click();
  const request = await saveRequest;
  const intervals = request.postDataJSON().intervals;
  expect(
    intervals
      .filter((interval) => interval.dayOfWeek === 0)
      .map(({ startTime, endTime }) => [startTime, endTime]),
  ).toEqual([
    ["09:00", "12:00"],
    ["13:00", "17:00"],
  ]);
});

test("customer page settings are visible in the dashboard and persist", async ({
  page,
}) => {
  await openDashboard(page);
  const updatedBusiness = {
    ...makeWorkspace().business,
    address: "Pärnu mnt 10, Tallinn",
    heroWelcome: "Tere tulemast",
    heroTitle: "Sinu lemmikstuudio",
  };
  await page.route("**/api/dashboard/public-page", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.heroWelcome).toBe("Tere tulemast");
    expect(body.heroTitle).toBe("Sinu lemmikstuudio");
    await route.fulfill({ json: { business: updatedBusiness } });
  });

  await page.getByRole("button", { name: "Kliendileht" }).click();
  await expect(page.getByRole("heading", { name: "Välimus" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Ava lehe eelvaade/ })).toHaveAttribute(
    "href",
    "/business/demo-shop",
  );
  await page.getByLabel("Aadress", { exact: true }).fill("Pärnu mnt 10, Tallinn");
  await page.getByLabel("Päise tervitustekst").fill("Tere tulemast");
  await page.getByLabel("Päise pealkiri").fill("Sinu lemmikstuudio");
  await page.getByRole("button", { name: "Salvesta leht" }).click();
  await expect(page.getByRole("status")).toContainText("Kliendilehe seaded salvestatud.");
});

test("employee and service descriptions can be edited and employees removed", async ({
  page,
}) => {
  const workspace = makeWorkspace();
  workspace.employees.push({
    id: "employee-new",
    name: "Kaisa New",
    isActive: true,
    workingHours: [],
    employeeServices: [],
  });
  await openDashboard(page, workspace);
  const employeePayloads = [];
  const servicePayloads = [];
  const serviceDeletePayloads = [];
  await page.route("**/api/dashboard/employees/*", async (route) => {
    if (route.request().method() === "DELETE") {
      await route.fulfill({ json: { message: "Employee removed." } });
      return;
    }
    employeePayloads.push(route.request().postDataJSON());
    await route.fulfill({ json: { employee: makeWorkspace().employees[0] } });
  });
  await page.route("**/api/dashboard/services/*", async (route) => {
    if (route.request().method() === "DELETE") {
      serviceDeletePayloads.push(route.request().postDataJSON());
      workspace.services = [];
      await route.fulfill({ json: { message: "Service removed." } });
      return;
    }
    servicePayloads.push(route.request().postDataJSON());
    await route.fulfill({ json: { service: makeWorkspace().services[0] } });
  });

  await page.getByRole("button", { name: "Saadavus" }).click();
  const employeeRow = page.locator(".availability-list-row").first();
  await employeeRow.getByLabel(/Veel toiminguid/).click();
  await page.getByRole("button", { name: "Muuda" }).click();
  await page.getByLabel("Töötaja tutvustus").fill("Personaalne teenindus");
  await page.getByRole("button", { name: "Salvesta" }).click();
  await expect.poll(() => employeePayloads.length).toBe(1);
  expect(employeePayloads[0].description).toBe("Personaalne teenindus");

  const serviceRow = page.locator(".availability-list-row").filter({
    hasText: "Consultation",
  });
  await serviceRow.getByLabel(/Veel toiminguid/).click();
  await page.getByRole("button", { name: "Muuda" }).click();
  const serviceCheckbox = page.locator(".checkbox-label input[type='checkbox']").last();
  await expect(serviceCheckbox).toHaveCSS("width", "16px");
  await expect(serviceCheckbox).toHaveCSS("height", "16px");
  await expect(page.getByLabel("Teenuse kirjeldus")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await page.getByLabel("Teenuse kirjeldus").fill("Rahulik konsultatsioon");
  await page.getByLabel("Kestus (min)").fill("45");
  await page.getByLabel("Hind (€)").fill("30.50");
  await page.getByRole("checkbox", { name: "Kaisa New" }).check();
  await page.locator(".service-color-choice input").nth(4).check({ force: true });
  await page.getByRole("button", { name: "Salvesta" }).click();
  await expect.poll(() => servicePayloads.length).toBe(1);
  expect(servicePayloads[0].description).toBe("Rahulik konsultatsioon");
  expect(servicePayloads[0].employeeIds).toContain("employee-new");
  expect(servicePayloads[0].color).toBe("#d54f67");
  expect(servicePayloads[0].durationMinutes).toBe(45);
  expect(servicePayloads[0].price).toBe(30.5);

  const kaisaSchedule = page
    .locator(".employee-schedule-card")
    .filter({
      has: page.locator(".employee-schedule-summary").getByText("Kaisa New"),
    });
  await kaisaSchedule.locator("summary").click();
  await expect(page.getByRole("button", { name: /Muuda tööajad/ })).toHaveCount(0);
  await kaisaSchedule
    .getByLabel("Kopeeri tööajad töötajalt")
    .selectOption("employee-test");
  await kaisaSchedule.getByRole("button", { name: "Kopeeri ajad" }).click();
  await expect(kaisaSchedule.locator(".availability-schedule-day").first()).toContainText(
    "09:00–12:00, 13:00–17:00",
  );
  const copiedScheduleRequest = page.waitForRequest(
    (request) =>
      request.url().includes("/working-hours") && request.method() === "PUT",
  );
  await kaisaSchedule
    .getByRole("button", { name: "Salvesta", exact: true })
    .click();
  await copiedScheduleRequest;

  await serviceRow.getByLabel(/Veel toiminguid/).click();
  await page.getByRole("button", { name: "Eemalda teenus" }).click();
  await page.getByRole("button", { name: "Eemalda teenus" }).last().click();
  await expect.poll(() => serviceDeletePayloads.length).toBe(1);
  await employeeRow.getByLabel(/Veel toiminguid/).click();
  await page.getByRole("button", { name: "Eemalda", exact: true }).click();
  await page.getByRole("button", { name: "Eemalda", exact: true }).last().click();
  await expect(page.getByRole("status")).toContainText("Töötaja eemaldatud.");
});

test("calendar uses the device time zone and keeps its compact date picker usable on mobile", async ({
  page,
}) => {
  await openDashboard(page);
  await expect(
    page.getByRole("heading", { name: "Sinu nädala ülevaade" }),
  ).toHaveCount(0);
  await expect(page.locator(".dashboard-breadcrumb strong[aria-current='page']")).toHaveText("Kalender");
  await expect(page.locator(".dashboard-floating-booking-button")).toBeVisible();
  await expect(page.getByText("A smoother workday.")).toHaveCount(0);

  await expect(
    page.getByRole("combobox", { name: "Kalendri ajavöönd" }),
  ).toHaveCount(0);
  await expect(page.locator(".dashboard-compact-datepicker")).toBeVisible();
  await expect(page.locator(".dashboard-calendar .smartqueue-scheduler")).toBeVisible();
  const datePickerOverflow = await page
    .locator(".dashboard-compact-datepicker")
    .evaluate((element) => element.scrollWidth > element.clientWidth);
  expect(datePickerOverflow).toBe(false);
  const datePickerLeft = await page
    .locator(".dashboard-compact-datepicker")
    .evaluate((element) => element.getBoundingClientRect().left);
  const bookingCalendarLeft = await page
    .locator(".dashboard-calendar .smartqueue-scheduler")
    .evaluate((element) => element.getBoundingClientRect().left);
  expect(datePickerLeft).toBeLessThan(bookingCalendarLeft);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".dashboard-compact-datepicker")).toBeVisible();
  await expect(page.locator(".dashboard-calendar .smartqueue-scheduler")).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Kalendri ajavöönd" }),
  ).toHaveCount(0);
  await expect(page.locator(".dashboard-floating-booking-button")).toBeVisible();
  const datePickerTop = await page
    .locator(".dashboard-compact-datepicker")
    .evaluate((element) => element.getBoundingClientRect().top);
  const bookingCalendarBottom = await page
    .locator(".dashboard-calendar .smartqueue-scheduler")
    .evaluate((element) => element.getBoundingClientRect().bottom);
  expect(datePickerTop).toBeGreaterThanOrEqual(bookingCalendarBottom);
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(mobileOverflow).toBe(false);
  const mobileDatePickerOverflow = await page
    .locator(".dashboard-compact-datepicker")
    .evaluate((element) => element.scrollWidth > element.clientWidth);
  expect(mobileDatePickerOverflow).toBe(false);
});

test("account menu shows account details, changes theme, and saves the profile name", async ({
  page,
}) => {
  await openDashboard(page);
  const languageToggle = page.locator(".navbar-language-toggle");
  await expect(languageToggle).toBeVisible();
  await expect(languageToggle).toHaveText("EN");
  await expect(page.locator(".dashboard-workspace-name")).toHaveText("Demo Studio");
  await expect(page.getByText("WORKSPACE")).toHaveCount(0);

  await page.getByRole("button", { name: "Ava konto menüü" }).click();
  const menu = page.locator(".dashboard-account-popover");
  await expect(menu.locator(".language-toggle")).toHaveCount(0);
  await expect(menu.getByText("Alex Admin")).toBeVisible();
  await expect(menu.getByText("alex.admin@example.com")).toBeVisible();
  await menu.getByLabel("Teema").selectOption("dark");
  await expect(page.locator(".dashboard-shell")).toHaveAttribute(
    "data-theme",
    "dark",
  );
  expect(await page.evaluate(() => localStorage.getItem("smartQueueTheme"))).toBe(
    "dark",
  );

  await menu.getByRole("button", { name: "Konto seaded" }).click();
  const settings = page.getByRole("dialog", { name: "Konto seaded" });
  await expect(settings.getByLabel("E-posti aadress")).toHaveAttribute(
    "readonly",
    "",
  );
  await settings.getByLabel("Nimi").fill("Alex Newname");
  await page.route("**/api/dashboard/profile", async (route) => {
    expect(route.request().method()).toBe("PATCH");
    expect(route.request().postDataJSON()).toEqual({ name: "Alex Newname" });
    await route.fulfill({
      json: {
        user: {
          id: "user-test",
          name: "Alex Newname",
          email: "alex.admin@example.com",
        },
      },
    });
  });
  await settings.getByRole("button", { name: "Salvesta" }).click();
  await expect(menu.getByText("Alex Newname")).toBeVisible();
  await languageToggle.click();
  await expect(languageToggle).toHaveText("ET");
  await expect(menu.locator(".language-toggle")).toHaveCount(0);
});

test("employee profile photos are resized and submitted with the employee", async ({
  page,
}) => {
  await openDashboard(page);
  await page.getByRole("button", { name: "Saadavus" }).click();
  await expect(page.locator(".settings-list .employee-avatar").first()).toHaveText("MK");
  await page.getByRole("button", { name: "Lisa töötaja" }).click();
  await page.getByLabel("Töötaja nimi").fill("New Employee");
  const imageBase64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2;
    canvas.height = 2;
    const context = canvas.getContext("2d");
    context.fillStyle = "#3366cc";
    context.fillRect(0, 0, 2, 2);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Töötaja pilt (valikuline)").setInputFiles({
    name: "employee.png",
    mimeType: "image/png",
    buffer: Buffer.from(imageBase64, "base64"),
  });
  await expect(page.locator(".availability-photo-field .employee-avatar img")).toHaveAttribute(
    "src",
    /^data:image\/webp;base64,/,
  );

  await page.route("**/api/dashboard/employees", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.name).toBe("New Employee");
    expect(body.profileImageUrl).toMatch(/^data:image\/webp;base64,/);
    await route.fulfill({
      status: 201,
      json: {
        employee: {
          id: "employee-new",
          name: body.name,
          isActive: true,
          profileImageUrl: body.profileImageUrl,
          workingHours: [],
        },
      },
    });
  });
  await page.getByRole("button", { name: "Salvesta" }).click();
  await expect(page.getByRole("status")).toContainText("Töötaja lisatud.");
});
