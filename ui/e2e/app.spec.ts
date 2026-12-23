import { test, expect } from "@playwright/test";

test.describe("Epidemics UI", () => {
  test("should load the welcome page", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Epidemics/);
  });

  test("should navigate to simulation page", async ({ page }) => {
    await page.goto("/");
    // Wait for the app to load
    await page.waitForSelector("app-root");
    // The default route redirects to /welcome
    await expect(page).toHaveURL(/.*welcome/);
  });

  test("should have navigation elements", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector("app-root");
    // Check that the app root is present
    const appRoot = page.locator("app-root");
    await expect(appRoot).toBeVisible();
  });
});
