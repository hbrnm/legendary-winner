import { expect, test, type Locator } from "@playwright/test";
import { startExample } from "./helpers";

/** Butoanele-pastilă din grup încap pe ecran, au 44 px înălțime și se așază pe mai multe rânduri, fără scroll ascuns. */
async function expectCompactGroup(group: Locator, name: string, { wraps = true }: { wraps?: boolean } = {}) {
  await expect(group).toBeVisible();
  const metrics = await group.evaluate((el) => {
    const rects = [...el.querySelectorAll(":scope > button")].map((b) => b.getBoundingClientRect());
    return {
      overflow: el.scrollWidth - el.clientWidth,
      rows: new Set(rects.map((r) => Math.round(r.top))).size,
      heights: rects.map((r) => Math.round(r.height)),
      outside: rects.filter((r) => r.left < -0.5 || r.right > window.innerWidth + 0.5).length,
    };
  });
  expect(metrics.overflow, name).toBeLessThanOrEqual(0);
  expect(metrics.outside, name).toBe(0);
  expect(metrics.heights.every((h) => h >= 44), name).toBe(true);
  if (wraps) expect(metrics.rows, name).toBeGreaterThan(1);
}

test("la 360 px, filtrele rapide se așază pe mai multe rânduri și rămân vizibile complet", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await startExample(page, "/retete/");
  await expectCompactGroup(page.getByRole("group", { name: "Scurtături pentru colecție" }), "Rețete");
  await page.getByRole("button", { name: "Filtre" }).click();
  await expect(page.locator("#recipe-filters")).toBeVisible();

  await page.goto("/camara/");
  await expectCompactGroup(page.getByRole("group", { name: "Filtre pentru stoc" }), "Cămară");

  await page.goto("/cumparaturi/");
  await page.getByText("Cumpărături săptămânale").click();
  await expectCompactGroup(page.getByRole("group", { name: "Locul cumpărăturilor — filtre" }), "Cumpărături", { wraps: false });

  // Protocol 0 is unavailable in Local/Private mode.
  await page.goto("/gospodarie/");
  await expect(page.locator("#module-settings")).toHaveCount(0);
  await expect(page.getByRole("switch", { name: /Protocol 0/ })).toHaveCount(0);
  await page.goto("/sanatate/");
  await expect.poll(() => new URL(page.url()).pathname).toBe("/");
});
