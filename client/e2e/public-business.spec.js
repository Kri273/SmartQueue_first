import { expect, test } from "@playwright/test";

const business = {
  id: "business-public",
  name: "Demo Studio",
  slug: "demo-shop",
  timezone: "Europe/Tallinn",
  currency: "EUR",
  description: "A welcoming studio for your next appointment.",
  address: "Pärnu mnt 10, Tallinn",
  contactPhone: "+372 5555 0101",
  contactEmail: "hello@example.com",
  logoImageUrl: null,
  coverImageUrl: null,
  galleryImageUrls: [],
  primaryColor: "#172e54",
  accentColor: "#2663eb",
};

const service = {
  id: "service-one",
  name: "Consultation",
  description: "A personal consultation.",
  durationMinutes: 45,
  price: "35.00",
  employeeServices: [{ employee: { id: "employee-one", name: "Mari Kas" } }],
};

const employee = {
  id: "employee-one",
  name: "Mari Kas",
  description: "Specialist in personalized treatments.",
  profileImageUrl: "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=",
  employeeServices: [{ serviceId: service.id }],
};

async function mockPublicBusiness(page, overrides = {}) {
  await page.route("**/api/public/businesses/demo-shop", async (route) => {
    await route.fulfill({
      json: { business, services: [service], employees: [employee], ...overrides },
    });
  });
}

