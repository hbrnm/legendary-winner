import { afterEach, describe, expect, it } from "vitest";
import { createCalorieDatabase } from "@/lib/db/calorie-database";
import { CamaraDB } from "@/lib/db/database";
import { createProtocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import { createPrivateVault } from "./private-vault";
import { PRIVATE_VAULT_META_KEY, unlockPrivateVaultWithRecoverySecret } from "./private-vault-service";

const DB_NAME = "test-camara-private-vault-service";
const CALORIE_NAME = "test-private-calorie-service";
const PROTOCOL_NAME = "test-private-protocol-service";
const HOUSEHOLD_ID = "00000000-0000-4000-8000-0000000000d1";
const USER_ID = "00000000-0000-4000-8000-0000000000a1";

afterEach(async () => {
  const db = new CamaraDB(DB_NAME, true);
  db.close();
  await db.delete();
  const calorie = createCalorieDatabase(CALORIE_NAME);
  calorie.close();
  await calorie.delete();
  const protocol = createProtocolZeroDatabase(PROTOCOL_NAME);
  protocol.close();
  await protocol.delete();
});

describe("legacy encrypted vault migration", () => {
  it("decriptează o singură dată datele vechi și elimină seiful fără PIN", async () => {
    const db = new CamaraDB(DB_NAME, true);
    const calorie = createCalorieDatabase(CALORIE_NAME);
    const protocol = createProtocolZeroDatabase(PROTOCOL_NAME);
    await db.open();

    const legacyVault = await createPrivateVault("4826");
    await db.meta.put({ key: PRIVATE_VAULT_META_KEY, value: legacyVault.record });
    db.setPrivateEncryptionKey(legacyVault.dataKey);
    calorie.setPrivateEncryptionKey(legacyVault.dataKey);
    protocol.setPrivateEncryptionKey(legacyVault.dataKey);

    await db.household_settings.put({
      id: "legacy-settings",
      household_id: HOUSEHOLD_ID,
      pantry_on_purchase: "intreaba",
      private_note: "notă păstrată",
      created_at: "2026-12-10",
      updated_at: "2026-12-10",
      deleted_at: null,
    } as never);
    await calorie.entries.put({
      id: "legacy-calorie",
      user_id: USER_ID,
      date: "2026-12-10",
      recipe: null,
      servings: 1,
      manual_kcal: 600,
    });
    await protocol.preferences.put({ user_id: USER_ID, enabled: true, updated_at: "2026-12-10" });

    db.setPrivateEncryptionKey(null);
    calorie.setPrivateEncryptionKey(null);
    protocol.setPrivateEncryptionKey(null);
    db.close();
    calorie.close();
    protocol.close();

    // Simulăm o reîncărcare: cheia nu mai este în memorie, iar rândurile sunt criptate.
    const reopened = new CamaraDB(DB_NAME, true);
    const reopenedCalorie = createCalorieDatabase(CALORIE_NAME);
    const reopenedProtocol = createProtocolZeroDatabase(PROTOCOL_NAME);
    await reopened.open();

    await unlockPrivateVaultWithRecoverySecret(reopened, legacyVault.recoverySecret, {
      calorie: reopenedCalorie,
      protocol: reopenedProtocol,
    });

    expect(await reopened.meta.get(PRIVATE_VAULT_META_KEY)).toBeUndefined();
    expect(await reopened.household_settings.get("legacy-settings")).toMatchObject({ private_note: "notă păstrată" });
    expect(await reopenedCalorie.entries.get("legacy-calorie")).toMatchObject({ manual_kcal: 600 });
    expect(await reopenedProtocol.preferences.get(USER_ID)).toMatchObject({ enabled: true });

    const raw = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME);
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
    expect(raw.private_note).toBe("notă păstrată");
    expect(raw._encrypted_v1).toBeUndefined();

    reopened.close();
    reopenedCalorie.close();
    reopenedProtocol.close();
  });
});
