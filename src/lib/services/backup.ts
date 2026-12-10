import Dexie from "dexie";
import { z } from "zod";
import { calorieDatabase } from "@/lib/db/calorie-database";
import { protocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import { SYNCED_TABLES, type TableName } from "@/lib/db/database";
import { insertRow, updateRow } from "@/lib/db/write";
import { stableId } from "@/lib/db/ids";
import { UserError, w, type AppCtx } from "./context";
import { nowIso } from "@/lib/clock";
import { EXPENSE_CATEGORY_IDS } from "@/lib/domain/expense-categories";
import { expenseInput } from "./expenses";
import { incomeSourcesSchema } from "./money";

const budgetScopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("familie") }),
  z.object({ kind: z.literal("cheltuiala"), category_id: z.enum(EXPENSE_CATEGORY_IDS) }),
  z.object({ kind: z.literal("total") }),
  z.object({ kind: z.literal("alimente") }),
  z.object({ kind: z.literal("nealimentare") }),
  z.object({ kind: z.literal("sursa"), source: z.string() }),
  z.object({ kind: z.literal("categorie"), category_id: z.string().min(1) }),
  z.object({ kind: z.literal("magazin"), retailer_id: z.string().min(1) }),
]);

const TABLE_SCHEMAS: Partial<Record<TableName, z.ZodTypeAny>> = {
  manual_expenses: expenseInput,
  budgets: z.object({
    name: z.string().min(1),
    period: z.enum(["lunar", "saptamanal"]),
    scope: budgetScopeSchema,
    amount: z.number().positive(),
    income_sources: incomeSourcesSchema.optional(),
  }),
  shopping_lists: z.object({
    name: z.string().min(1),
  }),
  shopping_list_items: z.object({
    list_id: z.string().min(1),
    name: z.string().min(1),
  }),
  shopping_transactions: z.object({
    started_at: z.string().min(1),
    declared_total: expenseInput.shape.amount.or(z.literal(0)).nullable().optional(),
    retailer_id: z.string().min(1).nullable().optional(),
  }),
  shopping_transaction_items: z.object({
    transaction_id: z.string().min(1),
    name: z.string().min(1),
  }),
  pantry_items: z.object({
    name: z.string().min(1),
    quantity: z.number().min(0),
  }),
  household_settings: z.object({
    pantry_on_purchase: z.enum(["intreaba", "mereu", "niciodata"]).optional(),
  }),
  favorite_recipes: z.object({
    recipe_id: z.string().min(1),
  }),
};

function validateRow(table: TableName, row: Row): void {
  const schema = TABLE_SCHEMAS[table];
  if (!schema) return;
  const result = schema.safeParse(row);
  if (!result.success) {
    throw new UserError(`Datele din tabela ${table} nu sunt valide. Te rugăm să folosești o copie de siguranță neschimbată.`);
  }
}

/**
 * Copie de siguranță a datelor gospodăriei (fără catalogul comun), ca fișier
 * JSON pe care utilizatorul îl păstrează. Include și rândurile șterse logic,
 * ca istoricul să fie complet. Fotografiile gospodăriei intră doar ca rânduri
 * (calea din Storage), fără fișiere, și nu se readuc la import.
 */
export async function exportHouseholdData(ctx: AppCtx): Promise<string> {
  const tables: Record<string, unknown[]> = {};
  for (const t of SYNCED_TABLES) {
    const rows = await ctx.db.table(t).where("household_id").equals(ctx.householdId).toArray();
    if (rows.length) tables[t] = rows;
  }

  // Jurnalele private sunt în baze IndexedDB separate de gospodărie.
  // Le includem doar pe cele ale utilizatorului activ, fără datele altor conturi de pe dispozitiv.
  const calorie = calorieDatabase();
  const protocol = protocolZeroDatabase();
  const [calorieEntries, caloriePreferences, calorieLabels, p0Preferences, dailyLogs, weeklyPlants, fmdCycles, workoutSessions, labPanels] = await Promise.all([
    calorie.entries.filter((row) => row.user_id === ctx.userId).toArray(),
    calorie.preferences.get(ctx.userId),
    calorie.labels.filter((row) => row.user_id === ctx.userId).toArray(),
    protocol.preferences.get(ctx.userId),
    protocol.dailyLogs.filter((row) => row.user_id === ctx.userId).toArray(),
    protocol.weeklyPlants.filter((row) => row.user_id === ctx.userId).toArray(),
    protocol.fmdCycles.get(ctx.userId),
    protocol.workoutSessions.filter((row) => row.user_id === ctx.userId).toArray(),
    protocol.labPanels.filter((row) => row.user_id === ctx.userId).toArray(),
  ]);

  const privateData = {
    user_id: ctx.userId,
    calorie: {
      entries: calorieEntries,
      preferences: caloriePreferences ? [caloriePreferences] : [],
      labels: calorieLabels,
    },
    protocol_zero: {
      preferences: p0Preferences ? [p0Preferences] : [],
      daily_logs: dailyLogs,
      weekly_plants: weeklyPlants,
      fmd_cycles: fmdCycles ? [fmdCycles] : [],
      workout_sessions: workoutSessions,
      lab_panels: labPanels,
    },
  };
  return JSON.stringify({ format: "camara-export", version: 1, exported_at: nowIso(), household_id: ctx.householdId, tables, private_data: privateData }, null, 2);
}