test("public business pages show services, about details, and a free map embed", async ({
  page,
}) => {
  await mockPublicBusiness(page);
  await page.goto("/business/demo-shop");

  const heading = page.getByRole("heading", { name: "Leia sobiv broneeringuaeg" });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCSS("font-family", /^"?Inter"?,/);
  await expect(page.locator(".business-hero-image")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Populaarsed teenused" })).toBeVisible();
  await expect(page.locator(".business-team-avatars img").first()).toHaveAttribute(
    "src",
    employee.profileImageUrl,
  );
  await page.getByRole("button", { name: "Keel: English" }).click();
  await expect(page.getByRole("heading", { name: "Find a time that works for you" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Book a time" }).first()).toHaveAttribute(
    "href",
    "/business/demo-shop/book",
  );

  await page.getByRole("navigation").getByRole("link", { name: "About" }).click();
  await expect(page.getByRole("heading", { name: "About" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle("About · Demo Studio");
  await expect(page.getByTitle("Demo Studio — Location")).toHaveAttribute(
    "src",
    /google\.com\/maps\?q=/,
  );
  await expect(page.getByRole("heading", { name: "Gallery" })).toBeVisible();
  await expect(page.getByText("The business hasn’t added gallery photos yet.")).toBeVisible();
  await expect(page.locator(".business-person-card img").first()).toHaveAttribute(
    "src",
    employee.profileImageUrl,
  );
  await expect(page.getByText(employee.description)).toBeVisible();
});

test("public branding keeps light buttons readable and preserves configured photos", async ({ page }) => {
  const photo = employee.profileImageUrl;
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPublicBusiness(page, {
    business: { ...business, primaryColor: "#ffffff", accentColor: "#f8e98e", coverImageUrl: photo, galleryImageUrls: [photo] },
    employees: [{ ...employee, profileImageUrl: null }],
  });
  await page.goto("/business/demo-shop");
  await expect(page.locator(".business-hero-image")).toHaveAttribute("src", photo);
  await expect(page.locator(".business-team-avatars .business-portrait-initials")).toHaveText("MK");
  const bookLink = page.locator(".business-site-header").getByRole("link", { name: "Broneeri aeg" });
  await expect(bookLink).toHaveCSS("color", "rgb(0, 0, 0)");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.getByRole("navigation").getByRole("link", { name: "Meist" }).click();
  await expect(page.locator(".business-gallery-grid img")).toHaveAttribute("src", photo);
  await expect(page.locator(".business-person-card .business-portrait-initials")).toHaveText("MK");
});

test("public booking returns to the available times when the selected slot is taken", async ({ page }) => {
  await mockPublicBusiness(page);
  let bookingAttempts = 0;
  await page.route("**/api/public/businesses/demo-shop/availability**", async (route) => {
    const date = new URL(route.request().url()).searchParams.get("date");
    const start = bookingAttempts === 0 ? "10:00" : "11:00";
    await route.fulfill({ json: { slots: [{ startAt: `${date}T${start}:00.000Z` }] } });
  });
  await page.route("**/api/public/businesses/demo-shop/bookings", async (route) => {
    bookingAttempts += 1;
    await route.fulfill({ status: 409, json: { message: "This time is no longer available." } });
  });

  await page.goto("/business/demo-shop/book?service=service-one");
  await page.getByRole("button", { name: /Mari Kas/ }).click();
  await page.getByRole("button", { name: "Jätka" }).click();
  const timeButtons = page.getByRole("button", { name: /^\d{2}:\d{2}$/ });
  await expect(timeButtons).toHaveCount(1);
  const oldTime = await timeButtons.first().innerText();
  await timeButtons.click();
  await page.getByRole("button", { name: "Jätka" }).click();
  await page.getByLabel("Sinu nimi").fill("Test Customer");
  await page.getByLabel("E-posti aadress").fill("test@example.com");
  await page.getByRole("button", { name: "Kinnita broneering" }).click();

  await expect(page.getByRole("alert")).toHaveText("See aeg ei ole enam saadaval. Vali uus aeg.");
  await expect(timeButtons).toHaveCount(1);
  await expect(timeButtons).not.toHaveText(oldTime);
  await timeButtons.click();
  await page.getByRole("button", { name: "Jätka" }).click();
  await expect(page.getByLabel("Sinu nimi")).toHaveValue("Test Customer");
  await expect(page.getByLabel("E-posti aadress")).toHaveValue("test@example.com");
});

test("the mobile wizard prioritizes the current step, finds the next date and keeps the draft on Back", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.addInitScript(() => localStorage.setItem("smartQueuePublicLanguage", "en"));
  await page.clock.setFixedTime(new Date("2026-12-30T08:00:00Z"));
  await mockPublicBusiness(page);
  await page.route(/\/availability\?/, async (route) => {
    const date = new URL(route.request().url()).searchParams.get("date");
    const slots = date === "2027-01-04" ? ["10:00", "11:00"].map((time) => ({
      startAt: `${date}T${time}:00.000Z`,
    })) : [];
    await route.fulfill({ json: { slots } });
  });
  await page.route(/\/availability\/next\?/, async (route) => {
    const query = new URL(route.request().url()).searchParams;
    expect(query.get("employeeId")).toBe(employee.id);
    expect(query.get("serviceId")).toBe(service.id);
    expect(query.get("date")).toBe("2026-12-30");
    await route.fulfill({ json: { date: "2027-01-04" } });
  });

  await page.goto("/business/demo-shop/services");
  await page.getByRole("main").getByRole("link", { name: "Book a time" }).click();
  const specialist = page.getByRole("button", { name: /Mari Kas/ });
  const nextStep = page.getByRole("button", { name: "Continue", exact: true });
  await specialist.click();
  await nextStep.click();

  const dateStep = page.getByRole("heading", { name: "Choose a date and time" });
  await expect(dateStep).toBeFocused();
  await expect(page.getByText("Step 3 of 4 · Date and time")).toBeVisible();
  const summary = page.locator(".business-booking-summary");
  const review = page.getByText("Review booking · €35.00", { exact: true });
  await expect(summary).toHaveJSProperty("open", false);
  expect((await dateStep.boundingBox()).y).toBeLessThan((await review.boundingBox()).y);
  await review.click();
  await expect(summary).toHaveJSProperty("open", true);
  await expect(summary.getByText("Consultation")).toBeVisible();
  await review.click();

  await page.goBack();
  await expect(specialist).toHaveAttribute("aria-pressed", "true");
  await page.goForward();
  await expect(dateStep).toBeFocused();
  await expect(page.getByRole("status")).toHaveText("No available times were found for this day.");

  await page.getByRole("button", { name: "Next available date" }).click();
  await expect(page.getByRole("heading", { name: "Monday 4 January" })).toBeVisible();
  await page.getByRole("button", { name: "12:00", exact: true }).click();
  await nextStep.click();
  const name = page.getByLabel("Your name");
  const email = page.getByLabel("Email address");
  const phone = page.getByLabel("Phone (optional)");
  await name.fill("Test Customer");
  await email.fill("test@example.com");
  await phone.fill("555-0101");
  await page.getByRole("button", { name: "Change time" }).click();
  await expect(dateStep).toBeFocused();
  await page.getByRole("button", { name: "13:00", exact: true }).click();
  await nextStep.click();
  await expect(name).toHaveValue("Test Customer");
  await expect(email).toHaveValue("test@example.com");
  await expect(phone).toHaveValue("555-0101");
  await page.goBack();
  await expect(dateStep).toBeFocused();
  await page.goForward();
  await expect(name).toHaveValue("Test Customer");
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain("test@example.com");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("public booking selects a service, employee, available time, and confirms", async ({
  page,
}) => {
  await mockPublicBusiness(page);
  await page.route("**/api/public/businesses/demo-shop/availability**", async (route) => {
    const url = new URL(route.request().url());
    const date = url.searchParams.get("date");
    await route.fulfill({
      json: {
        slots: [
          {
            startAt: `${date}T10:00:00.000Z`,
            endAt: `${date}T10:45:00.000Z`,
          },
        ],
      },
    });
  });
  let bookingPayload;
  await page.route("**/api/public/businesses/demo-shop/bookings", async (route) => {
    bookingPayload = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      json: {
        booking: {
          serviceName: service.name,
          startAt: bookingPayload.startAt,
          employee: { name: employee.name },
        },
      },
    });
  });

  await page.goto("/business/demo-shop/book?service=service-one");
  await expect(page.getByRole("heading", { name: "Vali spetsialist" })).toBeVisible();
  const steps = page.locator(".business-booking-steps");
  await expect(steps.locator('[aria-current="step"]')).toContainText("Vali spetsialist");
  const firstStep = steps.locator("li").first();
  expect(await firstStep.evaluate((step) => getComputedStyle(step, "::after").position)).toBe("static");
  const stepContent = page.locator(".business-booking-panel > section");
  await expect(stepContent).toHaveCSS("animation-name", "smartqueue-enter");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(stepContent).toHaveCSS("animation-name", "none");
  await expect(page.locator(".business-employee-option img").first()).toHaveAttribute(
    "src",
    employee.profileImageUrl,
  );
  await expect(page.getByText(employee.description)).toBeVisible();
  await page.getByRole("button", { name: /Mari Kas/ }).click();
  await page.getByRole("button", { name: "Jätka" }).click();

  await expect(page.getByRole("heading", { name: "Vali kuupäev ja kellaaeg" })).toBeVisible();
  await page.getByRole("button", { name: "Kuu" }).click();
  await expect(page.locator(".rdp-root")).toBeVisible();
  await page.getByRole("button", { name: "Nädal" }).click();
  await expect(page.getByRole("button", { name: /\d{2}:\d{2}/ })).toBeVisible();
  await page.getByRole("button", { name: /\d{2}:\d{2}/ }).click();
  await page.getByRole("button", { name: "Jätka" }).click();

  await page.getByLabel("Sinu nimi").fill("Test Customer");
  await page.getByLabel("E-posti aadress").fill("test@example.com");
  await page.getByRole("button", { name: "Kinnita broneering" }).click();

  await expect(page.getByRole("heading", { name: "Aeg on broneeritud" })).toBeVisible();
  expect(bookingPayload).toMatchObject({
    customerName: "Test Customer",
    customerEmail: "test@example.com",
    employeeId: employee.id,
    serviceId: service.id,
  });
});
