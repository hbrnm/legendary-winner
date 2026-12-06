import { expect, test } from "@playwright/test";
import { start } from "./helpers";

// Inter este fontul de interfață, iar Plus Jakarta Sans este fontul titlurilor.
// Ambele includ subsetul latin-ext pentru diacriticele românești.
test("fonturile Cămarei se încarcă, cu diacriticele românești", async ({ page }) => {
  await start(page);
  await expect(page.getByRole("heading", { name: "Azi la masă", exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/['"]/g, "")));
  expect(loaded).toEqual(expect.arrayContaining(["Inter", "Plus Jakarta Sans"]));
  const h1 = await page.getByRole("heading", { name: "Azi la masă", exact: true }).evaluate((el) => getComputedStyle(el).fontFamily);
  expect(h1).toMatch(/Plus Jakarta Sans|Inter/);
  const body = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(body).toMatch(/Inter/);
});
