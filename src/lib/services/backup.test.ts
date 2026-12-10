import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CamaraDB } from "@/lib/db/database";
import { setClock } from "@/lib/clock";
import { seedCatalog } from "./bootstrap";
import type { AppCtx } from "./context";
import { exportHouseholdData, importHouseholdData } from "./backup";
import { addItem, createList, finalizeShopping, setActualPrice, setChecked, updateList } from "./shopping";
import { setPantryOnPurchase, toggleFavorite } from "./kitchen";
import { stableId } from "@/lib/db/ids";
import { SYNCED_TABLES } from "@/lib/db/database";
import { calorieDatabase } from "@/lib/db/calorie-database";
import { protocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import { listItems, owned } from "./queries";

async function newCtx(householdId: string, userId = "u1"): Promise<AppCtx> {
  const db = new CamaraDB(`backup-${Math.random()}`);
  await seedCatalog(db);
  return { db, householdId, userId, sync: true };
}

let ctx: AppCtx;

beforeEach(async () => {
  setClock("2026-03-08T09:00:00.000Z");
  ctx = await newCtx("h1");
});
afterEach(() => setClock(null));

async function listWithItem(c: AppCtx) {
  const listId = await createList(c, { name: "Săptămâna 10" });
  await addItem(c, listId, { product_id: "piept-pui", quantity: 500, unit: "g" });
  return listId;
}

describe("importul copiei de siguranță", () => {
  it("readuce datele pe un dispozitiv gol, în aceeași gospodărie, și le pune la trimis", async () => {
    const listId = await listWithItem(ctx);
    const json = await exportHouseholdData(ctx);

    const fresh = await newCtx("h1");
    const r = await importHouseholdData(fresh, json);

    expect(r.added).toBeGreaterThanOrEqual(2);
    expect(await fresh.db.shopping_lists.get(listId)).toMatchObject({ name: "Săptămâna 10", household_id: "h1" });
    expect(await listItems(fresh.db, listId)).toHaveLength(1);
    expect(await fresh.db.outbox.where("[table+row_id]").equals(["shopping_lists", listId]).count()).toBe(1);
  });

  it("nu face dubluri și nu suprascrie modificările mai noi de pe dispozitiv", async () => {
    const listId = await listWithItem(ctx);
    const json = await exportHouseholdData(ctx);

    setClock("2026-03-09T09:00:00.000Z");
    await updateList(ctx, listId, { name: "Redenumită după copie" });

    const r = await importHouseholdData(ctx, json);
    expect(r).toMatchObject({ added: 0, updated: 0 });
    expect((await ctx.db.shopping_lists.get(listId))?.name).toBe("Redenumită după copie");
  });

  it("actualizează un rând când versiunea din copie e mai nouă", async () => {
    const listId = await listWithItem(ctx);
    const fresh = await newCtx("h1");
    await importHouseholdData(fresh, await exportHouseholdData(ctx));

    setClock("2026-03-09T09:00:00.000Z");
    await updateList(ctx, listId, { name: "Nume nou" });
    const r = await importHouseholdData(fresh, await exportHouseholdData(ctx));

    expect(r.updated).toBe(1);
    expect((await fresh.db.shopping_lists.get(listId))?.name).toBe("Nume nou");
  });

  it("o copie din altă gospodărie primește id-uri noi, cu legăturile păstrate, și nu se dublează la al doilea import", async () => {
    const listId = await listWithItem(ctx);
    const json = await exportHouseholdData(ctx);

    const other = await newCtx("h2");
    await importHouseholdData(other, json);
    const again = await importHouseholdData(other, json);
    expect(again.added).toBe(0);

    const lists = await owned(other.db, "shopping_lists", "h2");
    expect(lists).toHaveLength(1);
    expect(lists[0].id).not.toBe(listId);
    const items = await listItems(other.db, lists[0].id);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ household_id: "h2", product_id: "piept-pui" }); // produsul din catalogul comun rămâne același
  });

  it("o copie din altă gospodărie cu setări, favorite și cumpărături finalizate respectă regulile de id și unicitatea", async () => {
    await setPantryOnPurchase(ctx, "mereu");
    const recipeId = (await ctx.db.recipes.toCollection().first())!.id;
    await toggleFavorite(ctx, recipeId);
    const listId = await listWithItem(ctx);
    const [item] = await listItems(ctx.db, listId);
    await setChecked(ctx, item.id, true);
    await setActualPrice(ctx, item.id, 25);
    await finalizeShopping(ctx, listId, { addToPantry: false });
    const json = await exportHouseholdData(ctx);

    const other = await newCtx("h2");
    await toggleFavorite(other, recipeId); // h2 are deja rețeta la favorite
    await importHouseholdData(other, json);

    // Toate rândurile importate sunt ale gospodăriei active.
    for (const t of SYNCED_TABLES) {
      for (const r of await other.db.table(t).toArray()) expect(r.household_id === null || r.household_id === "h2").toBe(true);
    }
    expect(await other.db.household_settings.get("h2")).toMatchObject({ household_id: "h2" });
    expect(await owned(other.db, "favorite_recipes", "h2")).toHaveLength(1);

    const [tx] = await owned(other.db, "shopping_transactions", "h2");
    const [txItem] = await owned(other.db, "shopping_transaction_items", "h2");
    const [newList] = await owned(other.db, "shopping_lists", "h2");
    expect(tx.id).toBe(await stableId("tura", newList.id, String(tx.list_cycle)));
    expect(txItem.transaction_id).toBe(tx.id);
    const prices = await owned(other.db, "product_prices", "h2");
    expect(prices.map((p) => p.id)).toContain(await stableId("pret", txItem.id));
  });

  it("refuză un fișier care nu e o copie Cămara", async () => {
    await expect(importHouseholdData(ctx, "nu e json")).rejects.toThrow("nu este o copie Cămara");
    await expect(importHouseholdData(ctx, JSON.stringify({ format: "altceva" }))).rejects.toThrow("nu este o copie Cămara");
    await expect(importHouseholdData(ctx, JSON.stringify({ format: "camara-export", version: 2, household_id: "h1", tables: {} }))).rejects.toThrow("versiune mai nouă");
  });

  it("refuză o copie de siguranță care conține rânduri invalide sau corupte (F08)", async () => {
    const validJson = await exportHouseholdData(ctx);
    const parsed = JSON.parse(validJson);
    parsed.tables.budgets = [
      {
        id: "b-invalid",
        household_id: ctx.householdId,
        name: "Buget Corupt",
        period: "lunar",
        scope: null, // invalid: lipsește structura { kind: ... }
        amount: 500,
        active: true,
      },
    ];

    const corruptedJson = JSON.stringify(parsed);
    const fresh = await newCtx("h1");

    await expect(importHouseholdData(fresh, corruptedJson)).rejects.toThrow(/nu sunt valide|invalid/i);

    const budgets = await fresh.db.budgets.toArray();
    expect(budgets).toHaveLength(0);
  });
});


