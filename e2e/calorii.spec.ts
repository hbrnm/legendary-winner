import { expect, test } from "@playwright/test";
import { start } from "./helpers";

test("jurnalul și Protocol 0 sunt ascunse în modul Privat", async ({ page }) => {
  await start(page, "/gospodarie/");
  await expect(page.locator("#module-settings")).toHaveCount(0);
  await expect(page.getByRole("switch", { name: /Jurnal calorii|Protocol 0/ })).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Sănătate și jurnal calorii/ })).toHaveCount(0);
  await page.goto("/sanatate/");
  await expect.poll(() => new URL(page.url()).pathname).toBe("/");
});

async function importRecipeWithCustomProduct(page: import("@playwright/test").Page, lines: string[], productName: string) {
  await page.getByRole("radio", { name: "Text" }).click();
  await page.getByLabel("Textul rețetei").fill(lines.join("\n"));
  await page.getByRole("button", { name: "Citește rețeta" }).click();
  await page.getByLabel("Porții", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Cină", exact: true }).click();
  await page.getByRole("button", { name: "Nu e în catalog? Creează produsul" }).click();
  await page.getByLabel("Numele produsului nou").fill(productName);
  await page.getByLabel("Categoria produsului nou").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Adaugă produsul" }).click();
  await expect(page.getByRole("status")).toHaveCount(0);
  await page.getByRole("button", { name: "Salvează rețeta" }).click();
}


test("rețeta păstrează calculul nutrițional, fără a expune jurnalul în Privat", async ({ page }) => {
  await start(page, "/retete/import/");
  await importRecipeWithCustomProduct(page, [
    "Gustare parțială", "Ingrediente", "100 g ouă de găină", "100 g cremă de yuzu", "Mod de preparare", "1. Amestecă.",
  ], "Cremă de yuzu");
  const nutrition = page.getByRole("region", { name: "Valori nutriționale" });
  await expect(nutrition).toContainText("Calcul parțial · 1 ingredient necalculat");
  await expect(nutrition.getByRole("button", { name: "Adaugă în jurnal" })).toHaveCount(0);
  await page.goto("/sanatate/");
  await expect.poll(() => new URL(page.url()).pathname).toBe("/");
});

test("eticheta produsului propriu se aplică ingredientului exact, la 100 ml", async ({ page }) => {
  await start(page, "/retete/import/");
  await importRecipeWithCustomProduct(page, [
    "Băutură pentru test",
    "Ingrediente",
    "200 ml pastă de chipotle",
    "Mod de preparare",
    "1. Amestecă bine.",
  ], "Pastă de chipotle");
  const nutrition = page.getByRole("region", { name: "Valori nutriționale" });
  await expect(nutrition).toContainText("Calorii necunoscute");
  await nutrition.getByText("Contribuția estimată pe ingredient").click();
  await nutrition.getByRole("button", { name: "Valori de pe etichetă" }).click();
  const label = page.getByRole("dialog", { name: "Valori de pe etichetă" });
  await label.getByLabel("Baza de calcul").selectOption("ml");
  await label.getByLabel("Energie (kcal)").fill("50,5");
  await label.getByLabel("Proteine (g)").fill("3");
  await label.getByLabel("Carbohidrați (g)").fill("5");
  await label.getByLabel("Grăsimi (g)").fill("2");
  await label.getByRole("button", { name: "Salvează valorile" }).click();
  await expect(nutrition).toContainText("101 kcal");
  await expect(nutrition).toContainText("Eticheta produsului");
  await page.reload();
  await expect(nutrition).toContainText("101 kcal");
});

