import type {
  DBCore,
  DBCoreCursor,
  DBCoreMutateRequest,
  DBCoreTable,
  Middleware,
} from "dexie";
import { decryptPrivatePayload, encryptPrivatePayload } from "./private-vault";

const ENCRYPTED_FIELD = "_encrypted_v1";
const AAD_FIELD = "_enc_aad";
const META_VAULT_KEY = "private-vault-v1";

export interface PrivateEncryptionOptions {
  databaseName: string;
  getKey: () => CryptoKey | null;
  shouldEncrypt: (table: string, row: Record<string, unknown>) => boolean;
}

type EncryptedPayload = { iv: string; ciphertext: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function keyString(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  return JSON.stringify(value);
}

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function encodeValue(value: unknown): Promise<unknown> {
  if (value === undefined) return { __camara_type: "undefined" };
  if (value === null || typeof value !== "object") {
    if (typeof value === "bigint") return { __camara_type: "bigint", value: value.toString() };
    return value;
  }
  if (value instanceof Date) return { __camara_type: "date", value: value.toISOString() };
  if (value instanceof ArrayBuffer) return { __camara_type: "arraybuffer", value: bytesToBase64(new Uint8Array(value)) };
  if (ArrayBuffer.isView(value)) {
    return {
      __camara_type: "typedarray",
      name: value.constructor.name,
      value: bytesToBase64(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)),
    };
  }
  if (typeof Blob !== "undefined" && value instanceof Blob) {
    return { __camara_type: "blob", type: value.type, value: bytesToBase64(new Uint8Array(await value.arrayBuffer())) };
  }
  if (Array.isArray(value)) return Promise.all(value.map(encodeValue));
  const result: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) result[key] = await encodeValue(nested);
  return result;
}

function decodeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decodeValue);
  if (!isRecord(value)) return value;
  if (value.__camara_type === "undefined") return undefined;
  if (value.__camara_type === "bigint") return BigInt(String(value.value));
  if (value.__camara_type === "date") return new Date(String(value.value));
  if (value.__camara_type === "arraybuffer") return base64ToBytes(String(value.value)).buffer;
  if (value.__camara_type === "blob") return new Blob([base64ToBytes(String(value.value))], { type: String(value.type ?? "") });
  if (value.__camara_type === "typedarray") {
    const bytes = base64ToBytes(String(value.value));
    switch (value.name) {
      case "Uint8Array": return bytes;
      case "Uint8ClampedArray": return new Uint8ClampedArray(bytes);
      case "Int8Array": return new Int8Array(bytes.buffer);
      case "Uint16Array": return new Uint16Array(bytes.buffer);
      case "Int16Array": return new Int16Array(bytes.buffer);
      case "Uint32Array": return new Uint32Array(bytes.buffer);
      case "Int32Array": return new Int32Array(bytes.buffer);
      case "Float32Array": return new Float32Array(bytes.buffer);
      case "Float64Array": return new Float64Array(bytes.buffer);
      case "DataView": return new DataView(bytes.buffer);
      default: throw new Error("Tip de date binare necunoscut în baza privată.");
    }
  }
  return Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, decodeValue(nested)]));
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function indexedFields(table: DBCoreTable): Set<string> {
  const fields = new Set<string>();
  const indexes = [table.schema.primaryKey, ...table.schema.indexes];
  for (const index of indexes) {
    if (typeof index.keyPath === "string") fields.add(index.keyPath);
    else if (Array.isArray(index.keyPath)) for (const field of index.keyPath) fields.add(field);
  }
  return fields;
}

function extractPrimaryKey(table: DBCoreTable, row: Record<string, unknown>): unknown {
  const keyPath = table.schema.primaryKey.keyPath;
  if (typeof keyPath === "string") return row[keyPath];
  if (Array.isArray(keyPath)) return keyPath.map((key) => row[key]);
  return undefined;
}

function aadFor(databaseName: string, tableName: string, row: Record<string, unknown>): string {
  return `${databaseName}:${tableName}:${String(row[AAD_FIELD])}`;
}