export interface ImportResult {
  added: number;
  updated: number;
  unchanged: number;
}

type Row = Record<string, unknown> & { id: string; updated_at?: string };

const NOT_A_BACKUP = "Fișierul nu este o copie Cămara. Alege fișierul descărcat cu „Descarcă datele”.";

type PrivateBackupData = {
  user_id: string;
  calorie: Record<string, unknown[]>;
  protocol_zero: Record<string, unknown[]>;
};

function parseBackup(json: string): { householdId: string; tables: Partial<Record<TableName, Row[]>>; privateData?: PrivateBackupData } {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new UserError(NOT_A_BACKUP);
  }
  const d = data as { format?: unknown; version?: unknown; household_id?: unknown; tables?: unknown };
  if (!d || d.format !== "camara-export" || typeof d.household_id !== "string" || typeof d.tables !== "object" || d.tables === null) throw new UserError(NOT_A_BACKUP);
  if (d.version !== 1) throw new UserError("Copia e făcută cu o versiune mai nouă a aplicației. Actualizează aplicația și încearcă din nou.");
  const tables: Partial<Record<TableName, Row[]>> = {};
  for (const t of SYNCED_TABLES) {
    const rows = (d.tables as Record<string, unknown>)[t];
    if (!Array.isArray(rows)) continue;
    const validRows: Row[] = [];
    for (const r of rows) {
      if (!r || typeof r !== "object" || typeof (r as Row).id !== "string" || (r as Row).household_id !== d.household_id) {
        continue;
      }
      validateRow(t, r as Row);
      validRows.push(r as Row);
    }
    tables[t] = validRows;
  }
  let privateData: PrivateBackupData | undefined;
  const rawPrivate = (d as typeof d & { private_data?: unknown }).private_data;
  if (rawPrivate !== undefined) {
    if (!rawPrivate || typeof rawPrivate !== "object" || Array.isArray(rawPrivate)) throw new UserError(NOT_A_BACKUP);
    const p = rawPrivate as Record<string, unknown>;
    if (typeof p.user_id !== "string" || !p.calorie || typeof p.calorie !== "object" || !p.protocol_zero || typeof p.protocol_zero !== "object") {
      throw new UserError("Datele private din copie nu sunt valide.");
    }
    const readTables = (value: unknown) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new UserError("Structura jurnalelor private din copie nu este validă.");
      const result: Record<string, unknown[]> = {};
      for (const [name, rows] of Object.entries(value as Record<string, unknown>)) {
        if (!Array.isArray(rows)) throw new UserError("O tabelă din jurnalele private este invalidă.");
        result[name] = rows;
      }
      return result;
    };
    privateData = { user_id: p.user_id, calorie: readTables(p.calorie), protocol_zero: readTables(p.protocol_zero) };
  }
  return { householdId: d.household_id, tables, privateData };
}

/**
 * Readuce datele dintr-o copie de siguranță în gospodăria activă, fără să
 * șteargă nimic: rândurile lipsă se adaugă, iar cele existente se
 * actualizează doar dacă versiunea din copie e mai nouă.
 *
 * O copie din altă gospodărie primește id-uri noi, derivate din cele vechi,
 * cu legăturile dintre rânduri păstrate; același fișier importat de două ori
 * nu face dubluri.
 */
