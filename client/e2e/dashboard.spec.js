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
    todaysBookings: [booking],
    recentBookings: [booking],
    upcomingBookings: [booking],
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
  await page.route("**/api/dashboard/availability/dates?*", async (route) => {
    const month = new URL(route.request().url()).searchParams.get("month");
    const dates = month === "2026-12" ? [`${month}-07`, `${month}-09`] : [];
    await route.fulfill({ json: { dates } });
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
  await expect(page.locator(".dashboard-calendar-toolbar")).toBeVisible();
}

test("the dashboard keeps a booking visible after its customer details expire", async ({ page }) => {
  const workspace = makeWorkspace();
  const booking = workspace.bookings[0];
  Object.assign(booking, {
    customer: null,
    customerName: null,
    startAt: "2026-12-03T09:00:00.000Z",
    endAt: "2026-12-03T09:30:00.000Z",
    status: "COMPLETED",
  });
  await page.clock.setFixedTime(new Date("2026-12-03T08:00:00.000Z"));
  await openDashboard(page, workspace);
  const label = "Kliendi andmed eemaldatud";
  await expect(page.locator('[data-ck-event-id="booking-test"]')).toContainText(label);
  await page.getByRole("button", { name: "Broneeringud", exact: true }).click();
  const row = page.getByRole("row", { name: new RegExp(label) });
  await expect(row).toContainText("Consultation");
  await row.getByRole("button", { name: "Broneeringu üksikasjad" }).click();
  await expect(page.getByRole("dialog", { name: "Broneeringu üksikasjad" })).toContainText(label);
});

test("calendar shows customers, filters staff, and opens booking contact details", async ({
  page,
}) => {
  const workspace = makeWorkspace();
  const secondEmployee = { ...workspace.employees[0], id: "another-employee", name: "Kaisa Test" };
  workspace.employees.push(secondEmployee);
  const booking = workspace.bookings[0];
  booking.startAt = "2026-12-03T09:00:00.000Z";
  booking.endAt = "2026-12-03T09:30:00.000Z";
  booking.customerName = booking.customer.name;
  booking.customer.name = "Renamed Profile";
  const olderUpcoming = {
    ...booking,
    id: "older-upcoming",
    startAt: "2026-12-16T10:00:00.000Z",
    customerName: "Future Client",
  };
  workspace.upcomingBookings.push(olderUpcoming);
  await page.clock.setFixedTime(new Date("2026-12-03T08:00:00.000Z"));
  await openDashboard(page, workspace);
  const logo = page.locator(".dashboard-brand-logo");
  await expect(logo).toHaveAttribute("src", /\/SQcal(?:-[\w-]+)?\.svg(?:\?no-inline)?$/);
  expect((await logo.boundingBox()).width).toBeGreaterThan(32);
  await expect(page.locator(".dashboard-calendar-toolbar h2")).toHaveText("detsember 2026");
  await expect(page.locator(".dashboard-today")).toHaveCount(0);
  const event = page.locator('[data-ck-event-id="booking-test"]');
  await expect(event).toContainText("Alex Client");
  await expect(event).not.toContainText("Mari Kas");
  const calendarSidebar = page.locator(".dashboard-calendar-sidebar");
  await expect(calendarSidebar.locator(".dashboard-agenda-panel")).toContainText("Alex Client");
  await expect(page.locator(".dashboard-stat-card").last()).toContainText("Alex Client");
  const employeeFilter = calendarSidebar.getByRole("combobox", { name: "Filtreeri töötaja järgi" });
  await employeeFilter.selectOption(secondEmployee.id);
  await expect(event).toHaveCount(0);
  await employeeFilter.selectOption("all");
  await expect(event).toBeVisible();
  const dayHeading = page.locator("[data-ck-day-header] h2");
  await page.getByRole("button", { name: "Päevavaade" }).click();
  await expect(dayHeading).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Nädalavaade" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Nädalavaade" }).click();
  await expect(dayHeading).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Päevavaade" })).toBeVisible();

  const notifications = page.getByRole("button", { name: /Teavitused/ });
  await expect(notifications.locator(".notification-dot")).toBeVisible();
  await notifications.click();
  const popover = page.getByRole("dialog", { name: "Uued broneeringud" });
  await expect(popover.getByText("Alex Client")).toBeVisible();
  await expect(popover.getByText("Future Client")).toHaveCount(0);
  await popover.getByRole("button", { name: /Alex Client/ }).click();
  const details = page.getByRole("dialog", { name: "Broneeringu üksikasjad" });
  await expect(details).toBeVisible();
  await expect(details.locator("dd").first()).toContainText("Alex Client");
  await expect(details.locator("dt")).toHaveText(["Kliendi andmed", "Teenus", "Töötaja", "Staatus"]);
  await expect(details.getByText("555-0101", { exact: true })).toBeVisible();
  const status = details.getByRole("combobox", { name: "Staatus" });
  await expect(status).toHaveValue("PENDING");
  await expect(status.locator("option")).toHaveCount(5);
  const save = details.getByRole("button", { name: "Salvesta" });
  await expect(save).toBeDisabled();
  await status.click();
  await expect.poll(() => status.evaluate((select) => select.matches(":open"))).toBe(true);
  const optionColors = await status.locator("option").evaluateAll((options) =>
    options.map((option) => getComputedStyle(option).backgroundColor),
  );
  expect(new Set(optionColors).size).toBe(5);
  await page.keyboard.press("Escape");
  await expect(details).toBeVisible();
  await expect.poll(() => status.evaluate((select) => select.matches(":open"))).toBe(false);
  await status.click();
  await status.getByRole("option", { name: "Ei ilmunud" }).click();
  await expect(status).toHaveValue("NO_SHOW");
  await expect(save).toBeEnabled();
  await page.route("**/api/dashboard/bookings/booking-test", async (route) => {
    booking.status = "NO_SHOW";
    workspace.upcomingBookings = [olderUpcoming];
    await route.fulfill({ json: { booking } });
  });
  const statusRequest = page.waitForRequest((request) => request.method() === "PATCH");
  await save.click();
  expect((await statusRequest).postDataJSON()).toEqual({ businessId, status: "NO_SHOW" });
  await expect(details).toHaveCount(0);

  await expect(notifications.locator(".notification-dot")).toHaveCount(0);
  await notifications.click();
  const upcoming = page.getByRole("dialog", { name: "Tulevased broneeringud" });
  await expect(upcoming.getByText("Future Client")).toBeVisible();
  await expect(upcoming.getByText("Alex Client")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(upcoming).toHaveCount(0);
});

