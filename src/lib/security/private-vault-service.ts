import { calorieDatabase } from "@/lib/db/calorie-database";
import { CamaraDB, getMeta } from "@/lib/db/database";
import { protocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import { unlockPrivateVaultWithPrf, unlockPrivateVaultWithRecovery, type PrivateVaultRecord } from "./private-vault";
import { getLocalPrfOutput } from "./private-webauthn";
import { privateDataShouldEncrypt } from "./private-data-middleware";

export const PRIVATE_VAULT_META_KEY = "private-vault-v1";
const MIGRATION_META_KEY = "private-encryption-migration-v1";

export interface PrivateVaultDatabases {
  calorie?: ReturnType<typeof calorieDatabase>;
  protocol?: ReturnType<typeof protocolZeroDatabase>;
}

export async function readPrivateVaultRecord(db: CamaraDB): Promise<PrivateVaultRecord | undefined> {
  return getMeta<PrivateVaultRecord>(db, PRIVATE_VAULT_META_KEY);
}

/**
 * Compatibilitate pentru instalările care au activat deja seiful criptat.
 * Deblochează o singură dată cu cheia de recuperare, apoi rescrie rândurile
 * în clar și elimină metadatele seifului. PIN-ul nu mai este solicitat.
 */
export async function unlockPrivateVaultWithRecoverySecret(
  db: CamaraDB,
  secret: string,
  databases: PrivateVaultDatabases = {},
): Promise<void> {
  const record = await readPrivateVaultRecord(db);
  if (!record) throw new Error("Seiful privat nu a fost găsit.");
  const key = await unlockPrivateVaultWithRecovery(record, secret);
  await migrateEncryptedDataToPlaintext(db, key, databases);
}

export async function unlockPrivateVaultWithBiometric(
  db: CamaraDB,
  databases: PrivateVaultDatabases = {},
): Promise<void> {
  const record = await readPrivateVaultRecord(db);
  if (!record) throw new Error("Seiful privat nu a fost găsit.");
  if (!record.prf || !record.prfCredential) {
    throw new Error("Acest dispozitiv nu are configurată deblocarea biometrică. Folosește cheia de recuperare.");
  }
  const output = await getLocalPrfOutput(record.prfCredential);
  try {
    const key = await unlockPrivateVaultWithPrf(record, output);
    await migrateEncryptedDataToPlaintext(db, key, databases);
  } finally {
    output.fill(0);
  }
}

async function migrateEncryptedDataToPlaintext(
  db: CamaraDB,
  key: CryptoKey,
  databases: PrivateVaultDatabases,
): Promise<void> {
  const targets = [
    db,
    databases.calorie ?? calorieDatabase(),
    databases.protocol ?? protocolZeroDatabase(),
  ];

  // Cheia este necesară doar temporar pentru a citi rândurile criptate.
  for (const target of targets) {
    target.setPrivateEncryptionEnabled(true);
    target.setPrivateEncryptionKey(key);
  }

  let migrated = false;
  try {
    for (const target of targets) {
      for (const table of target.tables) {
        const rows = await table.toArray();
        const privateRows = rows.filter((row) =>
          privateDataShouldEncrypt(table.name, row as Record<string, unknown>),
        );
        if (privateRows.length === 0) continue;

        // Dezactivăm doar criptarea la scriere. Citirea continuă să decripteze
        // rândurile rămase, astfel încât migrarea poate fi reluată după o eroare.
        target.setPrivateEncryptionEnabled(false);
        await table.bulkPut(privateRows);
      }
    }

    await db.meta.delete(PRIVATE_VAULT_META_KEY);
    await db.meta.delete(MIGRATION_META_KEY);
    migrated = true;
  } catch (error) {
    // Dacă migrarea este întreruptă, păstrăm cheia și metadatele vault-ului.
    // La următoarea pornire utilizatorul poate relua migrarea fără pierdere.
    throw error;
  } finally {
    for (const target of targets) {
      if (migrated) target.setPrivateEncryptionEnabled(false);
      target.setPrivateEncryptionKey(null);
    }
  }
}
