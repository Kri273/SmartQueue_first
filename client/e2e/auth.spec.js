import { expect, test } from "@playwright/test";

test("mobile sign-in keeps the form above the fold and exposes server errors", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({ status: 401, json: { message: "Vale e-post või parool." } }),
  );
  await page.goto("/login");

  await expect(page.getByRole("heading", { name: "Logi tööruumi sisse" })).toBeVisible();
  const header = await page.locator(".auth-brand-panel").boundingBox();
  expect(header.height).toBeLessThan(80);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.getByLabel("E-posti aadress:").fill("demo@example.com");
  await page.getByLabel("Parool:").fill("sample-password");
  const submit = page.getByRole("button", { name: "Logi sisse" });
  await expect(submit).toBeInViewport();
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("Vale e-post või parool.");

  await page.getByRole("link", { name: "Loo konto" }).click();
  await expect(page.getByRole("heading", { name: "Loo ettevõtte konto" })).toBeVisible();
  await expect(page.getByLabel("Ettevõtte nimi:")).toBeVisible();
});
