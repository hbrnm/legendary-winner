import { expect, test } from "@playwright/test";
import { start } from "./helpers";

const EXPECTED_SECTIONS = [
  "1. Primii pași",
  "2. Cumpărături",
  "3. Bonul",
  "4. Rețete și planul meselor",
  "5. Buget și prețuri",
  "6. Cămara",
  "7. Întrebări frecvente",
];

test("ghidul se deschide din Gospodărie, are cele 7 secțiuni și linkuri valide", async ({ page }) => {
  await start(page);
  await page.goto("/gospodarie");

  const guideLink = page.getByRole("link", { name: "Cum folosești Cămara" });
  await expect(guideLink).toBeVisible();
  await guideLink.click();

  await expect(page).toHaveURL(/\/ghid\/?$/);
  await expect(page.getByRole("heading", { name: "Cum folosești Cămara", level: 1 })).toBeVisible();

  for (const title of EXPECTED_SECTIONS) {
    await expect(page.getByRole("heading", { name: title, level: 2 })).toBeVisible();
  }

  const actionLinks = page.locator("a", { hasText: "Du-mă acolo:" });
  const count = await actionLinks.count();
  expect(count).toBeGreaterThanOrEqual(7);

  const hrefs = new Set<string>();
  for (let i = 0; i < count; i++) {
    const href = await actionLinks.nth(i).getAttribute("href");
    expect(href).toBeTruthy();
    if (href) hrefs.add(href);
  }

  for (const href of hrefs) {
    const response = await page.request.get(href);
    expect(response.status(), `Ruta ${href} trebuie să existe`).toBe(200);
  }
});
