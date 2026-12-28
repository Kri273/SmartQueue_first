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

test("automatic-only booking skips the specialist step and submits automatic assignment", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.clock.setFixedTime(new Date("2026-12-10T08:00:00Z"));
  await mockPublicBusiness(page, { services: [{ ...service, bookingAssignmentMode: "AUTO_ONLY" }] });
  const startAt = "2026-12-10T10:00:00.000Z";
  await page.route("**/api/public/businesses/demo-shop/availability?*", async (route) => {
    const query = new URL(route.request().url()).searchParams;
    expect(query.get("assignment")).toBe("auto");
    expect(query.has("employeeId")).toBe(false);
    await route.fulfill({ json: { slots: [{ startAt, endAt: "2026-12-10T10:45:00.000Z" }] } });
  });

  let bookingPayload;
  await page.route("**/api/public/businesses/demo-shop/bookings", async (route) => {
    bookingPayload = route.request().postDataJSON();
    await route.fulfill({ status: 201, json: {
      booking: { startAt, serviceName: service.name, employee: { name: employee.name } },
    } });
  });

  await page.goto("/business/demo-shop/book");
  const serviceOption = page.getByRole("button", { name: /Consultation/ });
  const dateHeading = page.getByRole("heading", { name: "Vali kuupäev ja kellaaeg" });
  await serviceOption.click();
  await expect(dateHeading).toBeVisible();
  await expect(page.locator(".business-booking-steps li")).toHaveCount(3);
  await expect(page.locator(".business-booking-steps")).not.toContainText("Vali spetsialist");
  await expect(page.locator(".business-booking-current-step")).toContainText(/2.*3/);
  await page.getByRole("button", { name: "Tagasi", exact: true }).click();
  await expect(serviceOption).toBeVisible();
  await page.goForward();
  await expect(dateHeading).toBeVisible();

  await page.goto("/business/demo-shop/book?service=service-one");
  await expect(dateHeading).toBeVisible();
  await page.getByRole("button", { name: "12:00", exact: true }).click();
  await page.getByRole("button", { name: "Jätka", exact: true }).click();
  await page.getByLabel("Sinu nimi").fill("Test Customer");
  await page.getByLabel("E-posti aadress").fill("customer@example.com");
  await page.getByRole("button", { name: "Kinnita broneering" }).click();
  await expect(page.locator(".business-confirmation-summary")).toContainText(employee.name);
  expect(bookingPayload).toMatchObject({ assignment: "auto", startAt, serviceId: service.id });
  expect(bookingPayload).not.toHaveProperty("employeeId");
});

