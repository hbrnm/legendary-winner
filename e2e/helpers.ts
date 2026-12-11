import { expect, type Page } from "@playwright/test";

/** Data fixă pentru teste (duminică), ca rezultatele să nu depindă de ziua rulării. */
export const FIXED_NOW = new Date("2026-03-08T09:00:00+02:00");

/** Așteaptă pornirea aplicației; testele marchează explicit onboarding-ul ca încheiat. */
export async function setupPrivateVault(page: Page) {
  await expect(page.locator('main[data-app-ready="true"]')).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Cum vrei să folosești aplicația?" })).toHaveCount(0);
}

/** Configurează un profil local deja înrolat și pornește gospodăria model pentru testele demonstrative. */
export async function startExample(page: Page, path = "/") {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.addInitScript(() => {
    window.localStorage.setItem("camara-demo-exemple", "1");
    window.localStorage.setItem("camara-demo-activ", "1");
    window.localStorage.setItem("camara-onboarding-complete-v1", "1");
  });
  await page.goto(path);
  await setupPrivateVault(page);
  await prepareLocalRecipeFixtures(page);
}

/** Pornește aplicația în modul privat gol, deja înrolată, ca testele să plece de la zero. */
export async function start(page: Page, path = "/") {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.addInitScript(() => {
    window.localStorage.setItem("camara-demo-gol", "1");
    window.localStorage.setItem("camara-demo-activ", "1");
    window.localStorage.setItem("camara-onboarding-complete-v1", "1");
  });
  // Inițializăm baza locală și pregătim rețetele înainte de a deschide ruta
  // cerută: unele pagini (ex. importul prin Share) consumă imediat query-ul.
  await page.goto("/");
  await setupPrivateVault(page);
  await prepareLocalRecipeFixtures(page);
  if (path !== "/") {
    await page.goto(path);
    await setupPrivateVault(page);
  }
}


/**
 * Rețetele din fixture-ul E2E sunt rețete salvate în gospodăria locală.
 * Catalogul global rămâne ascuns în Local; testele nu trebuie să-l folosească
 * drept substitut pentru colecția personală.
 */
async function prepareLocalRecipeFixtures(page: Page) {
  const count = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("camara-private");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<number>((resolve, reject) => {
        const tx = db.transaction("recipes", "readwrite");
        const store = tx.objectStore("recipes");
        const request = store.getAll();
        let updated = 0;
        request.onsuccess = () => {
          for (const recipe of request.result as Array<Record<string, unknown>>) {
            if (recipe.household_id === null || recipe.household_id === undefined) {
              store.put({ ...recipe, household_id: "00000000-0000-4000-8000-0000000000d1" });
              updated++;
            }
          }
        };
        request.onerror = () => reject(request.error);
        tx.oncomplete = () => resolve(updated);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  });
  if (count > 0) {
    await page.reload();
    await expect(page.locator('main[data-app-ready="true"]')).toBeVisible();
  }
}

export async function quickAdd(page: Page, text: string, product?: string) {
  const box = page.getByRole("combobox", { name: "Caută sau adaugă un produs" });
  await box.fill(text);
  await expect(page.getByRole("listbox")).toBeVisible();
  if (product) await page.getByRole("option", { name: product, exact: true }).click();
  else await box.press("Enter");
  await expect(box).toHaveValue("");
}

export async function createList(page: Page, name: string) {
  await page.goto("/cumparaturi/?toate=1");
  await page.getByRole("button", { name: "Acțiuni cumpărături" }).click();
  await page.getByRole("dialog", { name: "Cumpărături" }).getByRole("button", { name: "Listă nouă" }).click();
  await page.waitForURL(/\/cumparaturi\/lista\//);
  await page.getByRole("button", { name: "Opțiunile listei" }).click();
  await page.getByRole("button", { name: "Schimbă numele", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Schimbă numele listei" });
  await sheet.getByRole("textbox", { name: "Numele listei" }).fill(name);
  await sheet.getByRole("button", { name: "Salvează", exact: true }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

/** Deschide „În coș”, unde coboară produsele bifate (strâns la început). */
export async function openBasket(page: Page) {
  const basket = page.getByRole("button", { name: /^În coș \(\d+\)$/ });
  if ((await basket.getAttribute("aria-expanded")) !== "true") await basket.click();
}
