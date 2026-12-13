import type { Page } from "playwright";

/** Picks an HCMC phường/xã in components/WardCombobox: open it, search, choose. */
export async function pickWard(page: Page, ward: string) {
  await page.getByRole("combobox", { name: "Phường/Xã" }).click();
  await page.locator("[cmdk-input]").fill(ward);
  await page.getByRole("option", { name: ward, exact: true }).click();
}