test("named-only booking offers specialists without the automatic option", async ({ page }) => {
  await mockPublicBusiness(page, { services: [{ ...service, bookingAssignmentMode: "NAMED_ONLY" }] });
  await page.goto("/business/demo-shop/book?service=service-one");
  await expect(page.getByRole("heading", { name: "Vali spetsialist" })).toBeVisible();
  await expect(page.getByRole("button", { name: employee.name, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sobib iga vaba spetsialist" })).toHaveCount(0);
});

test("public business pages show services, about details, and a free map embed", async ({
  page,
}) => {
  await mockPublicBusiness(page, { business: { ...business, heroWelcome: ` ${business.name.toUpperCase()} ` } });
  await page.goto("/business/demo-shop");

  const heading = page.getByRole("heading", { name: "Leia sobiv broneeringuaeg" });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCSS("font-family", /^"?Montserrat"?,/);
  await expect(page.locator(".business-eyebrow")).toHaveCount(0);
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

  const allServices = page.getByRole("link", { name: "All services", exact: true });
  await expect(allServices.locator("svg")).toBeVisible();
  await allServices.click();
  await expect(page.getByRole("heading", { name: "Services", exact: true })).toBeVisible();
  await expect(page.locator(".business-eyebrow")).toHaveCount(0);

  await page.getByRole("navigation").getByRole("link", { name: "About" }).click();
  await expect(page.getByRole("heading", { name: "About" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle("About · Demo Studio");
  await expect(page.locator(".business-eyebrow")).toHaveCount(0);
  const contact = page.locator(".business-contact-card");
  const contactHeading = contact.getByRole("heading", { name: "Contact", exact: true });
  await expect(contactHeading).toBeVisible();
  await expect(contact.getByText(business.address, { exact: true })).toHaveCount(0);
  await expect(page.locator(".business-map-card").getByRole("heading", { name: business.address, exact: true })).toBeVisible();
  await expect(page.getByTitle("Demo Studio — Location")).toHaveAttribute(
    "src",
    /google\.com\/maps\?q=/,
  );
  const galleryHeading = page.getByRole("heading", { name: "Gallery", exact: true });
  await expect(galleryHeading).toBeVisible();
  await expect(contactHeading).toHaveCSS("font-size", await galleryHeading.evaluate((element) => getComputedStyle(element).fontSize));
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
    business: { ...business, heroWelcome: "Tere tulemast", primaryColor: "#ffffff", accentColor: "#f8e98e", coverImageUrl: photo, galleryImageUrls: [photo] },
    employees: [{ ...employee, profileImageUrl: null }],
  });
  await page.goto("/business/demo-shop");
  await expect(page.locator(".business-hero-image")).toHaveAttribute("src", photo);
  await expect(page.locator(".business-eyebrow")).toHaveText("Tere tulemast");
  await expect(page.locator(".business-team-avatars .business-portrait-initials")).toHaveText("MK");
  const bookLink = page.locator(".business-site-header").getByRole("link", { name: "Broneeri aeg" });
  await expect(bookLink).toHaveCSS("color", "rgb(0, 0, 0)");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.setViewportSize({ width: 320, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  const brand = await page.locator(".business-site-brand").boundingBox();
  const book = await bookLink.boundingBox();
  expect(Math.abs((brand.y + brand.height / 2) - (book.y + book.height / 2))).toBeLessThan(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.getByRole("navigation").getByRole("link", { name: "Meist" }).click();
  await expect(page.locator(".business-gallery-grid img")).toHaveAttribute("src", photo);
  await expect(page.locator(".business-person-card .business-portrait-initials")).toHaveText("MK");
});

test("changing the booking date keeps the scrolled page steady while times update", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => localStorage.setItem("smartQueuePublicLanguage", "en"));
  await page.clock.setFixedTime(new Date("2026-12-07T08:00:00Z"));
  await mockPublicBusiness(page);
  let releaseEmptyDay;
  const emptyDay = new Promise((resolve) => {
    releaseEmptyDay = resolve;
  });
  await page.route(/\/availability\?/, async (route) => {
    const date = new URL(route.request().url()).searchParams.get("date");
    if (date === "2026-12-08") await emptyDay;
    const slots = date === "2026-12-07"
      ? Array.from({ length: 20 }, (_, index) => ({
          startAt: new Date(Date.parse(`${date}T08:00:00Z`) + index * 15 * 60_000).toISOString(),
        }))
      : [];
    await route.fulfill({ json: { slots } });
  });

  await page.goto("/business/demo-shop/book?service=service-one");
  await page.getByRole("button", { name: "Mari Kas", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const timeButtons = page.getByRole("button", { name: /^\d{2}:\d{2}$/ });
  await expect(timeButtons).toHaveCount(20);
  await page.evaluate(() => document.fonts.ready);
  await page.locator(".business-booking-panel > section").evaluate((step) =>
    Promise.all(step.getAnimations().map((animation) => animation.finished)),
  );
  const scrollY = await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    return window.scrollY;
  });
  expect(scrollY).toBeGreaterThan(0);

  const tuesday = page.getByRole("button", { name: "Tue 8", exact: true });
  try {
    await expect(tuesday).toBeInViewport({ ratio: 1 });
    await tuesday.click();
    await expect(page.getByRole("status")).toHaveText("Loading…");
    await expect(timeButtons).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  } finally {
    releaseEmptyDay();
  }
  await expect(page.getByRole("button", { name: "Next available date" })).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);

  await page.getByRole("button", { name: "Mon 7", exact: true }).click();
  await expect(timeButtons).toHaveCount(20);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  await timeButtons.last().click();
  await expect(timeButtons.last()).toHaveAttribute("aria-pressed", "true");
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
  await page.getByRole("button", { name: "Mari Kas", exact: true }).click();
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
  const specialist = page.getByRole("button", { name: "Mari Kas", exact: true });
  await expect(page.getByRole("button", { name: "Any available employee" })).toBeVisible();
  const nextStep = page.getByRole("button", { name: "Continue", exact: true });
  const specialistInfo = page.getByRole("button", { name: "About Mari Kas" });
  const description = page.getByRole("region", { name: "About Mari Kas" });
  await specialistInfo.click();
  await expect(description).toBeVisible();
  const infoBounds = await description.boundingBox();
  expect(infoBounds.x).toBeGreaterThanOrEqual(0);
  expect(infoBounds.x + infoBounds.width).toBeLessThanOrEqual(320);
  await expect(nextStep).toBeDisabled();
  await specialist.click();
  await expect(description).toBeHidden();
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
  const privacy = page.getByRole("complementary", { name: "Booking privacy notice" });
  await expect(privacy).toContainText(/90 days after its scheduled end/);
  await privacy.getByText("More about your privacy rights").click();
  await expect(privacy.getByRole("link", { name: "Business contact details" })).toHaveAttribute(
    "href", "/business/demo-shop/about#business-contact",
  );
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
  const customerEmail = "booking-confirmation-long-address@appointments.example.com";
  await page.clock.setFixedTime(new Date("2026-12-10T08:00:00Z"));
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
  await expect(page.locator(".business-eyebrow")).toHaveCount(0);
  const steps = page.locator(".business-booking-steps");
  await expect(steps.locator('[aria-current="step"]')).toContainText("Vali spetsialist");
  const serviceStep = steps.getByRole("button", { name: "Vali teenus" });
  const dateStep = steps.getByRole("button", { name: "Vali kuupäev ja kellaaeg" });
  const detailsStep = steps.getByRole("button", { name: "Sinu andmed" });
  await expect(serviceStep).toBeEnabled();
  await expect(dateStep).toBeDisabled();
  await expect(detailsStep).toBeDisabled();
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
  const specialist = page.getByRole("button", { name: "Mari Kas", exact: true });
  const specialistInfo = page.getByRole("button", { name: "Spetsialisti Mari Kas tutvustus" });
  const description = page.getByText(employee.description, { exact: true });
  const continueButton = page.getByRole("button", { name: "Jätka", exact: true });
  const continueBefore = await continueButton.boundingBox();
  await expect(description).toBeHidden();
  await specialistInfo.press("Enter");
  await expect(description).toBeVisible();
  await expect(specialistInfo).toHaveAttribute("aria-expanded", "true");
  await expect(specialist).toHaveAttribute("aria-pressed", "false");
  expect(await continueButton.boundingBox()).toEqual(continueBefore);
  await page.keyboard.press("Escape");
  await expect(description).toBeHidden();
  await expect(specialistInfo).toBeFocused();
  await specialist.click();
  await dateStep.click();

  await expect(page.getByRole("heading", { name: "Vali kuupäev ja kellaaeg" })).toBeVisible();
  await page.getByRole("button", { name: "Kuu", exact: true }).click();
  await expect(page.locator(".rdp-root")).toBeVisible();
  await page.getByRole("button", { name: "Nädal", exact: true }).click();
  await expect(page.getByRole("button", { name: /\d{2}:\d{2}/ })).toBeVisible();
  await page.getByRole("button", { name: /\d{2}:\d{2}/ }).click();
  await page.getByRole("button", { name: "Jätka" }).click();

  await expect(page.getByRole("complementary", { name: "Broneeringu andmekaitseteave" })).toContainText("90 päeva");
  await page.getByLabel("Sinu nimi").fill("Test Customer");
  await page.getByLabel("E-posti aadress").fill(customerEmail);
  await serviceStep.click();
  await expect(page.getByRole("heading", { name: "Vali teenus" })).toBeFocused();
  await detailsStep.press("Enter");
  await expect(page.getByRole("heading", { name: "Sinu andmed" })).toBeFocused();
  await expect(page.getByLabel("Sinu nimi")).toHaveValue("Test Customer");
  await page.getByRole("button", { name: "Muuda aega" }).click();
  await expect(page.getByRole("heading", { name: "Vali kuupäev ja kellaaeg" })).toBeFocused();
  await detailsStep.click();
  await expect(page.getByLabel("E-posti aadress")).toHaveValue(customerEmail);
  await page.getByRole("button", { name: "Kinnita broneering" }).click();

  await expect(page.getByRole("heading", { name: "Test Customer, sinu aeg on broneeritud!" })).toBeVisible();
  await expect(page.locator(".business-eyebrow")).toHaveCount(0);
  expect(bookingPayload).toMatchObject({
    customerName: "Test Customer",
    customerEmail,
    employeeId: employee.id,
    serviceId: service.id,
  });

  await page.getByRole("button", { name: "Keel: English" }).click();
  await expect(page.getByRole("heading", { name: "Test Customer, your time is booked!" })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  const summary = page.locator(".business-confirmation-summary");
  await expect(summary.locator("strong")).toHaveText([
    service.name,
    employee.name,
    "Thursday 10 December",
    "12:00",
    customerEmail,
  ]);
  expect(await summary.evaluate((element) => element.scrollWidth)).toBe(await summary.evaluate((element) => element.clientWidth));
});