test.describe("today's dashboard summary", () => {
  test.use({ timezoneId: "Europe/Tallinn" });

  test("keeps the count and agenda on today when the calendar changes weeks", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.clock.setFixedTime(new Date("2026-10-25T08:00:00Z"));
    const workspace = makeWorkspace();
    const pending = {
      ...workspace.bookings[0],
      startAt: "2026-10-25T10:00:00.000Z",
      endAt: "2026-10-25T10:30:00.000Z",
    };
    const completed = {
      ...pending,
      id: "completed-today",
      status: "COMPLETED",
      startAt: "2026-10-25T07:00:00.000Z",
      endAt: "2026-10-25T07:30:00.000Z",
      customer: { ...pending.customer, name: "Completed Client" },
    };
    const today = [completed, pending];
    const initialRequest = page.waitForRequest("**/api/dashboard?*");
    await openDashboard(page, { ...workspace, bookings: today, todaysBookings: today });

    const firstQuery = new URL((await initialRequest).url()).searchParams;
    expect(firstQuery.get("todayFrom")).toBe("2026-10-24T21:00:00.000Z");
    expect(firstQuery.get("todayTo")).toBe("2026-10-25T22:00:00.000Z");
    const card = page.locator(".dashboard-stat-card").filter({ hasText: "Tänased broneeringud" });
    const weeklyCard = page.locator(".dashboard-stat-card").nth(1);
    const agenda = page.locator(".dashboard-agenda-panel");
    await expect(card.locator("strong")).toHaveText("2");
    await expect(weeklyCard).toContainText("Selle nädala broneeringud");
    await expect(weeklyCard.locator("strong")).toHaveText("1");
    await card.getByRole("button", { name: "Millised staatused lähevad arvesse?" }).hover();
    await expect(card.getByRole("tooltip")).toContainText("ootel, kinnitatud ja lõpetatud");
    await page.mouse.move(0, 0);
    await expect(card.getByRole("tooltip")).toBeHidden();
    const weeklyInfo = weeklyCard.getByRole("button", { name: "Millised staatused lähevad arvesse?" });
    await weeklyInfo.focus();
    await expect(weeklyCard.getByRole("tooltip")).toContainText("ainult valitud nädala ootel ja kinnitatud");
    await weeklyInfo.press("Escape");
    await expect(weeklyCard.getByRole("tooltip")).toBeHidden();
    await expect(agenda.getByText("Alex Client")).toBeVisible();
    await expect(agenda.getByText("Completed Client")).toBeVisible();

    await page.route("**/api/dashboard?*", (route) =>
      route.fulfill({ json: { ...workspace, bookings: [], todaysBookings: today } }),
    );
    const nextRequest = page.waitForRequest("**/api/dashboard?*");
    await page.getByRole("button", { name: "Järgmine nädal", exact: true }).click();
    const nextQuery = new URL((await nextRequest).url()).searchParams;
    expect(nextQuery.get("from")).not.toBe(firstQuery.get("from"));
    expect(nextQuery.get("todayFrom")).toBe(firstQuery.get("todayFrom"));
    expect(nextQuery.get("todayTo")).toBe(firstQuery.get("todayTo"));
    await expect(weeklyCard).toContainText("Valitud nädala broneeringud");
    await expect(weeklyCard.locator("strong")).toHaveText("0");
    await expect(card.locator("strong")).toHaveText("2");
    await expect(agenda.getByText("Alex Client")).toBeVisible();
    await expect(agenda.getByText("Completed Client")).toBeVisible();
  });
});

test("booking modal offers times and displays a server conflict inside the modal", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-03T08:00:00Z"));
  await openDashboard(page);
  await page.getByRole("button", { name: "Uus broneering" }).click();
  const dialog = page.getByRole("dialog", { name: "Uus broneering" });
  await expect(dialog.locator(".dashboard-modal-heading p")).toHaveCount(0);
  await expect(dialog.getByRole("heading")).toHaveCSS("font-weight", "700");
  const dates = dialog.locator(".rdp-day:not(.rdp-disabled) .rdp-day_button");
  const unavailableDate = dialog.locator('[data-day="2026-12-15"] .rdp-day_button');
  await expect(dates).toHaveCount(0);

  await dialog.getByLabel("Kliendi nimi").fill("Test Customer");
  await dialog.getByLabel("Kliendi e-post").fill("test@example.com");
  await dialog.getByLabel("Vali teenus").selectOption(serviceId);
  await dialog.getByLabel("Vali töötaja").selectOption(employeeId);
  await expect(dates).toHaveText(["7", "9"]);
  await expect(unavailableDate).toBeVisible();
  await expect(unavailableDate).toBeDisabled();
  await expect(unavailableDate).toHaveCSS("color", "rgb(99, 115, 138)");
  const datePicker = await dialog.locator(".booking-datepicker").boundingBox();
  const timePanel = await dialog.locator(".booking-time-panel").boundingBox();
  expect(Math.abs(datePicker.height - timePanel.height)).toBeLessThan(1);

  await dialog.locator(".rdp-button_next").click();
  await expect(dialog.getByText("Selles kuus pole vabu kuupäevi.")).toBeVisible();
  await expect(dates).toHaveCount(0);
  await dialog.locator(".rdp-button_previous").click();
  await expect(dates).toHaveText(["7", "9"]);
  await dates.first().click();
  const firstSlot = dialog.locator(".available-time-option").first();
  await expect(firstSlot).toBeVisible();
  await firstSlot.click();
  await dialog.getByRole("button", { name: "Loo broneering" }).click();

  await expect(dialog.getByRole("alert")).toHaveText(
    "See aeg pole enam saadaval. Vali uus aeg.",
  );
});

test("the selected booking time stays visible in dark mode", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("smartQueueTheme", "dark"));
  await page.clock.setFixedTime(new Date("2026-12-03T08:00:00Z"));
  await openDashboard(page);
  await page.getByRole("button", { name: "Uus broneering" }).click();
  const dialog = page.getByRole("dialog", { name: "Uus broneering" });
  await dialog.getByLabel("Vali teenus").selectOption(serviceId);
  await dialog.getByLabel("Vali töötaja").selectOption(employeeId);
  await dialog.locator('[data-day="2026-12-07"] .rdp-day_button').click();

  const times = dialog.locator(".available-time-option");
  await expect(times).toHaveCount(2);
  const firstTime = times.first();
  const secondTime = times.last();
  await firstTime.click();
  await dialog.getByRole("heading").hover();
  await expect(firstTime).toHaveAttribute("aria-pressed", "true");
  await expect(firstTime).toHaveCSS("background-color", "rgb(169, 200, 255)");
  await expect(firstTime).toHaveCSS("color", "rgb(17, 26, 40)");
  await expect(firstTime).toHaveCSS("font-weight", "700");
  await expect(secondTime).toHaveCSS("background-color", "rgb(23, 36, 55)");

  await secondTime.press("Space");
  await expect(secondTime).toHaveAttribute("aria-pressed", "true");
  await expect(secondTime).toHaveCSS("background-color", "rgb(169, 200, 255)");
  await expect(firstTime).toHaveAttribute("aria-pressed", "false");
  await expect(firstTime).toHaveCSS("background-color", "rgb(23, 36, 55)");
});

