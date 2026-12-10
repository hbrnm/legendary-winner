import { calorieDatabase } from "@/lib/db/calorie-database";
import { CamaraDB, getMeta, setMeta } from "@/lib/db/database";
import { protocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import { createPrivateVault, unlockPrivateVaultWithPrf, unlockPrivateVaultWithRecovery, type PrivateVaultRecord } from "./private-vault";
import { getLocalPrfOutput, registerLocalPrfCredential } from "./private-webauthn";
import { privateDataShouldEncrypt } from "./private-data-middleware";

export const PRIVATE_VAULT_META_KEY = "private-vault-v1";
const MIGRATION_META_KEY = "private-encryption-migration-v1";

export interface PrivateVaultDatabases {
  calorie?: ReturnType<typeof calorieDatabase>;
  protocol?: ReturnType<typeof protocolZeroDatabase>;
}

export interface PrivateVaultSetup {
  record: PrivateVaultRecord;
  recoverySecret: string;
  biometricAvailable: boolean;
  dataKey: CryptoKey;
}

/** Pregătește seiful și îl persistă, dar NU activează încă criptarea. */
export async function preparePrivateVault(db: CamaraDB, pin: string): Promise<PrivateVaultSetup> {
  const existing = await getMeta<PrivateVaultRecord>(db, PRIVATE_VAULT_META_KEY);
  if (existing) throw new Error("Seiful privat există deja. Folosește procedura de deblocare.");

  let biometric: Awaited<ReturnType<typeof registerLocalPrfCredential>> | null = null;
  try {
    biometric = await registerLocalPrfCredential();
  } catch {
    // PRF nu este disponibil sau utilizatorul a refuzat autentificarea.
    // Secretul de recuperare rămâne mecanismul universal de deblocare.
  }

  const created = await createPrivateVault(pin, biometric?.output, biometric?.credential);
  biometric?.output.fill(0);
  return {
    record: created.record,
    recoverySecret: created.recoverySecret,
    biometricAvailable: Boolean(biometric),
    dataKey: created.dataKey,
  };
}

export async function readPrivateVaultRecord(db: CamaraDB): Promise<PrivateVaultRecord | undefined> {
  return getMeta<PrivateVaultRecord>(db, PRIVATE_VAULT_META_KEY);
}

/** Atașează cheia doar în memorie și criptează idempotent rândurile vechi. */
export async function activatePrivateVault(db: CamaraDB, dataKey: CryptoKey, newRecord?: PrivateVaultRecord, databases: PrivateVaultDatabases = {}): Promise<void> {
  if (newRecord) await setMeta(db, PRIVATE_VAULT_META_KEY, newRecord);
  else if (!(await readPrivateVaultRecord(db))) throw new Error("Seiful privat nu este configurat.");
  db.setPrivateEncryptionKey(dataKey);
  const calorie = databases.calorie ?? calorieDatabase();
  const protocol = databases.protocol ?? protocolZeroDatabase();
  calorie.setPrivateEncryptionKey(dataKey);
  protocol.setPrivateEncryptionKey(dataKey);

  try {
    const migrated = await getMeta<string>(db, MIGRATION_META_KEY);
    if (migrated === "done") return;

    await migrateDatabaseRows(db);
    await migrateDatabaseRows(calorie);
    await migrateDatabaseRows(protocol);
    await setMeta(db, MIGRATION_META_KEY, "done");
  } catch (error) {
    // Nu marcăm migrarea completă; următoarea deblocare o reia în siguranță.
    throw error;
  }
}

export async function unlockPrivateVaultWithRecoverySecret(db: CamaraDB, secret: string, databases: PrivateVaultDatabases = {}): Promise<void> {
  const record = await readPrivateVaultRecord(db);
  if (!record) throw new Error("Seiful privat nu este configurat.");
  const key = await unlockPrivateVaultWithRecovery(record, secret);
  await activatePrivateVault(db, key, undefined, databases);
}

export async function unlockPrivateVaultWithBiometric(db: CamaraDB): Promise<void> {
  const record = await readPrivateVaultRecord(db);
  if (!record) throw new Error("Seiful privat nu este configurat.");
  if (!record.prf || !record.prfCredential) throw new Error("Deblocarea biometrică nu este configurată pe acest dispozitiv.");
  const output = await getLocalPrfOutput(record.prfCredential);
  try {
    const key = await unlockPrivateVaultWithPrf(record, output);
    await activatePrivateVault(db, key);
  } finally {
    output.fill(0);
  }
}

/** Blochează accesul viitor la rândurile criptate; CryptoKey nu este persistată. */
export function lockPrivateVault(db: CamaraDB, databases: PrivateVaultDatabases = {}): void {
  db.setPrivateEncryptionKey(null);
  (databases.calorie ?? calorieDatabase()).setPrivateEncryptionKey(null);
  (databases.protocol ?? protocolZeroDatabase()).setPrivateEncryptionKey(null);
}

async function migrateDatabaseRows(db: CamaraDB | ReturnType<typeof calorieDatabase> | ReturnType<typeof protocolZeroDatabase>): Promise<void> {
  for (const table of db.tables) {
    const rows = await table.toArray();
    const privateRows = rows.filter((row) => privateDataShouldEncrypt(table.name, row as Record<string, unknown>));
    if (privateRows.length > 0) await table.bulkPut(privateRows);
  }
}
