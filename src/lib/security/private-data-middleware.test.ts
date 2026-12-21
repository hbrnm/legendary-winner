import { afterEach, describe, expect, it } from "vitest";
import { CamaraDB } from "@/lib/db/database";
import { createPrivateVault } from "./private-vault";

const HOUSEHOLD_ID = "00000000-0000-4000-8000-0000000000d1";

afterEach(async () => {
  const household = new CamaraDB("test-camara-private-middleware", true);
  household.close();
  await household.delete();
});

describe("Dexie private-data encryption middleware", () => {
  it("criptează câmpurile private, păstrează indexurile și le decriptează la citire", async () => {
    const vault = await createPrivateVault("1234");
    const db = new CamaraDB("test-camara-private-middleware", true);
    db.setPrivateEncryptionKey(vault.dataKey);
    await db.open();
    await db.household_settings.put({
      id: "settings-1",
      household_id: HOUSEHOLD_ID,
      pantry_on_purchase: "intreaba",
      private_note: "notă confidențială",
      created_at: "2026-12-10",
      updated_at: "2026-12-10",
      deleted_at: null,
    } as never);

    const row = await db.household_settings.get("settings-1");
    expect(row).toMatchObject({ private_note: "notă confidențială", household_id: HOUSEHOLD_ID });

    const raw = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const request = indexedDB.open("test-camara-private-middleware");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const transaction = request.result.transaction("household_settings", "readonly");
        const get = transaction.objectStore("household_settings").get("settings-1");
        get.onsuccess = () => {
          request.result.close();
          resolve(get.result);
        };
        get.onerror = () => reject(get.error);
      };
    });
    expect(raw.household_id).toBe(HOUSEHOLD_ID);
    expect(raw.private_note).toBeUndefined();
    expect(raw._encrypted_v1).toBeDefined();

    await expect(db.household_settings.where("household_id").equals(HOUSEHOLD_ID).toArray()).resolves.toHaveLength(1);
    const visited: unknown[] = [];
    await db.household_settings.where("household_id").equals(HOUSEHOLD_ID).each((item) => visited.push((item as unknown as { private_note?: string }).private_note));
    expect(visited).toEqual(["notă confidențială"]);

    db.setPrivateEncryptionKey(null);
    await expect(db.household_settings.get("settings-1")).rejects.toThrow(/blocată/);
    db.setPrivateEncryptionKey(vault.dataKey);
    expect(await db.household_settings.get("settings-1")).toMatchObject({ private_note: "notă confidențială" });
    db.close();
  });

  it("criptează outbox-ul și păstrează datele publice necesare indexării", async () => {
    const vault = await createPrivateVault("1234");
    const db = new CamaraDB("test-camara-private-middleware", true);
    db.setPrivateEncryptionKey(vault.dataKey);
    await db.open();
    await db.outbox.add({
      table: "manual_expenses",
      row_id: "expense-1",
      op: "insert",
      payload: { household_id: HOUSEHOLD_ID, amount: 123.45, description: "cheltuială privată" },
      created_at: "2026-12-10",
      attempts: 0,
    });
    const row = await db.outbox.toCollection().first();
    expect(row?.payload).toMatchObject({ description: "cheltuială privată" });
    const raw = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const request = indexedDB.open("test-camara-private-middleware");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const transaction = request.result.transaction("outbox", "readonly");
        const get = transaction.objectStore("outbox").getAll();
        get.onsuccess = () => {
          request.result.close();
          resolve(get.result[0]);
        };
        get.onerror = () => reject(get.error);
      };
    });
    expect(raw.table).toBe("manual_expenses");
    expect(raw.row_id).toBe("expense-1");
    expect(raw.payload).toBeUndefined();
    expect(raw._encrypted_v1).toBeDefined();
    db.close();
  });
});