export function createPrivateDataMiddleware(options: PrivateEncryptionOptions): Middleware<DBCore> {
  return {
    stack: "dbcore",
    name: `camara-private-encryption-${options.databaseName}`,
    create: (down) => {
      const wrappedTables = new Map<string, DBCoreTable>();
      return {
        ...down,
        table(tableName) {
          if (wrappedTables.has(tableName)) return wrappedTables.get(tableName)!;
          const table = down.table(tableName);
          const indexed = indexedFields(table);

          async function encryptRow(row: unknown): Promise<unknown> {
            if (!isRecord(row) || !options.shouldEncrypt(tableName, row)) return row;
            const key = options.getKey();
            if (!key) throw new Error("Baza privată este blocată. Deblochează aplicația înainte de accesarea datelor.");
            if (isRecord(row[ENCRYPTED_FIELD])) return row;
            const aadId = typeof row[AAD_FIELD] === "string" ? row[AAD_FIELD] as string : randomId();
            const publicFields: Record<string, unknown> = { [AAD_FIELD]: aadId };
            const privateFields: Record<string, unknown> = {};
            for (const [field, value] of Object.entries(row)) {
              if (field === ENCRYPTED_FIELD || field === AAD_FIELD) continue;
              if (indexed.has(field)) publicFields[field] = value;
              else privateFields[field] = value;
            }
            const encoded = await encodeValue(privateFields);
            const bytes = new TextEncoder().encode(JSON.stringify(encoded));
            const encrypted = await encryptPrivatePayload(key, bytes, aadFor(options.databaseName, tableName, { [AAD_FIELD]: aadId }));
            return { ...publicFields, [ENCRYPTED_FIELD]: encrypted };
          }

          async function decryptRow(row: unknown): Promise<unknown> {
            if (!isRecord(row) || !isRecord(row[ENCRYPTED_FIELD])) return row;
            const key = options.getKey();
            if (!key) throw new Error("Baza privată este blocată. Deblochează aplicația înainte de accesarea datelor.");
            const encrypted = row[ENCRYPTED_FIELD] as EncryptedPayload;
            const bytes = await decryptPrivatePayload(key, encrypted, aadFor(options.databaseName, tableName, row));
            const privateFields = decodeValue(JSON.parse(new TextDecoder().decode(bytes)));
            if (!isRecord(privateFields)) throw new Error("Înregistrarea criptată este invalidă.");
            const { [ENCRYPTED_FIELD]: _encrypted, ...publicFields } = row;
            void _encrypted;
            return { ...publicFields, ...privateFields };
          }

          const wrapped: DBCoreTable = {
            ...table,
            async mutate(req: DBCoreMutateRequest) {
              if (req.type !== "add" && req.type !== "put") return table.mutate(req);
              let values = [...req.values];
              if (req.type === "put" && req.updates && req.updates.keys.length > 0) {
                const existing = await table.getMany({ trans: req.trans, keys: req.updates.keys });
                values = await Promise.all(existing.map(async (row, index) => {
                  const current = await decryptRow(row);
                  if (!isRecord(current)) return current;
                  return { ...current, ...(req.updates?.changeSpecs[index] ?? {}) };
                }));
              }
              const encryptedValues = await Promise.all(values.map(encryptRow));
              const next = { ...req, values: encryptedValues } as DBCoreMutateRequest;
              if (req.type === "put" && req.updates) {
                (next as { updates?: unknown }).updates = undefined;
                (next as { upsert?: boolean }).upsert = req.upsert ?? false;
              }
              return table.mutate(next);
            },
            async get(req) {
              return decryptRow(await table.get(req));
            },
            async getMany(req) {
              return Promise.all((await table.getMany(req)).map(decryptRow));
            },
            async query(req) {
              const result = await table.query(req);
              if (req.values === false) return result;
              return { ...result, result: await Promise.all(result.result.map(decryptRow)) };
            },
            async openCursor(req) {
              const cursor = await table.openCursor(req);
              if (!cursor || req.values === false) return cursor;
              return await wrapCursor(cursor, decryptRow);
            },
          };
          wrappedTables.set(tableName, wrapped);
          return wrapped;
        },
      };
    },
  };
}

async function wrapCursor(cursor: DBCoreCursor, decrypt: (value: unknown) => Promise<unknown>): Promise<DBCoreCursor> {
  let currentValue: unknown;
  let ready = false;
  const prepare = async (target: DBCoreCursor) => {
    currentValue = await decrypt(target.value);
    ready = true;
  };
  await prepare(cursor);
  const wrapper: DBCoreCursor = {
    get trans() { return cursor.trans; },
    get key() { return cursor.key; },
    get primaryKey() { return cursor.primaryKey; },
    get value() { return ready ? currentValue : cursor.value; },
    get done() { return cursor.done; },
    continue(key?: unknown) { cursor.continue(key); },
    continuePrimaryKey(key: unknown, primaryKey: unknown) { cursor.continuePrimaryKey(key, primaryKey); },
    advance(count: number) { cursor.advance(count); },
    async start(onNext: () => void) {
      return cursor.start(async () => {
        await prepare(cursor);
        onNext();
      });
    },
    stop(value?: unknown) { cursor.stop(value as never); },
    fail(error: Error) { cursor.fail(error); },
    async next() {
      const next = await cursor.next();
      return await wrapCursor(next, decrypt);
    },
  };
  return wrapper;
}

/** Câmpurile indexate rămân vizibile pentru ca Dexie să poată executa query-uri. */
export function privateDataShouldEncrypt(table: string, row: Record<string, unknown>): boolean {
  if (table === "meta") return row.key !== META_VAULT_KEY;
  if (table === "outbox") return isRecord(row.payload) || isRecord(row.checkout);
  if (table === "sync_errors") return true;
  if (table === "photo_uploads" || table === "photo_removals") return true;
  if (table === "entries" || table === "preferences" || table === "labels" || table === "dailyLogs" || table === "weeklyPlants" || table === "fmdCycles" || table === "workoutSessions" || table === "labPanels") {
    return row.user_id === "00000000-0000-4000-8000-0000000000a1";
  }
  return row.household_id === "00000000-0000-4000-8000-0000000000d1";
}