test("booking modal traps keyboard focus and returns it on Escape", async ({ page }) => {
  await openDashboard(page);
  const trigger = page.getByRole("button", { name: "Uus broneering" });
  await trigger.focus();
  await trigger.press("Enter");

  const dialog = page.getByRole("dialog", { name: "Uus broneering" });
  await expect(dialog).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Sulge" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("the notification panel keeps its rows readable in dark mode", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("smartQueueTheme", "dark"));
  await openDashboard(page);
  const bell = page.getByRole("button", { name: /Teavitused/ });
  await bell.press("Enter");

  const panel = page.getByRole("dialog", { name: "Uued broneeringud" });
  const row = panel.getByRole("button", { name: /Alex Client/ });
  await expect(panel).toBeVisible();
  await expect(panel).toHaveCSS("background-color", "rgb(28, 42, 61)");
  await expect(row).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(row).toHaveCSS("color", "rgb(231, 237, 247)");
  await expect(panel.locator(".notification-popover-heading > span")).toHaveCSS("color", "rgb(169, 200, 255)");
  await page.keyboard.press("Tab");
  await expect(row).toBeFocused();
  await expect(row).toHaveCSS("outline-color", "rgb(169, 200, 255)");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(bell).toBeFocused();
});

test("the bookings list has readable dark controls and changes week without stale rows", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date("2026-12-23T12:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("smartQueueTheme", "dark"));
  const firstWorkspaceRequest = page.waitForRequest("**/api/dashboard?*");
  await openDashboard(page);
  const restingArrowFill = await page.locator(".today-button").evaluate((button) => getComputedStyle(button).backgroundColor);
  const initialQuery = new URL((await firstWorkspaceRequest).url()).searchParams;
  await page.getByRole("navigation").getByRole("button", { name: "Broneeringud" }).click();
  await expect(page.getByRole("heading", { name: "Broneeringud" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Alex Client/ })).toBeVisible();
  const period = page.locator(".dashboard-bookings-period");
  const weekLabel = period.getByRole("button", { name: /Naase praegusesse nädalasse/ });
  const dateRange = weekLabel.locator("[aria-live]");
  const initialRange = await dateRange.innerText();
  const arrows = period.getByRole("button", { name: /eelmine|järgmine/i });
  const arrowPositions = () => arrows.evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().x));
  const initialArrowPositions = await arrowPositions();
  await expect(weekLabel).toHaveCSS("color", "rgb(231, 237, 247)");
  await expect(weekLabel).toHaveCSS("border-top-width", "0px");
  for (const button of await arrows.all()) {
    await expect(button).toHaveCSS("border-top-width", "0px");
    await expect(button).toHaveCSS("color", "rgb(169, 200, 255)");
    await expect(button).toHaveCSS("background-color", restingArrowFill);
    await expect(button.locator("svg")).toHaveCSS("width", "18px");
  }
  await expect(page.locator(".booking-status")).toHaveCSS("background-color", "rgb(62, 46, 27)");
  await expect(page.locator(".table-action-button")).toHaveCSS("color", "rgb(169, 200, 255)");
  await expect(page.locator(".table-action-button")).toHaveCSS("background-color", "rgb(28, 42, 61)");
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
    await expect(dateRange).toHaveText(/2026.*2027/);
    expect(await arrowPositions()).toEqual(initialArrowPositions);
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
  await weekLabel.click();
  await expect(dateRange).toHaveText(initialRange);
});

test("the service editor loads and saves the specialist selection", async ({ page }) => {
  const workspace = makeWorkspace();
  workspace.services[0].bookingAssignmentMode = "AUTO_ONLY";
  await page.route(`**/api/dashboard/services/${serviceId}`, async (route) => {
    expect(route.request().method()).toBe("PATCH");
    const data = route.request().postDataJSON();
    expect(data.bookingAssignmentMode).toBe("NAMED_ONLY");
    workspace.services[0].bookingAssignmentMode = data.bookingAssignmentMode;
    await route.fulfill({ json: { service: workspace.services[0] } });
  });
  await openDashboard(page, workspace);
  await page.locator(".dashboard-navigation").getByRole("button", { name: "Saadavus" }).click();
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Lisa teenus", exact: true }).click();
  await expect(dialog.getByRole("radio", { name: "Luba mõlemad valikud" })).toBeChecked();
  await page.keyboard.press("Escape");

  async function editService() {
    const row = page.locator(".availability-list-row").filter({ hasText: "Consultation" });
    await row.locator("summary").click();
    await row.getByRole("button", { name: "Muuda", exact: true }).click();
  }

  await editService();
  await expect(dialog.getByRole("radio", { name: "Määra spetsialist automaatselt" })).toBeChecked();
  await dialog.getByRole("radio", { name: "Klient valib spetsialisti" }).check();
  await dialog.getByRole("button", { name: "Salvesta" }).click();
  await expect(dialog).toHaveCount(0);
  await editService();
  await expect(dialog.getByRole("radio", { name: "Klient valib spetsialisti" })).toBeChecked();
});

test("Availability keeps add actions and staff cards usable at 320px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await openDashboard(page);
  await page.locator(".dashboard-navigation").getByRole("button", { name: "Saadavus" }).click();
  const availability = page.locator(".availability-page");
  await expect(availability.locator(".settings-count")).toHaveCount(0);

  for (const name of ["Lisa töötaja", "Lisa teenus"]) {
    const addButton = availability.getByRole("button", { name, exact: true });
    await expect(addButton.locator(".availability-add-label")).toBeHidden();
    await expect(addButton.locator("svg")).toBeVisible();
    const { width, height } = await addButton.evaluate((button) => ({
      width: button.offsetWidth,
      height: button.offsetHeight,
    }));
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
    await addButton.click();
    await expect(page.getByRole("dialog", { name })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name })).toHaveCount(0);
  }

  const aligned = (children) => children.evaluateAll((elements) =>
    elements.map((element) => {
      const { top, height } = element.getBoundingClientRect();
      return top + height / 2;
    }),
  );
  for (const row of await availability.locator(".availability-list-row").all()) {
    const centers = await aligned(row.locator(":scope > *"));
    expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(2);
  }

  const schedule = availability.locator(".employee-schedule-card").first();
  const summary = schedule.locator("summary");
  const summaryCenters = await aligned(summary.locator(":scope > *"));
  expect(Math.max(...summaryCenters) - Math.min(...summaryCenters)).toBeLessThan(2);
  await summary.click();
  const days = schedule.locator(".availability-schedule-day");
  await expect(days).toHaveCount(7);
  const [firstDay, secondDay] = await Promise.all([days.nth(0).boundingBox(), days.nth(1).boundingBox()]);
  expect(firstDay.x).toBe(secondDay.x);
  expect(secondDay.y).toBeGreaterThanOrEqual(firstDay.y + firstDay.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.setViewportSize({ width: 1280, height: 900 });
  for (const label of await availability.locator(".availability-add-label").all()) {
    await expect(label).toBeVisible();
  }
});

