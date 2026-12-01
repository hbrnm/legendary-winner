import { expect, test } from "@playwright/test";
import { createList, quickAdd, start } from "./helpers";

test("profilurile de familie și avertizările de alergeni funcționează cap-coadă", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await start(page, "/gospodarie/");

  await page.getByRole("button", { name: "Adaugă profil" }).click();
  await page.getByRole("textbox", { name: "Nume", exact: true }).fill("Sofia");
  await page.getByLabel("Vârstă (ani, opțional)").fill("5");
  await page.getByRole("button", { name: "Lapte", exact: true }).click();
  await page.getByRole("button", { name: "Salvează" }).click();

  await expect(page.getByText("Sofia")).toBeVisible();
  await expect(page.getByText("Copil · 5 ani")).toBeVisible();

  await createList(page, "Test alergeni");
  await quickAdd(page, "lapte");
  await expect(page.getByText(/Lapte · Sofia/)).toBeVisible();

  await quickAdd(page, "prăjitură de casă xyz");
  await expect(page.getByText("Neverificat alergeni")).toBeVisible();

  // Fără overflow orizontal la 360 px
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});