export async function importHouseholdData(ctx: AppCtx, json: string): Promise<ImportResult> {
  const backup = parseBackup(json);
  const same = backup.householdId === ctx.householdId;
  const ids = new Map<string, string>([[backup.householdId, ctx.householdId]]);

  const result: ImportResult = { added: 0, updated: 0, unchanged: 0 };
  const touchedTables = SYNCED_TABLES.filter((t) => t !== "recipe_photos" && (backup.tables[t]?.length ?? 0) > 0);
  if (touchedTables.length === 0) {
    // O copie poate conține doar jurnale private, fără înregistrări de gospodărie.
  }

  type PreparedOp =
    | { kind: "insert"; table: TableName; row: Row }
    | { kind: "update"; table: TableName; id: string; patch: Record<string, unknown> }
    | { kind: "unchanged" };

  const ops: PreparedOp[] = [];

  // Ordinea din SYNCED_TABLES aduce părinții înaintea copiilor, deci id-urile
  // noi ale părinților sunt cunoscute când ajungem la copii.
  for (const t of touchedTables) {
    for (const original of backup.tables[t] ?? []) {
      const { created_at: _c, updated_at: backupUpdatedAt, ...fields } = original;
      void _c;
      const row = same ? (fields as Row) : await moveToHousehold(ctx, t, fields as Row, ids);
      const local = (await ctx.db.table(t).get(row.id)) as Row | undefined;
      if (!local) {
        ops.push({ kind: "insert", table: t, row });
      } else {
        const newer = same && local.household_id === ctx.householdId && typeof backupUpdatedAt === "string" && !!local.updated_at && Date.parse(backupUpdatedAt) > Date.parse(local.updated_at);
        const patch = Object.fromEntries(Object.entries(row).filter(([k, v]) => JSON.stringify(local[k]) !== JSON.stringify(v)));
        if (newer && Object.keys(patch).length > 0) {
          ops.push({ kind: "update", table: t, id: row.id, patch });
        } else {
          ops.push({ kind: "unchanged" });
        }
      }
    }
  }

  // Toate scrierile se execută într-o singură tranzacție atomică Dexie (F08).
  if (touchedTables.length > 0) {
    await ctx.db.transaction("rw", [...touchedTables.map((t) => ctx.db.table(t)), ctx.db.outbox], async () => {
      for (const op of ops) {
        if (op.kind === "insert") {
          await insertRow(ctx.db, op.table, op.row as never, w(ctx));
          result.added++;
        } else if (op.kind === "update") {
          await updateRow(ctx.db, op.table, op.id, op.patch as never, w(ctx));
          result.updated++;
        } else {
          result.unchanged++;
        }
      }
    });
  }

  if (backup.privateData) {
    const privateResult = await importPrivateData(backup.privateData, ctx.userId);
    result.added += privateResult.added;
    result.updated += privateResult.updated;
    result.unchanged += privateResult.unchanged;
  }
  return result;
}

type PrivateImportCounts = Pick<ImportResult, "added" | "updated" | "unchanged">;

/** Importă prin merge jurnalele private; niciodată nu șterge date locale existente. */
async function importPrivateData(data: PrivateBackupData, targetUserId: string): Promise<PrivateImportCounts> {
  const counts: PrivateImportCounts = { added: 0, updated: 0, unchanged: 0 };
  const calorie = calorieDatabase();
  const protocol = protocolZeroDatabase();

  async function merge(db: Dexie, tableName: string, rows: unknown[], keyFor: (row: Record<string, unknown>) => unknown) {
    const table = db.table(tableName);
    await db.transaction("rw", table, async () => {
      for (const raw of rows) {
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
        const source = raw as Record<string, unknown>;
        if (source.user_id !== data.user_id) continue;
        const row = { ...source, user_id: targetUserId };
        const key = keyFor(row);
        if (key == null || (Array.isArray(key) && key.some((part) => part == null))) continue;
        const local = await table.get(key as never) as Record<string, unknown> | undefined;
        if (!local) {
          await table.put(row as never);
          counts.added++;
          continue;
        }
        const backupTime = typeof source.updated_at === "string" ? Date.parse(source.updated_at) : NaN;
        const localTime = typeof local.updated_at === "string" ? Date.parse(local.updated_at) : NaN;
        if (Number.isFinite(backupTime) && Number.isFinite(localTime) && backupTime > localTime) {
          await table.put(row as never);
          counts.updated++;
        } else {
          counts.unchanged++;
        }
      }
    });
  }

  const idKey = (row: Record<string, unknown>) => row.id;
  const userKey = () => targetUserId;
  await merge(calorie, "entries", data.calorie.entries ?? [], idKey);
  await merge(calorie, "preferences", data.calorie.preferences ?? [], userKey);
  await merge(calorie, "labels", data.calorie.labels ?? [], (row) => [targetUserId, row.product_id]);
  await merge(protocol, "preferences", data.protocol_zero.preferences ?? [], userKey);
  await merge(protocol, "dailyLogs", data.protocol_zero.daily_logs ?? [], idKey);
  await merge(protocol, "weeklyPlants", data.protocol_zero.weekly_plants ?? [], idKey);
  await merge(protocol, "fmdCycles", data.protocol_zero.fmd_cycles ?? [], userKey);
  await merge(protocol, "workoutSessions", data.protocol_zero.workout_sessions ?? [], idKey);
  await merge(protocol, "labPanels", data.protocol_zero.lab_panels ?? [], idKey);
  return counts;
}

/**
 * Mută un rând din copia altei gospodării în gospodăria activă: legăturile
 * (`*_id`) spre rândurile din copie primesc id-urile noi, iar rândurile cu
 * id determinist își păstrează regula (ca în serviciile care le creează),
 * ca să nu încalce unicitatea de pe server.
 */
