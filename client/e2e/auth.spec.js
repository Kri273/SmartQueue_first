import { expect, test } from "@playwright/test";

test("mobile authentication keeps the form above the fold and remembers the language", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({ status: 401, json: { message: "Vale e-posti aadress või parool." } }),
  );
  await page.goto("/login");

  await expect(page.getByRole("heading", { name: "Logi tööruumi sisse" })).toBeVisible();
  const header = await page.locator(".auth-brand-panel").boundingBox();
  expect(header.height).toBeLessThan(80);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.getByLabel("E-posti aadress").fill("demo@example.com");
  await page.getByLabel("Parool").fill("sample-password");
  const submit = page.getByRole("button", { name: "Logi sisse" });
  await expect(submit).toBeInViewport();
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("Vale e-posti aadress või parool.");

  const englishToggle = page.getByRole("button", { name: "Keel: English" });
  await expect(englishToggle).toHaveText("EN");
  await englishToggle.click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByLabel("Email address")).toHaveValue("demo@example.com");
  await expect(page.getByRole("alert")).toHaveText("Incorrect email address or password.");
  await page.getByRole("link", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Create your business account" })).toBeVisible();
  await expect(page.getByLabel("Business name")).toHaveAttribute("placeholder", "CompanyName Ltd");
  await expect(page.getByLabel("Email address")).toHaveAttribute("placeholder", "name@example.com");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter your business name.");

  const estonianToggle = page.getByRole("button", { name: "Language: Eesti" });
  await expect(estonianToggle).toHaveText("ET");
  await estonianToggle.press("Space");
  await expect(page.getByRole("heading", { name: "Loo ettevõtte konto" })).toBeVisible();
  await expect(page.getByLabel("Ettevõtte nimi")).toHaveAttribute("placeholder", "EttevõtteNimi OÜ");
  await expect(page.getByLabel("E-posti aadress")).toHaveAttribute("placeholder", "nimi@example.com");
  await expect(page.getByRole("alert")).toHaveText("Ettevõtte nimi on kohustuslik.");
  await page.getByRole("link", { name: "Logi sisse" }).click();
  await expect(page.getByRole("heading", { name: "Logi tööruumi sisse" })).toBeVisible();
});
