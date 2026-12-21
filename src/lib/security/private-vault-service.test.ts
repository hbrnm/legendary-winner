import { afterEach, describe, expect, it } from "vitest";
import { CamaraDB } from "@/lib/db/database";
import { createPrivateVault } from "./private-vault";
import { PRIVATE_VAULT_META_KEY, unlockPrivateVaultWithRecoverySecret } from "./private-vault-service";

const DB_NAME = "test-camara-private-vault-service";
const HOUSEHOLD_ID = "00000000-0000-4000-8000-0000000000d1";

afterEach(async () => {
  const db = new CamaraDB(DB_NAME, true);
  db.close();
  await db.delete();
});

describe("legacy encrypted vault migration", () => {
  it("decriptează o singură dată datele vechi și elimină seiful fără PIN", async () => {
    const db = new CamaraDB(DB_NAME, true);
    await db.open();

    const legacyVault = await createPrivateVault("4826");
    await db.meta.put({ key: PRIVATE_VAULT_META_KEY, value: legacyVault.record });
    db.setPrivateEncryptionKey(legacyVault.dataKey);

    await db.household_settings.put({
      id: "legacy-settings",
      household_id: HOUSEHOLD_ID,
      pantry_on_purchase: "intreaba",
      private_note: "notă păstrată",
      created_at: "2026-12-10",
      updated_at: "2026-12-10",
      deleted_at: null,
    } as never);

    db.setPrivateEncryptionKey(null);
    db.close();

    // Simulăm o reîncărcare: cheia nu mai este în memorie, iar rândurile sunt criptate.
    const reopened = new CamaraDB(DB_NAME, true);
    await reopened.open();

    await unlockPrivateVaultWithRecoverySecret(reopened, legacyVault.recoverySecret);

    expect(await reopened.meta.get(PRIVATE_VAULT_META_KEY)).toBeUndefined();
    expect(await reopened.household_settings.get("legacy-settings")).toMatchObject({ private_note: "notă păstrată" });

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
  });
});
