import { expect, test } from "@playwright/test";
import { start } from "./helpers";

test("generatorul de meniu 7 zile cu AI Governance funcționează și respectă 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await start(page, "/plan/");

  await page.getByRole("button", { name: "Propune meniu 7 zile" }).click();
  await expect(page.getByText("Date folosite:")).toBeVisible();
  await expect(page.getByText(/Încredere/)).toBeVisible();

  await page.getByRole("button", { name: /Aplică \d+ mese în plan/ }).click();
  await expect(page.getByText(/Am adăugat \d+ mese în planul săptămânii/)).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});
