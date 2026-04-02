import { type Page, type Locator } from "@playwright/test";

export class TimezoneAppPage {
  readonly addTimezoneButton: Locator;
  readonly labelInput: Locator;
  readonly timezoneSelect: Locator;
  readonly saveButton: Locator;

  constructor(readonly page: Page) {
    this.addTimezoneButton = page.getByRole("button", { name: "Add timezone" });
    this.labelInput = page.getByLabel("Label");
    this.timezoneSelect = page.getByLabel("Location");
    this.saveButton = page.getByRole("button", { name: "Save" });
  }

  async goto() {
    await this.page.goto("/");
  }

  /** All data rows in the table body. */
  get tableRows(): Locator {
    return this.page.locator("tbody tr");
  }

  /** The row containing the "(You)" local-timezone badge. */
  get localRow(): Locator {
    return this.page.locator("tr", { has: this.page.getByText("(You)") });
  }

  /** The "(You)" badge span. */
  get localBadge(): Locator {
    return this.page.getByText("(You)");
  }

  /**
   * A table row matched by its label cell (first td) text only.
   * Scoping to the first td prevents false matches when a label string
   * also appears in the timezone or time columns.
   */
  getRowByLabel(label: string): Locator {
    return this.page.locator("tr").filter({
      has: this.page.locator("td:first-child", { hasText: label }),
    });
  }

  /** The Timezone cell (2nd column) for a given row label. */
  getTimezoneCell(label: string): Locator {
    return this.getRowByLabel(label).locator("td").nth(1);
  }

  /** The Local Time cell (3rd column) for a given row label. */
  getTimeCell(label: string): Locator {
    return this.getRowByLabel(label).locator("td").nth(2);
  }

  /** The Delete button for a given row label. */
  getDeleteButton(label: string): Locator {
    return this.getRowByLabel(label).getByRole("button", { name: /Delete/ });
  }

  /** Clicks "Add timezone" to open the form. No-op if the form is already visible. */
  async openAddTimezoneForm() {
    if (!(await this.labelInput.isVisible())) {
      await this.addTimezoneButton.click();
    }
  }

  /**
   * Fills and submits the Add Timezone form.
   * Opens the form first if it is not already visible.
   * `ianaTimezone` must be a valid IANA key present in the dropdown (e.g. "America/New_York").
   */
  async addTimezone(label: string, ianaTimezone: string) {
    await this.openAddTimezoneForm();
    await this.labelInput.fill(label);
    await this.timezoneSelect.selectOption(ianaTimezone);
    await this.saveButton.click();
  }

  /** Clicks the Delete button for the given row label. */
  async deleteRow(label: string) {
    await this.getDeleteButton(label).click();
  }

  /**
   * Returns the label text of all rows in DOM order (strips the "(You)" badge).
   * Use this to assert sort order by row position.
   */
  async getRowLabels(): Promise<string[]> {
    return this.tableRows.evaluateAll((rows) =>
      rows.map((row) => {
        const cell = row.querySelector("td:first-child");
        return cell?.textContent?.replace("(You)", "").trim() ?? "";
      }),
    );
  }
}