test("weekly working hours save split shifts, closed days, and copies to selected days", async ({
  page,
}) => {
  await openDashboard(page);
  await page.getByRole("button", { name: "Saadavus" }).click();
  await expect(
    page.getByRole("heading", { name: "Töötajad" }),
  ).toBeVisible();

  const employeeSchedule = page.locator(".employee-schedule-card").first();
  await employeeSchedule.locator("summary").click();
  const scheduleDays = employeeSchedule.locator(".availability-schedule-day");
  await expect(scheduleDays).toHaveCount(7);
  await expect(scheduleDays.first()).toContainText("esmaspäev");
  await expect(scheduleDays.last()).toContainText("pühapäev");
  await page.getByLabel("Keel: English").click();
  await expect(scheduleDays.first()).toContainText("Sunday");
  await expect(scheduleDays.last()).toContainText("Saturday");
  await page.getByLabel("Language: Eesti").click();

  const monday = scheduleDays.first();
  await expect(monday.getByLabel(/esmaspäev Algus 2/i)).toHaveValue("13:00");
  await monday.getByLabel(/esmaspäev Algus 1/i).fill("08:30");
  const copy = monday.getByRole("button", { name: /Kopeeri tööajad/ });
  await copy.click();
  const dialog = page.getByRole("dialog", { name: /Kopeeri tööajad/ });
  await expect(dialog.getByRole("button", { name: "Rakenda" })).toBeDisabled();
  await dialog.getByRole("checkbox", { name: "Vali kõik päevad" }).check();
  await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(7);
  await page.keyboard.press("Escape");
  await expect(copy).toBeFocused();
  await copy.click();
  await dialog.getByRole("checkbox", { name: /^teisipäev$/i }).check();
  await dialog.getByRole("checkbox", { name: /^laupäev$/i }).check();
  await dialog.getByRole("button", { name: "Rakenda" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(copy).toBeFocused();
  await expect(employeeSchedule.getByLabel(/teisipäev Algus 1/i)).toHaveValue("08:30");
  await expect(employeeSchedule.getByLabel(/laupäev Algus 2/i)).toHaveValue("13:00");
  await employeeSchedule.getByLabel(/teisipäev Lõpp 2/i).fill("16:30");
  await employeeSchedule.getByRole("switch", { name: /reede/i }).click();

  const sunday = scheduleDays.last();
  const sundayInputs = sunday.locator("input[type='time']");
  await expect(sundayInputs).toHaveCount(2);
  await sunday.getByRole("button", { name: /Lisa tööaeg/ }).click();
  await expect(sundayInputs).toHaveCount(4);
  await expect(sundayInputs.nth(2)).toHaveValue("");
  await sundayInputs.nth(1).fill("12:00");
  await sundayInputs.nth(2).fill("13:00");
  await sundayInputs.nth(3).fill("17:00");
  const saveButton = employeeSchedule.getByRole("button", {
    name: "Salvesta",
    exact: true,
  });
  const saveRequest = page.waitForRequest(
    (request) =>
      request.url().includes("/working-hours") && request.method() === "PUT",
  );
  await saveButton.click();
  const request = await saveRequest;
  const intervals = request.postDataJSON().intervals;
  const hours = (day) => intervals.filter(({ dayOfWeek }) => dayOfWeek === day)
    .map(({ startTime, endTime }) => [startTime, endTime]);
  expect(hours(0)).toEqual([["09:00", "12:00"], ["13:00", "17:00"]]);
  expect(hours(1)).toEqual([["08:30", "12:00"], ["13:00", "17:00"]]);
  expect(hours(2)).toEqual([["08:30", "12:00"], ["13:00", "16:30"]]);
  expect(hours(5)).toEqual([]);
  expect(hours(6)).toEqual(hours(1));
});

test("unsaved working hours can be kept, discarded, or saved before leaving", async ({ page }) => {
  const workspace = makeWorkspace();
  workspace.employees.push({ id: "second-employee", name: "Second Employee", isActive: true, workingHours: [] });
  await openDashboard(page, workspace);
  const saves = [];
  await page.route(`**/api/dashboard/employees/${employeeId}/working-hours`, async (route) => {
    const { intervals } = route.request().postDataJSON();
    saves.push(intervals);
    const workingHours = intervals.map(({ dayOfWeek, startTime, endTime }, index) => ({
      id: `saved-hours-${index}`, employeeId, dayOfWeek,
      startTime: `1970-01-01T${startTime}:00.000Z`, endTime: `1970-01-01T${endTime}:00.000Z`,
    }));
    workspace.employees[0].workingHours = workingHours;
    await route.fulfill({ json: { workingHours } });
  });

  const navigation = page.locator(".dashboard-navigation");
  await navigation.getByRole("button", { name: "Saadavus" }).click();
  const schedules = page.locator(".employee-schedule-card");
  const first = schedules.first();
  const second = schedules.last();
  await first.locator("summary").click();
  const start = first.getByLabel(/esmaspäev Algus 1/i);
  await start.fill("08:15");
  const prompt = page.getByRole("dialog", { name: "Salvestamata tööajad" });
  await navigation.getByRole("button", { name: "Broneeringud" }).click();
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: "Jätka muutmist" }).click();
  await expect(start).toHaveValue("08:15");

  await second.locator("summary").click();
  await prompt.getByRole("button", { name: "Loobu muudatustest" }).click();
  await expect(second.getByRole("switch").first()).toBeVisible();
  await first.locator("summary").click();
  await expect(start).toHaveValue("09:00");
  expect(saves).toHaveLength(0);

  await start.fill("08:45");
  const refresh = page.waitForResponse((response) => response.url().includes("/api/dashboard?") && response.ok());
  await page.getByLabel("Keel: English").click();
  await refresh;
  await expect(first.getByLabel("Monday Start 1")).toHaveValue("08:45");
  await navigation.getByRole("button", { name: "Bookings" }).click();
  await page.getByRole("dialog", { name: "Unsaved working hours" }).getByRole("button", { name: "Save and leave" }).click();
  await expect(navigation.getByRole("button", { name: "Bookings" })).toHaveAttribute("aria-current", "page");
  expect(saves).toHaveLength(1);
  expect(saves[0]).toContainEqual({ dayOfWeek: 1, startTime: "08:45", endTime: "12:00" });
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
  const account = page.getByRole("button", { name: "Ava konto menüü" });
  await account.click();
  await page.getByRole("combobox", { name: "Teema" }).selectOption("ocean");
  await account.click();
  const previewLink = page.getByRole("link", { name: /Ava lehe eelvaade.*avaneb uuel vahelehel/ });
  await expect(previewLink).toHaveAttribute("href", "/business/demo-shop");
  await expect(previewLink).toHaveAttribute("target", "_blank");
  await expect(previewLink.locator("svg")).toBeVisible();
  await expect(previewLink).toHaveCSS("background-color", "rgb(8, 109, 135)");
  await previewLink.hover({ position: { x: 15, y: 20 } });
  const revealStyle = () => previewLink.evaluate((link) => {
    const reveal = getComputedStyle(link, "::before");
    return { fill: reveal.backgroundColor, clip: reveal.clipPath };
  });
  await expect.poll(revealStyle).toEqual({
    fill: "rgb(6, 84, 104)",
    clip: expect.stringMatching(/^circle\([1-9][\d.]*px at 15px 20px\)$/),
  });
  await page.context().route("**/api/public/businesses/demo-shop", (route) => route.fulfill({
    json: { business: { ...makeWorkspace().business, heroTitle: "Demo Studio Preview" }, services: [], employees: [] },
  }));
  const popupPromise = page.waitForEvent("popup");
  await previewLink.click();
  const publicPreview = await popupPromise;
  await expect(publicPreview).toHaveURL(/\/business\/demo-shop$/);
  await expect(publicPreview.getByRole("heading", { name: "Demo Studio Preview" })).toBeVisible();
  await publicPreview.close();
  await expect(page.getByRole("heading", { name: "Välimus" })).toBeVisible();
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
  const copyHours = kaisaSchedule.getByRole("button", { name: "Kopeeri ajad" });
  await expect(copyHours).toBeDisabled();
  await kaisaSchedule
    .getByLabel("Kopeeri tööajad töötajalt")
    .selectOption("employee-test");
  await expect(copyHours).toBeEnabled();
  await copyHours.click();
  await expect(kaisaSchedule.getByLabel(/esmaspäev Algus 1/i)).toHaveValue("09:00");
  await expect(kaisaSchedule.getByLabel(/esmaspäev Algus 2/i)).toHaveValue("13:00");
  await kaisaSchedule.locator("summary").click();
  const unsavedHours = page.getByRole("dialog", { name: "Salvestamata tööajad" });
  await expect(unsavedHours).toBeVisible();
  await unsavedHours.getByRole("button", { name: "Jätka muutmist" }).click();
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
  await page.emulateMedia({ reducedMotion: "reduce" });
  const workspace = makeWorkspace();
  workspace.bookings[0].startAt = new Date(2026, 11, 3, 18, 54).toISOString();
  workspace.bookings[0].endAt = new Date(2026, 11, 3, 19, 24).toISOString();
  await page.clock.setFixedTime(new Date(2026, 11, 3, 8));
  await page.setViewportSize({ width: 1280, height: 820 });
  await openDashboard(page, workspace);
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
  const picker = page.locator(".dashboard-compact-datepicker");
  await expect(picker).toHaveAccessibleName("Vali kuupäev");
  await expect(picker.getByText("Vali kuupäev", { exact: true })).toHaveCount(0);
  await expect(page.locator(".dashboard-agenda-panel h2")).toHaveCSS("font-weight", "700");
  const scheduler = page.locator(".dashboard-calendar .smartqueue-scheduler");
  const internalOverflow = () => scheduler.evaluate((element) =>
    [...element.querySelectorAll("*")].some((child) => {
      const { overflowX, overflowY } = getComputedStyle(child);
      return (
        (["auto", "scroll"].includes(overflowY) && child.scrollHeight > child.clientHeight + 1) ||
        (["auto", "scroll"].includes(overflowX) && child.scrollWidth > child.clientWidth + 1)
      );
    }),
  );
  const desktopPicker = await picker.boundingBox();
  const desktopScheduler = await scheduler.boundingBox();
  const agenda = await page.locator(".dashboard-agenda-panel").boundingBox();
  expect(agenda.x).toBe(desktopPicker.x);
  expect(agenda.y - desktopPicker.y - desktopPicker.height).toBeGreaterThanOrEqual(12);
  await expect(page.locator(".dashboard-queue-panel")).toHaveCount(0);
  await expect(page.locator(".dashboard-stat-card")).toHaveCount(4);
  const stats = page.locator(".dashboard-stats-grid");
  const calendar = page.locator(".dashboard-calendar-panel");
  const desktopStats = await stats.boundingBox();
  const desktopCalendar = await calendar.boundingBox();
  expect(desktopCalendar.y - (desktopStats.y + desktopStats.height)).toBeGreaterThanOrEqual(18);
  expect(desktopScheduler.x - (desktopPicker.x + desktopPicker.width)).toBeGreaterThanOrEqual(12);
  expect(desktopScheduler.width).toBeGreaterThan(700);
  expect(desktopScheduler.height).toBeGreaterThanOrEqual(560);
  expect(await internalOverflow()).toBe(false);
  await expect(picker).toHaveCSS("padding", "12px");
  await expect(picker).toHaveCSS("border-top-left-radius", "12px");

  await page.setViewportSize({ width: 1024, height: 820 });
  await expect.poll(async () => (await scheduler.boundingBox()).width).toBeGreaterThan(720);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".dashboard-compact-datepicker")).toBeVisible();
  await expect(page.locator(".dashboard-calendar .smartqueue-scheduler")).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Kalendri ajavöönd" }),
  ).toHaveCount(0);
  await expect(page.locator(".dashboard-floating-booking-button")).toBeVisible();
  const mobilePicker = await picker.boundingBox();
  const mobileScheduler = await scheduler.boundingBox();
  const calendarPanel = await calendar.boundingBox();
  const statsGrid = await stats.boundingBox();
  expect(mobilePicker.y - (mobileScheduler.y + mobileScheduler.height)).toBeGreaterThanOrEqual(12);
  expect(mobilePicker.x - calendarPanel.x).toBeGreaterThanOrEqual(12);
  expect(mobileScheduler.x - calendarPanel.x).toBeGreaterThanOrEqual(12);
  expect(calendarPanel.y - (statsGrid.y + statsGrid.height)).toBeGreaterThanOrEqual(18);
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(mobileOverflow).toBe(false);
  const mobileDatePickerOverflow = await page
    .locator(".dashboard-compact-datepicker")
    .evaluate((element) => element.scrollWidth > element.clientWidth);
  expect(mobileDatePickerOverflow).toBe(false);
  expect(await internalOverflow()).toBe(false);

  await expect(page.getByRole("button", { name: "Nädalavaade" })).toBeVisible();
  await page.getByRole("button", { name: "Nädalavaade" }).click();
  await expect(page.getByRole("button", { name: "Päevavaade" })).toBeVisible();
  await page.getByRole("button", { name: "Päevavaade" }).click();
  await expect(page.getByRole("button", { name: "Nädalavaade" })).toBeVisible();
  await expect.poll(internalOverflow).toBe(false);
  const eveningHour = scheduler.getByText("18:00", { exact: true }).first();
  await eveningHour.scrollIntoViewIfNeeded();
  await expect(eveningHour).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test("the desktop sidebar can collapse while mobile navigation stays available", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openDashboard(page);
  const sidebar = page.locator("#dashboard-sidebar");
  const main = page.locator(".dashboard-main");
  const toggle = page.locator(".dashboard-sidebar-toggle");
  await expect(sidebar).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const mainWithSidebar = await main.boundingBox();

  await page.getByRole("button", { name: "Peida külgriba" }).click();
  await expect(sidebar).toHaveJSProperty("inert", true);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(sidebar).toBeHidden();
  expect((await main.boundingBox()).width).toBeGreaterThan(mainWithSidebar.width);

  await page.setViewportSize({ width: 320, height: 760 });
  await expect(toggle).toHaveCount(0);
  await expect(sidebar).toHaveJSProperty("inert", false);
  await expect(sidebar.getByRole("button", { name: "Kalender", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.setViewportSize({ width: 1280, height: 820 });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(sidebar).toBeHidden();
  await page.getByRole("button", { name: "Kuva külgriba" }).press("Space");
  await expect(sidebar).toBeVisible();
  await expect.poll(async () => (await main.boundingBox()).x).toBe(mainWithSidebar.x);
  await expect(toggle).toBeFocused();

  const reversal = await toggle.evaluate(async (button) => {
    const main = button.closest("main");
    const nextFrame = () => new Promise(requestAnimationFrame);
    button.click();
    await nextFrame();
    await nextFrame();
    const before = main.getBoundingClientRect().left;
    button.click();
    const after = main.getBoundingClientRect().left;
    await nextFrame();
    button.click();
    return { before, after, overflow: document.documentElement.scrollWidth - innerWidth };
  });
  expect(Math.abs(reversal.after - reversal.before)).toBeLessThan(2);
  expect(reversal.overflow).toBe(0);
  await expect(sidebar).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await toggle.press("Space");
  await expect(sidebar.getByRole("button", { name: "Kalender", exact: true })).toBeVisible();
  await expect(page.locator(".dashboard-shell")).not.toHaveAttribute("data-sidebar-sliding", "true");
  expect((await main.boundingBox()).x).toBe(mainWithSidebar.x);
});

test("the sidebar logo returns to Calendar without selecting the branding", async ({ page }) => {
  await openDashboard(page);
  const navigation = page.locator(".dashboard-navigation");
  const logo = page.getByRole("button", { name: /^SmartQueue.*Kalender$/ });
  const brandName = logo.getByText("SmartQueue", { exact: true });
  const currentPage = page.locator('.dashboard-breadcrumb [aria-current="page"]');
  await expect(page.locator(".smartqueue-scheduler")).toHaveCSS("font-family", /^"?Montserrat"?,/);
  await expect(brandName).toHaveCSS("font-weight", "700");

  const fontLoaded = await brandName.evaluate(async (element) => {
    const { fontSize } = getComputedStyle(element);
    const faces = await document.fonts.load(`700 ${fontSize} "Space Grotesk"`, element.textContent);
    return faces.some((face) => face.status === "loaded");
  });
  expect(fontLoaded).toBe(true);

  for (const width of [1280, 900, 320]) {
    await page.setViewportSize({ width, height: 820 });
    const textFits = await brandName.evaluate((element) => {
      const text = document.createRange();
      text.selectNodeContents(element);
      return text.getBoundingClientRect().right <= element.closest("button").getBoundingClientRect().right;
    });
    expect(textFits).toBe(true);
  }
  await page.setViewportSize({ width: 1280, height: 820 });

  await navigation.getByRole("button", { name: "Kliendileht" }).click();
  await expect(currentPage).toHaveText("Kliendileht");
  await logo.locator("img").click();
  await expect(currentPage).toHaveText("Kalender");

  await navigation.getByRole("button", { name: "Broneeringud" }).click();
  await logo.press("Enter");
  await expect(currentPage).toHaveText("Kalender");
  await expect(logo.locator("img")).toHaveJSProperty("draggable", false);

  await logo.hover();
  await expect(logo).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(logo.locator("img")).not.toHaveCSS("transform", "none");
  await expect(logo.locator(".dashboard-identity-text")).not.toHaveCSS("text-shadow", "none");
  await expect(brandName).toHaveCSS("text-decoration-line", "none");
  const brand = await brandName.boundingBox();
  const textMiddle = brand.y + brand.height / 2;
  await page.mouse.move(brand.x + 2, textMiddle);
  await page.mouse.down();
  await page.mouse.move(brand.x + brand.width - 2, textMiddle, { steps: 6 });
  expect(await page.evaluate(() => window.getSelection().toString())).toBe("");
  await page.mouse.up();
});

test("mobile navigation keeps every destination and account control accessible at 320px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await openDashboard(page);
  const sidebar = page.locator("#dashboard-sidebar");
  const navigation = page.locator(".dashboard-navigation");
  const buttons = navigation.getByRole("button");
  await expect(page.locator(".dashboard-sidebar-toggle")).toHaveCount(0);
  await expect(buttons).toHaveCount(4);
  const bounds = await buttons.evaluateAll((items) =>
    items.map((item) => {
      const { top, width, height } = item.getBoundingClientRect();
      return { top, width, height };
    }),
  );
  expect(new Set(bounds.map(({ top }) => top)).size).toBe(1);
  expect(Math.max(...bounds.map(({ width }) => width)) - Math.min(...bounds.map(({ width }) => width))).toBeLessThan(1);
  expect(bounds.every(({ height }) => height >= 44)).toBe(true);

  for (const [name, popup] of [
    [/^Teavitused/, ".notification-popover"],
    [/^Ava konto menüü$/, ".dashboard-account-popover"],
  ]) {
    const trigger = page.getByRole("button", { name, exact: true });
    await trigger.click();
    const panel = page.locator(popup);
    await expect(panel).toBeVisible();
    const position = await panel.boundingBox();
    expect(position.x).toBeGreaterThanOrEqual(0);
    expect(position.x + position.width).toBeLessThanOrEqual(320);
    await trigger.click();
  }

  const activeDestination = navigation.locator('[aria-current="page"]');
  await expect(activeDestination).toHaveText("Kalender");
  for (const name of ["Broneeringud", "Saadavus", "Kliendileht", "Kalender"]) {
    await navigation.getByRole("button", { name, exact: true }).click();
    await expect(activeDestination).toHaveText(name);
  }
  await page.locator(".navbar-language-toggle").click();
  await expect(activeDestination).toHaveText("Calendar");
  await expect(navigation.getByRole("button", { name: "Customer page" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.evaluate(() => window.scrollTo(0, 480));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  await expect.poll(async () => Math.round((await sidebar.boundingBox()).y)).toBe(0);
  await navigation.getByRole("button", { name: "Bookings", exact: true }).click();
  await expect(activeDestination).toHaveText("Bookings");
});

test("changing the employee on mobile scrolls to the filtered calendar below the sticky navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date("2026-12-10T08:00:00.000Z"));
  const workspace = makeWorkspace();
  const secondEmployee = { ...workspace.employees[0], id: "second-employee", name: "Kaisa Test" };
  workspace.employees.push(secondEmployee);
  workspace.bookings[0].startAt = "2026-12-10T09:00:00.000Z";
  workspace.bookings[0].endAt = "2026-12-10T09:30:00.000Z";
  await openDashboard(page, workspace);

  const filter = page.getByRole("combobox", { name: "Filtreeri töötaja järgi" });
  const booking = page.locator('[data-ck-event-id="booking-test"]');
  const toolbar = page.locator(".dashboard-calendar-toolbar");
  const calendarOffset = () => toolbar.evaluate((element) => {
    const navigation = document.getElementById("dashboard-sidebar");
    return Math.round(element.getBoundingClientRect().top - navigation.getBoundingClientRect().bottom);
  });

  await expect(booking).toBeVisible();
  await filter.scrollIntoViewIfNeeded();
  expect(await calendarOffset()).toBeLessThan(0);
  await filter.selectOption(secondEmployee.id);
  await expect(booking).toHaveCount(0);
  await expect.poll(calendarOffset).toBe(12);
  await expect(toolbar).toBeInViewport();

  await page.emulateMedia({ reducedMotion: "reduce" });
  await filter.scrollIntoViewIfNeeded();
  expect(await calendarOffset()).toBeLessThan(0);
  await filter.selectOption("all");
  await expect(booking).toBeVisible();
  await expect.poll(calendarOffset).toBe(12);
});

test("the small calendar and booking calendar follow each other's selected dates", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00Z"));
  await openDashboard(page);
  const picker = page.locator(".dashboard-compact-datepicker");
  const monthCaption = picker.locator(".rdp-caption_label");
  const calendarToolbar = page.locator(".dashboard-calendar-toolbar");
  const toolbarMonth = calendarToolbar.getByRole("heading");
  const todayButton = calendarToolbar.getByRole("button", { name: "Täna" });
  const prev = calendarToolbar.getByRole("button", { name: /eelmine/i });
  const next = calendarToolbar.getByRole("button", { name: /järgmine/i });
  await expect(todayButton).toHaveAttribute("data-current", "true");
  await prev.click();
  await expect(todayButton).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await next.click();
  await expect(todayButton).toHaveAttribute("data-current", "true");
  await calendarToolbar.getByRole("button", { name: "Päevavaade" }).click();
  const calendarDate = page.locator("[data-ck-day-header] h2");
  const currentMonth = await monthCaption.innerText();
  const currentDate = await calendarDate.textContent();
  await next.click();
  await expect(todayButton).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await calendarToolbar.getByRole("button", { name: "Nädalavaade" }).click();
  await expect(todayButton).toHaveAttribute("data-current", "true");
  await calendarToolbar.getByRole("button", { name: "Päevavaade" }).click();
  await expect(todayButton).not.toHaveAttribute("data-current", "true");

  await picker.locator(".rdp-button_next").click();
  await expect(monthCaption).not.toHaveText(currentMonth);
  await expect(toolbarMonth).toHaveText("detsember 2026");
  await picker.locator(".rdp-day:not(.rdp-outside) .rdp-day_button").first().click();
  await expect(calendarDate).not.toHaveText(currentDate);
  await expect(toolbarMonth).toHaveText("jaanuar 2027");
  await expect(picker.locator(".rdp-selected .rdp-day_button")).toBeVisible();

  await todayButton.click();
  await expect(todayButton).toHaveAttribute("data-current", "true");
  await expect(monthCaption).toHaveText(currentMonth);
  await expect(calendarDate).toHaveText(currentDate);
  await expect(toolbarMonth).toHaveText("detsember 2026");
  await expect(picker.locator(".rdp-today.rdp-selected .rdp-day_button")).toBeVisible();
});

test("the Glass theme hides card outlines, persists, and can be switched off", async ({ page }) => {
  await openDashboard(page);
  const shell = page.locator(".dashboard-shell");
  const account = page.getByRole("button", { name: "Ava konto menüü" });
  const theme = page.getByRole("combobox", { name: "Teema" });
  const stat = page.locator(".dashboard-stat-card").first();
  await expect(stat).toHaveCSS("border-top-width", "0px");
  await account.click();
  await theme.selectOption("glass");
  await expect(shell).toHaveAttribute("data-theme", "glass");
  for (const selector of [
    ".dashboard-stat-card",
    ".dashboard-calendar-panel",
    ".dashboard-compact-datepicker",
    ".dashboard-agenda-panel",
    ".dashboard-employee-filter",
    ".smartqueue-scheduler",
  ]) {
    const card = page.locator(selector).first();
    await expect(card).toHaveCSS("border-top-width", "0px");
    await expect(card).toHaveCSS("background-image", /linear-gradient\(/);
    await expect(card).not.toHaveCSS("box-shadow", "none");
  }
  await page.reload();
  await expect(shell).toHaveAttribute("data-theme", "glass");
  await expect(stat).toBeVisible();
  await account.click();
  await theme.selectOption("light");
  await expect(stat).toHaveCSS("border-top-width", "0px");
  await expect(stat).toHaveCSS("background-image", "none");
});

test("all themes hide card outlines and preserve calendar and employee filter lines", async ({ page }) => {
  const workspace = makeWorkspace();
  workspace.employees.push({ ...workspace.employees[0], id: "second-employee", name: "Kaisa Test" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(new Date("2026-12-10T08:00:00.000Z"));
  await page.addInitScript(() => {
    if (!localStorage.getItem("smartQueueTheme")) {
      localStorage.setItem("smartQueueTheme", "borderless");
    }
  });
  await openDashboard(page, workspace);

  const shell = page.locator(".dashboard-shell");
  const account = page.getByRole("button", { name: "Ava konto menüü" });
  const theme = page.getByRole("combobox", { name: "Teema" });
  const nav = page.getByRole("navigation");
  const employeeFilter = page.getByRole("combobox", { name: "Filtreeri töötaja järgi" });
  const hourLine = page.locator('.smartqueue-scheduler [class~="ck:border-border/20"]').first();
  const transparent = "rgba(0, 0, 0, 0)";

  await expect(shell).toHaveAttribute("data-theme", "light");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("smartQueueTheme"))).toBe("light");
  await account.click();
  await expect(theme).toHaveValue("light");
  await expect(theme.locator('option[value="borderless"]')).toHaveCount(0);
  await account.click();

  for (const name of ["light", "dark", "ocean", "forest", "glass"]) {
    await account.click();
    await theme.selectOption(name);
    await account.click();
    await expect(shell).toHaveAttribute("data-theme", name);
    await expect(page.locator(".dashboard-topbar")).toHaveCSS("border-bottom-width", "0px");
    for (const selector of [
      ".dashboard-stat-card",
      ".dashboard-calendar-panel",
      ".dashboard-compact-datepicker",
      ".dashboard-agenda-panel",
      ".dashboard-employee-filter",
      ".smartqueue-scheduler",
    ]) {
      await expect(page.locator(selector).first()).toHaveCSS("border-top-width", "0px");
    }
    await expect(employeeFilter).not.toHaveCSS("border-top-color", transparent);
    await expect(hourLine).toHaveCSS("border-bottom-color", /\/ 0\.2\)$/);
    const restingArrowFill = await page.locator(".today-button").evaluate((button) => getComputedStyle(button).backgroundColor);

    await nav.getByRole("button", { name: "Broneeringud" }).click();
    await expect(page.locator(".dashboard-bookings-panel")).toHaveCSS("border-top-width", "0px");
    const period = page.locator(".dashboard-bookings-period");
    await expect(period.getByRole("button", { name: /Naase praegusesse nädalasse/ })).toHaveCSS("border-top-width", "0px");
    const arrows = period.getByRole("button", { name: /eelmine|järgmine/i });
    for (const button of await arrows.all()) {
      await expect(button).toHaveCSS("border-top-width", "0px");
      await expect(button).toHaveCSS("background-color", restingArrowFill);
    }
    if (name === "forest") {
      const arrow = arrows.last();
      await arrow.hover();
      await expect(arrow).toHaveCSS("background-color", "rgb(26, 81, 62)");
      await expect(arrow).toHaveCSS("color", "rgb(255, 255, 255)");
    }
    await expect(employeeFilter).not.toHaveCSS("border-top-color", transparent);
    const filterFill = await employeeFilter.evaluate((select) => getComputedStyle(select).backgroundColor);

    await nav.getByRole("button", { name: "Saadavus" }).click();
    await expect(page.locator(".availability-panel").first()).toHaveCSS("border-top-width", "0px");
    await expect(page.locator(".availability-list-row").first()).toHaveCSS("border-top-width", "0px");
    const schedule = page.locator(".employee-schedule-card").first();
    await expect(schedule).toHaveCSS("border-top-width", "0px");
    await schedule.locator("summary").click();
    const day = schedule.locator(".availability-schedule-day").first();
    await expect(day).toHaveCSS("border-bottom-width", "1px");
    await expect(day).not.toHaveCSS("border-bottom-color", transparent);
    await expect(schedule.locator("select")).toHaveCSS("background-color", filterFill);
    await expect(schedule.getByRole("button", { name: "Kopeeri ajad" })).not.toHaveCSS("background-color", transparent);
    await nav.getByRole("button", { name: "Kalender" }).click();
  }
  await page.reload();
  await expect(shell).toHaveAttribute("data-theme", "glass");
});

test("the account avatar waits for the profile on refresh and lifts on hover", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openDashboard(page);
  const avatar = page.getByRole("button", { name: "Ava konto menüü" });
  await expect(avatar).toHaveText("A");

  let releaseWorkspace;
  const pendingWorkspace = new Promise((resolve) => { releaseWorkspace = resolve; });
  await page.route("**/api/dashboard?*", async (route) => {
    await pendingWorkspace;
    await route.fulfill({ json: makeWorkspace() });
  });
  try {
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(avatar.locator("svg")).toBeVisible();
    await expect(avatar).toHaveText("");
  } finally {
    releaseWorkspace();
  }

  await expect(avatar).toHaveText("A");
  await avatar.hover();
  await expect(avatar).not.toHaveCSS("transform", "none");
  await expect(avatar).not.toHaveCSS("box-shadow", "none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(avatar).toHaveCSS("transform", "none");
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
  await expect(menu.locator(".navbar-language-toggle")).toHaveCount(0);
  await expect(menu.getByText("Alex Admin")).toBeVisible();
  await expect(menu.getByText("alex.admin@example.com")).toBeVisible();
  for (const [theme, accent] of [
    ["ocean", "rgb(8, 109, 135)"],
    ["forest", "rgb(36, 108, 83)"],
  ]) {
    await menu.getByLabel("Teema").selectOption(theme);
    await expect(page.locator('.dashboard-nav-item[aria-current="page"]')).toHaveCSS("background-color", accent);
    await expect(page.locator(".dashboard-floating-booking-button")).toHaveCSS("background-color", accent);
    const miniCalendarTint = await page.locator(".dashboard-compact-datepicker")
      .evaluate((element) => getComputedStyle(element).backgroundColor);
    await expect(page.locator(".today-button")).toHaveCSS("background-color", miniCalendarTint);
  }
  const notificationTrigger = page.locator(".notification-trigger");
  for (const theme of ["ocean", "forest", "dark"]) {
    await menu.getByLabel("Teema").selectOption(theme);
    await notificationTrigger.hover();
    const { backgroundColor, color } = await notificationTrigger.evaluate((button) => {
      const style = getComputedStyle(button);
      return { backgroundColor: style.backgroundColor, color: style.color };
    });
    await languageToggle.hover();
    await expect(languageToggle).toHaveCSS("background-color", backgroundColor);
    await expect(languageToggle).toHaveCSS("color", color);
  }
  await menu.getByLabel("Teema").selectOption("dark");
  await expect(page.locator(".dashboard-shell")).toHaveAttribute(
    "data-theme",
    "dark",
  );
  expect(await page.evaluate(() => localStorage.getItem("smartQueueTheme"))).toBe(
    "dark",
  );
  await expect(menu.locator(".dashboard-theme-control .dashboard-account-menu-trailing")).toHaveText("Tume");
  const signOut = menu.getByRole("button", { name: "Logi välja" });
  await signOut.hover();
  const hoverFill = await signOut.evaluate((button) => {
    const context = document.createElement("canvas").getContext("2d");
    context.fillStyle = getComputedStyle(button).backgroundColor;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
    return { brightness: Math.max(red, green, blue), alpha };
  });
  expect(hoverFill.alpha).toBe(255);
  expect(hoverFill.brightness).toBeLessThan(90);

  await menu.getByRole("button", { name: "Konto seaded" }).click();
  const settings = page.getByRole("dialog", { name: "Konto seaded" });
  await expect(settings.getByLabel("E-posti aadress")).toHaveAttribute(
    "readonly",
    "",
  );
  await settings.getByLabel("Nimi", { exact: true }).fill("Alex Newname");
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

test("account settings save a business name without a display name", async ({ page }) => {
  const workspace = makeWorkspace();
  workspace.user.name = null;
  const newName = "Renamed Studio";
  const saveRequests = [];

  await page.setViewportSize({ width: 320, height: 720 });
  await page.route(/\/api\/dashboard\/(profile|business)$/, async (route) => {
    const request = route.request();
    const endpoint = new URL(request.url()).pathname;
    saveRequests.push({ endpoint, method: request.method(), body: request.postDataJSON() });
    workspace.business.name = newName;
    await route.fulfill({ json: { user: workspace.user, business: { name: newName } } });
  });
  await openDashboard(page, workspace);

  const account = page.getByRole("button", { name: "Ava konto menüü" });
  await expect(account.locator("svg")).toHaveCount(0);
  expect((await account.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await account.focus();
  await account.press("Enter");
  await expect(account).toHaveAttribute("aria-expanded", "true");

  const theme = page.getByRole("combobox", { name: "Teema" });
  await theme.click({ position: { x: 18, y: 22 } });
  await expect.poll(() => theme.evaluate((select) => select.matches(":open"))).toBe(true);
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(theme).toHaveValue("dark");

  const accountSettings = page.getByRole("button", { name: "Konto seaded" });
  const settingsIcon = accountSettings.locator(":scope > svg");
  await expect(settingsIcon).toBeVisible();
  await settingsIcon.click();
  const settings = page.getByRole("dialog", { name: "Konto seaded" });
  const businessName = settings.getByLabel("Ettevõtte nimi");
  const save = settings.getByRole("button", { name: "Salvesta" });
  await expect(settings.getByLabel("Nimi", { exact: true })).toHaveValue("");
  await expect(businessName).toHaveValue("Demo Studio");
  await expect(save).toBeDisabled();
  await businessName.fill("   ");
  await expect(save).toBeDisabled();
  await businessName.fill(newName);
  await expect(save).toBeEnabled();
  await save.click();

  await expect(settings).toBeHidden();
  await expect(page.locator(".dashboard-workspace-name")).toHaveText(newName);
  expect(saveRequests).toEqual([
    { endpoint: "/api/dashboard/business", method: "PATCH", body: { businessId, name: newName } },
  ]);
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
