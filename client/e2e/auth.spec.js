import { expect, test } from "@playwright/test";

test("the auth forms have one heading and the brand headline stays still", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/login");

  const headline = page.locator(".auth-brand-title");
  await expect(headline).toHaveText("Broneeringud ja tööajad ühes kohas");
  await expect(headline).toHaveCSS("font-family", /^"Space Grotesk",/);
  await expect(headline).toHaveCSS("font-weight", "700");
  await expect(headline).toHaveCSS("animation-name", "none");

  const fontLoaded = await headline.evaluate(async (element) => {
    const { fontSize } = getComputedStyle(element);
    const faces = await document.fonts.load(`700 ${fontSize} "Space Grotesk"`, element.textContent);
    return faces.some((face) => face.status === "loaded");
  });
  expect(fontLoaded).toBe(true);

  await page.getByRole("button", { name: "Keel: English" }).click();
  const formHeading = page.getByRole("heading", { level: 1 });
  await expect(formHeading).toHaveText("Sign in to manage your business bookings");
  await expect(page.locator(".auth-intro p")).toHaveCount(0);

  await page.getByRole("link", { name: "Create account" }).click();
  await expect(formHeading).toHaveText("Create your business account");
  await expect(page.locator(".auth-intro p")).toHaveCount(0);
  await expect(headline).toHaveText("Bookings and working hours in one place");
  await expect(headline).toHaveCSS("font-family", /^"Space Grotesk",/);
  await expect(headline).toHaveCSS("animation-name", "none");
});

test("mobile authentication keeps the form above the fold and remembers the language", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({ status: 401, json: { message: "Vale e-posti aadress või parool." } }),
  );
  await page.goto("/login");

  const heading = page.getByRole("heading", { name: "Logi sisse, et hallata oma ettevõtte broneeringuid" });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCSS("font-family", /^"?Montserrat"?,/);
  const montserratFaces = await page.evaluate(async () => {
    const faces = await document.fonts.load('400 16px "Montserrat"', "õäöüšž");
    return faces.filter((face) => face.status === "loaded").length;
  });
  expect(montserratFaces).toBe(2);
  const header = await page.locator(".auth-brand-panel").boundingBox();
  expect(header.height).toBeLessThan(80);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.getByLabel("E-posti aadress").fill("demo@example.com");
  await page.getByLabel("Parool", { exact: true }).fill("sample-password");
  await page.getByRole("button", { name: "Näita parooli" }).click();
  const submit = page.getByRole("button", { name: "Logi sisse" });
  await expect(submit).toBeInViewport();
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("Vale e-posti aadress või parool.");
  await expect(page.getByLabel("Parool", { exact: true })).toHaveAttribute("type", "password");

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
  await expect(heading).toBeVisible();
});

for (const { path, autocomplete } of [
  { path: "/login", autocomplete: "current-password" },
  { path: "/register", autocomplete: "new-password" },
]) {
  test(`password visibility on ${path} resets after inactivity and backgrounding`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.install();
    await page.goto(path);
    await page.getByRole("button", { name: "Keel: English" }).click();

    const password = page.getByLabel("Password", { exact: true });
    const show = page.getByRole("button", { name: "Show password" });
    await expect(password).toHaveAttribute("type", "password");
    await expect(password).toHaveAttribute("autocomplete", autocomplete);
    await password.fill("sample-password");
    await show.press("Enter");
    await expect(password).toHaveAttribute("type", "text");
    await expect(password).toHaveAttribute("autocomplete", "off");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(password).toHaveAttribute("type", "password");

    await show.click();
    await page.clock.fastForward(3_000);
    await password.fill("sample-password-edited");
    await page.clock.fastForward(3_000);
    await expect(password).toHaveAttribute("type", "text");
    await page.clock.fastForward(2_000);
    await expect(password).toHaveAttribute("type", "password");
    await expect(password).toHaveValue("sample-password-edited");

    await show.click();
    const typeWhenHidden = await password.evaluate((input) => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
      delete document.hidden;
      return input.type;
    });
    expect(typeWhenHidden).toBe("password");

    for (const eventName of ["blur", "pagehide"]) {
      await show.click();
      const typeAfterEvent = await password.evaluate((input, name) => {
        window.dispatchEvent(new Event(name));
        return input.type;
      }, eventName);
      expect(typeAfterEvent).toBe("password");
    }
    await expect(password).toHaveAttribute("autocomplete", autocomplete);
    await expect(password).toHaveValue("sample-password-edited");
  });
}
