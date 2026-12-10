import { expect, type Page } from "@playwright/test";

/** Data fixă pentru teste (duminică), ca rezultatele să nu depindă de ziua rulării. */
export const FIXED_NOW = new Date("2026-03-08T09:00:00+02:00");

const E2E_RECOVERY_KEY = "camara-e2e-recovery-secret";

/** Re-deblochează automat seiful de test după navigările complete folosite de scenariile E2E. */
export async function installPrivateVaultAutoUnlock(page: Page) {
  await page.addInitScript((storageKey) => {
    let unlocking = false;
    let retryTimer: number | undefined;
    const setValue = (element: HTMLInputElement | HTMLTextAreaElement, value: string) => {
      const prototype = element instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
      setter?.call(element, value);
      element.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    };

    const attemptUnlock = () => {
      const heading = Array.from(document.querySelectorAll("h1")).find((item) =>
        item.textContent?.includes("Deblochează seiful privat"),
      );
      const secret = window.sessionStorage.getItem(storageKey);
      if (!heading || !secret || unlocking) return;

      const pin = document.querySelector<HTMLInputElement>('input[autocomplete="current-password"]');
      const recovery = document.querySelector<HTMLTextAreaElement>('textarea[placeholder="Lipește cheia de recuperare"]');
      const button = Array.from(document.querySelectorAll("button")).find((item) =>
        item.textContent?.includes("Deblochează cu cheia de recuperare"),
      );
      if (!pin || !recovery || !button) return;

      if (button.disabled) {
        // Repetăm inputurile până când React este hidratat și preia valorile controlate.
        // Prima mutație poate apărea înainte ca handler-ele React să fie atașate.
        setValue(pin, "4826");
        setValue(recovery, secret);
        return;
      }

      unlocking = true;
      if (retryTimer !== undefined) window.clearInterval(retryTimer);
      observer.disconnect();
      button.click();
    };

    const observer = new MutationObserver(attemptUnlock);
    const observe = () => {
      if (document.documentElement) {
        observer.observe(document.documentElement, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["disabled"],
        });
      }
      attemptUnlock();
      if (!unlocking) retryTimer = window.setInterval(attemptUnlock, 100);
    };
    if (document.documentElement) observe();
    else document.addEventListener("DOMContentLoaded", observe, { once: true });
  }, E2E_RECOVERY_KEY);
}

/** Configurează seiful în contextul browserului izolat al fiecărui test E2E. */
export async function setupPrivateVault(page: Page) {
  const setupHeading = page.getByRole("heading", { name: "Configurează seiful privat" });
  await expect(setupHeading).toBeVisible();
  await page.getByLabel("PIN de acces (4 cifre)").fill("4826");
  await page.getByLabel("Confirmă PIN-ul").fill("4826");
  await page.getByRole("button", { name: "Creează seiful" }).click();
  await expect(page.getByText("Cheia de recuperare — salveaz-o acum")).toBeVisible();
  const recoverySecret = (await page.locator("section").getByText(/^[A-Za-z0-9_-]{30,}$/).innerText()).trim();
  await page.evaluate(({ key, secret }) => window.sessionStorage.setItem(key, secret), {
    key: E2E_RECOVERY_KEY,
    secret: recoverySecret,
  });
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Am salvat-o — activează criptarea" }).click();
  await expect(page.getByText("Mod privat")).toBeVisible();
}

/** Pornește aplicația cu gospodăria model explicită pentru testele care verifică datele demonstrative. */
export async function startExample(page: Page, path = "/") {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.addInitScript(() => window.localStorage.setItem("camara-demo-exemple", "1"));
  await installPrivateVaultAutoUnlock(page);
  await page.goto(path);
  await setupPrivateVault(page);
  await expect(page.getByText("Mod privat")).toBeVisible();
}

/** Pornește aplicația în modul privat gol (fără gospodăria model), ca testele să plece de la zero. */
export async function start(page: Page, path = "/") {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.addInitScript(() => window.localStorage.setItem("camara-demo-gol", "1"));
  await installPrivateVaultAutoUnlock(page);
  await page.goto(path);
  await setupPrivateVault(page);
  await expect(page.getByText("Mod privat")).toBeVisible();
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
