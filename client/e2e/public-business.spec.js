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

async function mockPublicBusiness(page) {
  await page.route("**/api/public/businesses/demo-shop", async (route) => {
    await route.fulfill({
      json: { business, services: [service], employees: [employee] },
    });
  });
}

test("public business pages show services, about details, and a free map embed", async ({
  page,
}) => {
  await mockPublicBusiness(page);
  await page.goto("/business/demo-shop");

  await expect(page.getByRole("heading", { name: "Hea enesetunne algab siit." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Populaarsed teenused" })).toBeVisible();
  await expect(page.locator(".business-team-avatars img").first()).toHaveAttribute(
    "src",
    employee.profileImageUrl,
  );
  await page.getByRole("button", { name: "Keel: English" }).click();
  await expect(page.getByRole("heading", { name: "Feel your best, starting here." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Book a time" }).first()).toHaveAttribute(
    "href",
    "/business/demo-shop/book",
  );

  await page.goto("/business/demo-shop/about");
  await expect(page.getByRole("heading", { name: "Meist" })).toBeVisible();
  await expect(page.getByTitle("Demo Studio — Asukoht")).toHaveAttribute(
    "src",
    /google\.com\/maps\?q=/,
  );
  await expect(page.getByRole("heading", { name: "Galerii" })).toBeVisible();
  await expect(page.locator(".business-person-card img").first()).toHaveAttribute(
    "src",
    employee.profileImageUrl,
  );
  await expect(page.getByText(employee.description)).toBeVisible();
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