async function moveToHousehold(ctx: AppCtx, t: TableName, r: Row, ids: Map<string, string>): Promise<Row> {
  const row = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k.endsWith("_id") && typeof v === "string" && ids.has(v) ? ids.get(v)! : v])) as Row;
  const s = (k: string) => (typeof row[k] === "string" ? (row[k] as string) : null);
  let id: string;
  if (t === "household_settings") id = ctx.householdId;
  else if (t === "favorite_recipes") id = await stableId("favorit", ctx.householdId, s("recipe_id") ?? r.id);
  else if (t === "shopping_transactions" && s("list_id")) id = await stableId("tura", s("list_id")!, String(row.list_cycle));
  else if (t === "shopping_transaction_items" && s("list_item_id")) id = await stableId("tura-produs", s("transaction_id")!, s("list_item_id")!);
  else if (t === "product_prices" && s("transaction_item_id")) id = await stableId("pret", s("transaction_item_id")!);
  else if (t === "receipt_aliases" && s("receipt_text")) id = await stableId("bon-alias", ctx.householdId, s("retailer_id") ?? "", s("receipt_text")!);
  else id = await stableId("import", ctx.householdId, r.id);
  ids.set(r.id, id);
  return { ...row, id };
}


const BACKUP_KDF_ITERATIONS = 310_000;
const BACKUP_PASSWORD_MIN_LENGTH = 10;
const BACKUP_CIPHER = "AES-GCM";
const BACKUP_KDF = "PBKDF2-SHA-256";

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function asArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function deriveBackupKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", asArrayBuffer(new TextEncoder().encode(password)), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: asArrayBuffer(salt), iterations: BACKUP_KDF_ITERATIONS },
    material,
    { name: BACKUP_CIPHER, length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Creează un fișier de backup criptat AES-256-GCM, protejat cu o parolă aleasă de utilizator. */
export async function exportEncryptedHouseholdBackup(ctx: AppCtx, password: string): Promise<string> {
  if (password.length < BACKUP_PASSWORD_MIN_LENGTH) {
    throw new UserError("Parola copiei trebuie să aibă cel puțin 10 caractere.");
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(password, salt);
  const plaintext = await exportHouseholdData(ctx);
  const ciphertext = await crypto.subtle.encrypt({ name: BACKUP_CIPHER, iv: asArrayBuffer(iv) }, key, asArrayBuffer(new TextEncoder().encode(plaintext)));
  return JSON.stringify({
    format: "camara-encrypted-backup",
    version: 1,
    kdf: BACKUP_KDF,
    iterations: BACKUP_KDF_ITERATIONS,
    cipher: BACKUP_CIPHER,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  }, null, 2);
}

/** Decriptează și validează formatul înainte de a permite importul datelor. */
export async function decryptHouseholdBackup(file: string, password: string): Promise<string> {
  let envelope: Record<string, unknown>;
  try {
    envelope = JSON.parse(file) as Record<string, unknown>;
  } catch {
    throw new UserError("Fișierul nu este o copie Cămara criptată.");
  }
  // Compatibilitate: copiile JSON simple create de versiunile anterioare rămân importabile.
  if (envelope?.format === "camara-export" && envelope.version === 1) return file;

  if (
    !envelope ||
    envelope.format !== "camara-encrypted-backup" ||
    envelope.version !== 1 ||
    envelope.kdf !== BACKUP_KDF ||
    envelope.iterations !== BACKUP_KDF_ITERATIONS ||
    envelope.cipher !== BACKUP_CIPHER ||
    typeof envelope.salt !== "string" ||
    typeof envelope.iv !== "string" ||
    typeof envelope.ciphertext !== "string"
  ) {
    throw new UserError("Fișierul nu este o copie Cămara criptată sau are un format incompatibil.");
  }
  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16) throw new Error("invalid envelope");
    const key = await deriveBackupKey(password, salt);
    const plaintext = await crypto.subtle.decrypt({ name: BACKUP_CIPHER, iv: asArrayBuffer(iv) }, key, asArrayBuffer(ciphertext));
    const json = new TextDecoder().decode(plaintext);
    // Verificăm structura înainte ca apelantul să scrie în baza locală.
    const parsed = JSON.parse(json) as { format?: unknown; version?: unknown; household_id?: unknown; tables?: unknown };
    if (parsed?.format !== "camara-export" || parsed.version !== 1 || typeof parsed.household_id !== "string" || !parsed.tables || typeof parsed.tables !== "object") {
      throw new Error("invalid plaintext");
    }
    return json;
  } catch {
    throw new UserError("Parola este greșită sau copia de siguranță este deteriorată. Datele nu au fost modificate.");
  }
}