describe("copii de siguranță criptate", () => {
  it("criptează și decriptează backup-ul cu parola corectă", async () => {
    const { exportEncryptedHouseholdBackup, decryptHouseholdBackup } = await import("./backup");
    const encrypted = await exportEncryptedHouseholdBackup(ctx, "parola-lunga-de-test");
    expect(encrypted).not.toContain("camara-export");
    expect(encrypted).not.toContain("Săptămâna 10");
    const decrypted = await decryptHouseholdBackup(encrypted, "parola-lunga-de-test");
    expect(JSON.parse(decrypted)).toMatchObject({ format: "camara-export", version: 1, household_id: ctx.householdId });
  });

  it("refuză parola greșită fără a expune datele", async () => {
    const { exportEncryptedHouseholdBackup, decryptHouseholdBackup } = await import("./backup");
    const encrypted = await exportEncryptedHouseholdBackup(ctx, "parola-corecta-123");
    await expect(decryptHouseholdBackup(encrypted, "parola-gresita-123")).rejects.toThrow(/Parola este greșită/);
  });

  it("refuză parolele prea scurte", async () => {
    const { exportEncryptedHouseholdBackup } = await import("./backup");
    await expect(exportEncryptedHouseholdBackup(ctx, "scurt")).rejects.toThrow(/cel puțin 10 caractere/);
  });

  it("păstrează compatibilitatea cu backup-urile JSON create anterior", async () => {
    const { decryptHouseholdBackup } = await import("./backup");
    const legacy = await exportHouseholdData(ctx);
    expect(await decryptHouseholdBackup(legacy, "")).toBe(legacy);
  });

  it("include și restaurează toate jurnalele private, mapând datele pe utilizatorul dispozitivului nou", async () => {
    const sourceUser = `backup-source-${Math.random()}`;
    const targetUser = `backup-target-${Math.random()}`;
    const source = await newCtx("h-source", sourceUser);
    const target = await newCtx("h-target", targetUser);
    const calorie = calorieDatabase();
    const protocol = protocolZeroDatabase();
    const suffix = sourceUser;

    await calorie.entries.put({ id: `cal-${suffix}`, user_id: sourceUser, date: "2026-12-10", recipe: null, servings: 1, manual_kcal: 650 });
    await calorie.preferences.put({ user_id: sourceUser, goal: { kcal: 2200 } });
    await calorie.labels.put({ user_id: sourceUser, product_id: `prod-${suffix}`, basis: "g", preparation: "raw", values: { kcal: 100, protein_g: 10, carbs_g: 5, fat_g: 2 } });

    await protocol.preferences.put({ user_id: sourceUser, enabled: true, updated_at: "2026-12-10T08:00:00.000Z" });
    await protocol.dailyLogs.put({ id: `daily-${suffix}`, user_id: sourceUser, date: "2026-12-10", morningLight: true, screensOff: false, postMealWalk: true, nsdr: false, sleepHours: 7.5, updated_at: "2026-12-10T08:00:00.000Z" });
    await protocol.weeklyPlants.put({ id: `plants-${suffix}`, user_id: sourceUser, iso_week: "2026-W50", plant_ids: ["broccoli", "walnuts"], updated_at: "2026-12-10T08:00:00.000Z" });
    await protocol.fmdCycles.put({ user_id: sourceUser, started_on: "2026-12-01", completed_days: [1, 2], updated_at: "2026-12-10T08:00:00.000Z" });
    await protocol.workoutSessions.put({ id: `workout-${suffix}`, user_id: sourceUser, date: "2026-12-10", iso_week: "2026-W50", type: "upper", durationMinutes: 45, zone2Minutes: 0, exercises: [], tonnageKg: 0, updated_at: "2026-12-10T08:00:00.000Z" });
    await protocol.labPanels.put({ id: `labs-${suffix}`, user_id: sourceUser, date: "2026-12-10", values: { ferritin: 35 }, updated_at: "2026-12-10T08:00:00.000Z" });

    const { exportEncryptedHouseholdBackup, decryptHouseholdBackup } = await import("./backup");
    const encrypted = await exportEncryptedHouseholdBackup(source, "parola-lunga-de-test");
    const plaintext = await decryptHouseholdBackup(encrypted, "parola-lunga-de-test");

    // În teste, bazele IndexedDB private sunt singleton-uri partajate.
    // Simulăm dispozitivul nou eliminând datele sursă după export și înainte de import.
    await Promise.all([
      calorie.entries.delete(`cal-${suffix}`),
      calorie.preferences.delete(sourceUser),
      calorie.labels.delete([sourceUser, `prod-${suffix}`]),
      protocol.preferences.delete(sourceUser),
      protocol.dailyLogs.delete(`daily-${suffix}`),
      protocol.weeklyPlants.delete(`plants-${suffix}`),
      protocol.fmdCycles.delete(sourceUser),
      protocol.workoutSessions.delete(`workout-${suffix}`),
      protocol.labPanels.delete(`labs-${suffix}`),
    ]);

    const imported = await importHouseholdData(target, plaintext);

    expect(imported.added + imported.updated + imported.unchanged).toBeGreaterThanOrEqual(9);
    expect(await calorie.entries.get(`cal-${suffix}`)).toMatchObject({ user_id: targetUser, manual_kcal: 650 });
    expect(await calorie.preferences.get(targetUser)).toMatchObject({ goal: { kcal: 2200 } });
    expect(await calorie.labels.get([targetUser, `prod-${suffix}`])).toMatchObject({ basis: "g" });
    expect(await protocol.preferences.get(targetUser)).toMatchObject({ enabled: true });
    expect(await protocol.dailyLogs.get(`daily-${suffix}`)).toMatchObject({ user_id: targetUser, sleepHours: 7.5 });
    expect(await protocol.weeklyPlants.get(`plants-${suffix}`)).toMatchObject({ user_id: targetUser, plant_ids: ["broccoli", "walnuts"] });
    expect(await protocol.fmdCycles.get(targetUser)).toMatchObject({ completed_days: [1, 2] });
    expect(await protocol.workoutSessions.get(`workout-${suffix}`)).toMatchObject({ user_id: targetUser, durationMinutes: 45 });
    expect(await protocol.labPanels.get(`labs-${suffix}`)).toMatchObject({ user_id: targetUser, values: { ferritin: 35 } });

    await Promise.all([
      calorie.entries.delete(`cal-${suffix}`),
      calorie.preferences.delete(sourceUser),
      calorie.preferences.delete(targetUser),
      calorie.labels.delete([sourceUser, `prod-${suffix}`]),
      calorie.labels.delete([targetUser, `prod-${suffix}`]),
      protocol.preferences.delete(sourceUser),
      protocol.preferences.delete(targetUser),
      protocol.dailyLogs.delete(`daily-${suffix}`),
      protocol.weeklyPlants.delete(`plants-${suffix}`),
      protocol.fmdCycles.delete(sourceUser),
      protocol.fmdCycles.delete(targetUser),
      protocol.workoutSessions.delete(`workout-${suffix}`),
      protocol.labPanels.delete(`labs-${suffix}`),
      source.db.delete(),
      target.db.delete(),
    ]);
  });
});
