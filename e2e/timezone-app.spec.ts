import { test, expect } from "../fixtures/base-fixtures";

test.describe("Local timezone auto-creation", () => {
  test("shows a local timezone row on fresh load", async ({ appPage }) => {
    await expect(appPage.localBadge).toBeVisible();
    await expect(appPage.localRow).toBeVisible();
  });

  test('the "(You)" row displays the browser\'s own timezone', async ({
    appPage,
  }) => {
    const browserTimezone = await appPage.page.evaluate(
      () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
    const timezoneCell = appPage.localRow.locator("td").nth(1);
    await expect(timezoneCell).toContainText(browserTimezone);
  });

  test('the "(You)" row displays the current local time', async ({
    appPage,
  }) => {
    const timeCell = appPage.localRow.locator("td").nth(2);
    await expect(timeCell).not.toBeEmpty();
  });

  test('creates only one "(You)" row even after multiple reloads', async ({
    appPage,
  }) => {
    await appPage.page.reload();
    await appPage.page.reload();
    await expect(appPage.localBadge).toHaveCount(1);
  });
});

test.describe("Adding timezones", () => {
  test('shows the add form when "Add timezone" is clicked', async ({
    appPage,
  }) => {
    await appPage.openAddTimezoneForm();

    await expect(appPage.labelInput).toBeVisible();
    await expect(appPage.timezoneSelect).toBeVisible();
    await expect(appPage.saveButton).toBeVisible();
  });

  test('closes the form when "Add timezone" is clicked while the form is open', async ({
    appPage,
  }) => {
    await appPage.openAddTimezoneForm();
    await appPage.addTimezoneButton.click();

    await expect(appPage.labelInput).not.toBeVisible();
  });

  test("adds a row with the entered label and selected timezone", async ({
    appPage,
  }) => {
    await appPage.addTimezone("Europe HQ", "America/New_York");

    await expect(appPage.getRowByLabel("Europe HQ")).toBeVisible();
    await expect(appPage.getTimezoneCell("Europe HQ")).toContainText(
      "America/New_York",
    );
  });

  test("shows the current time for the newly added row", async ({
    appPage,
  }) => {
    await appPage.addTimezone("East Coast", "America/New_York");

    const timeText = await appPage.getTimeCell("East Coast").textContent();
    // Accepts 12-hour ("3:45 PM") and 24-hour ("15:45") — depends on browser locale
    expect(timeText?.trim()).toMatch(/^\d{1,2}:\d{2}(\s?(AM|PM))?$/i);
  });

  test("hides the form after a successful submission", async ({ appPage }) => {
    await appPage.addTimezone("West Coast", "America/Los_Angeles");

    await expect(appPage.labelInput).not.toBeVisible();
  });

  test("does not add a row when the label is empty", async ({ appPage }) => {
    const rowCountBefore = await appPage.tableRows.count();

    await appPage.openAddTimezoneForm();
    await appPage.timezoneSelect.selectOption("America/Chicago");
    await appPage.saveButton.click();

    await expect(appPage.labelInput).toBeVisible(); // form stays open
    expect(await appPage.tableRows.count()).toBe(rowCountBefore);
  });

  test("does not add a row when no timezone is selected", async ({
    appPage,
  }) => {
    const rowCountBefore = await appPage.tableRows.count();

    await appPage.openAddTimezoneForm();
    await appPage.labelInput.fill("Nowhere");
    await appPage.saveButton.click();

    await expect(appPage.labelInput).toBeVisible(); // form stays open
    expect(await appPage.tableRows.count()).toBe(rowCountBefore);
  });

  test("row count increases by one after a valid submission", async ({
    appPage,
  }) => {
    const rowCountBefore = await appPage.tableRows.count();
    await appPage.addTimezone("New Entry", "America/Chicago");
    expect(await appPage.tableRows.count()).toBe(rowCountBefore + 1);
  });

  test("adding the same timezone again replaces the existing entry", async ({
    appPage,
  }) => {
    await appPage.addTimezone("First Label", "America/New_York");
    await appPage.addTimezone("Second Label", "America/New_York"); // same IANA zone

    // App deduplicates by IANA zone — only the latest entry should remain
    await expect(appPage.getRowByLabel("First Label")).not.toBeVisible();
    await expect(appPage.getRowByLabel("Second Label")).toBeVisible();
  });

  // BUG: spec says "any timezone" and cites CEST as an example, but only 6 US zones are offered
  test("[BUG] timezone dropdown is missing international options (e.g. CEST)", async ({
    appPage,
  }) => {
    await appPage.openAddTimezoneForm();

    const availableOptions = await appPage.timezoneSelect
      .locator("option")
      .allTextContents();
    // Spec example: "Europe HQ", timezone CEST → European options must be present
    expect(availableOptions).toContain("Central European Time");
  });
});

test.describe("Deleting timezones", () => {
  test("removes the row when Delete is clicked", async ({ appPage }) => {
    await appPage.addTimezone("Temp", "America/Chicago");
    await appPage.deleteRow("Temp");

    await expect(appPage.getRowByLabel("Temp")).not.toBeVisible();
  });

  test("other rows remain visible after a row is deleted", async ({
    appPage,
  }) => {
    await appPage.addTimezone("Keep", "America/Denver");
    await appPage.addTimezone("Remove", "America/Chicago");

    await appPage.deleteRow("Remove");

    await expect(appPage.getRowByLabel("Keep")).toBeVisible();
    await expect(appPage.localBadge).toBeVisible();
  });

  // BUG: the "(You)" row's delete button is enabled — spec requires the row to be undeletable
  test('[BUG] the "(You)" row can be deleted — it should be protected', async ({
    appPage,
  }) => {
    // Expect no delete button on the local row at all
    await expect(
      appPage.localRow.getByRole("button", { name: /Delete/ }),
    ).toHaveCount(0);
  });

  test('the "(You)" row persists after all other rows are deleted', async ({
    appPage,
  }) => {
    await appPage.addTimezone("Zone A", "America/New_York");
    await appPage.addTimezone("Zone B", "America/Los_Angeles");

    await appPage.deleteRow("Zone A");
    await appPage.deleteRow("Zone B");

    await expect(appPage.localBadge).toBeVisible();
  });
});

test.describe("Table sorted by current time", () => {
  // Fix the clock to noon UTC before each test so displayed times are predictable
  // and midnight-crossing cannot cause false passes or failures.
  //   Pacific/Honolulu (UTC-10) = 02:00 AM  ← earliest
  //   America/Juneau   (UTC-9)  = 03:00 AM
  //   America/New_York (UTC-5)  = 07:00 AM  ← latest
  //
  // Labels are intentionally reverse-alphabetical (ZZ / MM / AA) so a correct
  // time-based sort always CONFLICTS with alphabetical order — impossible to pass by coincidence.

  test.beforeEach(async ({ page }) => {
    // Set fixed clock before reload so the initial render also uses predictable time
    await page.clock.setFixedTime(new Date("2026-01-15T12:00:00Z"));
    await page.evaluate(() => localStorage.removeItem("timekeeperdb"));
    await page.reload();
  });

  // BUG: rows appear in alphabetical label order instead of by current time
  test("[BUG] table is sorted alphabetically instead of by current time", async ({
    appPage,
  }) => {
    await appPage.addTimezone("ZZ Hawaii", "Pacific/Honolulu"); // 02:00 AM — time-first, alpha-last
    await appPage.addTimezone("AA New York", "America/New_York"); // 07:00 AM — time-last, alpha-first

    const rowLabels = await appPage.getRowLabels();
    const hawaiiIndex = rowLabels.findIndex((label) =>
      label.includes("ZZ Hawaii"),
    );
    const newYorkIndex = rowLabels.findIndex((label) =>
      label.includes("AA New York"),
    );

    // Hawaii (02:00 AM) must appear before New York (07:00 AM)
    expect(hawaiiIndex).toBeLessThan(newYorkIndex);
  });

  test("[BUG] adding a third timezone does not produce correct time order", async ({
    appPage,
  }) => {
    // Alaska (03:00 AM) must sit between Hawaii (02:00 AM) and New York (07:00 AM)
    // Alphabetical order of the labels is AA < MM < ZZ — the opposite of correct time order
    await appPage.addTimezone("ZZ Hawaii", "Pacific/Honolulu"); // 02:00 AM
    await appPage.addTimezone("MM Alaska", "America/Juneau"); // 03:00 AM
    await appPage.addTimezone("AA New York", "America/New_York"); // 07:00 AM

    const rowLabels = await appPage.getRowLabels();
    const hawaiiIndex = rowLabels.findIndex((label) =>
      label.includes("ZZ Hawaii"),
    );
    const alaskaIndex = rowLabels.findIndex((label) =>
      label.includes("MM Alaska"),
    );
    const newYorkIndex = rowLabels.findIndex((label) =>
      label.includes("AA New York"),
    );

    expect(hawaiiIndex).toBeLessThan(alaskaIndex);
    expect(alaskaIndex).toBeLessThan(newYorkIndex);
  });
});
