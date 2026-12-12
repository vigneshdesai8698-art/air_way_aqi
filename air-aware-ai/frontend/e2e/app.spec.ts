import { expect, test } from "@playwright/test";

const ALL_ROUTES = [
  "/",
  "/dashboard",
  "/live",
  "/map",
  "/aircast",
  "/intelligence",
  "/cleanair",
  "/guardian",
  "/community",
  "/alerts",
  "/settings",
  "/methodology",
];

test.describe("AirAware AI End-to-End Verification", () => {
  test("all 12 pages load without uncaught page errors or horizontal overflow", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    for (const route of ALL_ROUTES) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("body")).toBeVisible();
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2
      );
      expect(hasOverflow, `Horizontal overflow detected on ${route}`).toBe(false);
    }

    expect(pageErrors).toEqual([]);
  });

  test("dashboard interactive controls: standard switch, theme toggle, and GPS denied handling", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      permissions: [], // No geolocation permission granted
    });
    const page = await context.newPage();

    // Stub geolocation to fail with PERMISSION_DENIED
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "geolocation", {
        value: {
          getCurrentPosition: (_ok: unknown, err: (e: { code: number }) => void) => {
            err({ code: 1 });
          },
        },
      });
    });

    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await expect(page.getByText(/Environmental Command Dashboard/i)).toBeVisible();

    // Test GPS permission denied handling
    await page.getByRole("button", { name: /Detect my location/i }).click();
    await expect(page.getByText(/Location permission denied/i)).toBeVisible();

    // Test AQI Standard switch
    await page.getByRole("button", { name: "India CPCB" }).click();
    await expect(page.getByText("India CPCB NAQI")).toBeVisible();

    // Test Dark/Light toggle
    await page.getByRole("button", { name: /Toggle color theme/i }).click();
    const hasDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
    expect(hasDark).toBe(true);

    await context.close();
  });

  test("mobile responsiveness and drawer navigation", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();

    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Open navigation menu/i }).click();
    await expect(page.getByRole("link", { name: /AirCast AI Forecast/i })).toBeVisible();
    await page.getByRole("link", { name: /AirCast AI Forecast/i }).click();
    await expect(page).toHaveURL(/\/aircast/);

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasOverflow).toBe(false);
    await context.close();
  });

  test("community report form validation and submission", async ({ page }) => {
    await page.goto("/community", { waitUntil: "networkidle" });
    await page.getByPlaceholder(/Describe visible smoke/i).fill("Visible construction dust plume near metro pillar");
    await page.getByRole("button", { name: /Submit Report/i }).click();
    await expect(page.getByText(/Marked as 'unverified'/i)).toBeVisible();
  });

  test("smart alerts rule creation and live evaluation", async ({ page }) => {
    await page.goto("/alerts", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Create Alert Rule/i }).click();
    await page.getByRole("button", { name: /Evaluate Rules Against Live AQI Now/i }).click();
    await expect(page.getByText(/Evaluated active rules:/i)).toBeVisible();
  });
});
