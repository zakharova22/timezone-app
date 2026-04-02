import { test as base } from "@playwright/test";
import { TimezoneAppPage } from "../page-objects/time-keeper-page";

type AppFixtures = {
  /** A TimezoneAppPage instance starting from a clean (empty localStorage) state. */
  appPage: TimezoneAppPage;
};

/**
 * Extend the base Playwright `test` with a pre-configured `appPage` fixture.
 * This fixture navigates to the app, clears localStorage to ensure a clean state,
 */
export const test = base.extend<AppFixtures>({
  appPage: async ({ page }, use) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("timekeeperdb"));
    await page.reload();
    await use(new TimezoneAppPage(page));
  },
});

export { expect } from "@playwright/test";
