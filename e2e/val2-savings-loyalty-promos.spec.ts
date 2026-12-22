import { expect, test } from "@playwright/test";
import { createList, quickAdd, start } from "./helpers";

test("obiective de economisire, carduri de fidelitate și promoții funcționează cap-coadă", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await start(page, "/buget/");

  // 1. Obiectiv de economisire în /buget/ — separat strict de cheltuieli
  await page.getByRole("button", { name: "Obiectiv nou" }).click();
  await page.getByLabel("Nume obiectiv").fill("Vacanță");
  await page.getByLabel("Sumă țintă (RON)").fill("3000");
  await page.getByRole("button", { name: "Salvează" }).click();

  await expect(page.getByText("Vacanță")).toBeVisible();
  await page.getByRole("button", { name: "+ Depune" }).first().click();
  await page.getByLabel("Sumă (RON)").fill("500");
  await page.getByRole("button", { name: "Confirmă" }).click();

  await expect(page.getByText(/500,00\s*RON din 3\.000,00\s*RON/)).toBeVisible();
  await expect(page.getByText(/0,00\s*RON/).first()).toBeVisible();

  // 2. Card de fidelitate și promoție 2+1 în /cumparaturi/lista/
  await createList(page, "Test Val 2");
  await quickAdd(page, "lapte");
  await page.getByRole("button", { name: "Opțiunile listei" }).click();
  await page.getByRole("button", { name: "Carduri de fidelitate" }).click();
  await page.getByRole("button", { name: "Adaugă card" }).click();
  await page.getByLabel("Magazin", { exact: true }).fill("Kaufland");
  await page.getByLabel("Nume card").fill("Kaufland Card");
  await page.getByLabel("Cod / număr card (opțional)").fill("294000123456");
  await page.getByRole("button", { name: "Salvează" }).click();
  await expect(page.getByText("294000123456")).toBeVisible();
  await page.getByRole("button", { name: "Închide" }).click();

  await page.getByRole("button", { name: /lapte/i }).first().click();
  await page.getByText("Mai multe detalii").click();
  await page.getByLabel("Promoție (opțional)").selectOption("multi_buy");
  await page.getByRole("button", { name: "Salvează" }).click();
  await expect(page.getByText("2+1")).toBeVisible();

  // Fără overflow orizontal la 360 px
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});
