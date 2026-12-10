import { afterEach, describe, expect, it } from "vitest";
import { calorieDatabase } from "@/lib/db/calorie-database";
import { CamaraDB } from "@/lib/db/database";
import { protocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import {
  activatePrivateVault,
  lockPrivateVault,
  preparePrivateVault,
  unlockPrivateVaultWithRecoverySecret,
} from "./private-vault-service";

const HOUSEHOLD_ID = "00000000-0000-4000-8000-0000000000d1";
const USER_ID = "00000000-0000-4000-8000-0000000000a1";

afterEach(async () => {
  const db = new CamaraDB("camara-private");
  db.close();
  await db.delete();
  const calorie = calorieDatabase();
  calorie.close();
  await calorie.delete();
  const protocol = protocolZeroDatabase();
  protocol.close();
  await protocol.delete();
});

describe("private vault lifecycle", () => {
  it("afișează cheia de recuperare înainte să persiste seiful și migrează datele la confirmare", async () => {
    const db = new CamaraDB("camara-private");
    await db.open();
    await db.household_settings.put({
      id: "legacy-settings",
      household_id: HOUSEHOLD_ID,
      pantry_on_purchase: "intreaba",
      private_note: "rând vechi în clar",
      created_at: "2026-12-10",
      updated_at: "2026-12-10",
      deleted_at: null,
    } as never);
    await calorieDatabase().entries.put({
      id: "legacy-calorie",
      user_id: USER_ID,
      date: "2026-12-10",
      recipe: null,
      servings: 1,
      manual_kcal: 600,
    });

    const setup = await preparePrivateVault(db);
    expect(setup.recoverySecret).toHaveLength(43);
    expect(await db.meta.get("private-vault-v1")).toBeUndefined();

    await activatePrivateVault(db, setup.dataKey, setup.record);
    expect(await db.household_settings.get("legacy-settings")).toMatchObject({ private_note: "rând vechi în clar" });
    expect(await calorieDatabase().entries.get("legacy-calorie")).toMatchObject({ manual_kcal: 600 });

    const raw = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const request = indexedDB.open("camara-private");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const get = request.result.transaction("household_settings", "readonly").objectStore("household_settings").get("legacy-settings");
        get.onsuccess = () => {
          request.result.close();
          resolve(get.result);
        };
        get.onerror = () => reject(get.error);
      };
    });
    expect(raw.private_note).toBeUndefined();
    expect(raw._encrypted_v1).toBeDefined();

    lockPrivateVault(db);
    await expect(db.household_settings.get("legacy-settings")).rejects.toThrow(/blocată/);
    await unlockPrivateVaultWithRecoverySecret(db, setup.recoverySecret);
    expect(await db.household_settings.get("legacy-settings")).toMatchObject({ private_note: "rând vechi în clar" });
    db.close();
  });

  it("refuză să suprascrie un seif existent la inițializare", async () => {
    const db = new CamaraDB("camara-private");
    await db.open();
    const setup = await preparePrivateVault(db);
    await activatePrivateVault(db, setup.dataKey, setup.record);
    await expect(preparePrivateVault(db)).rejects.toThrow(/există deja/);
    db.close();
  });
});
