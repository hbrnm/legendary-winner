/**
 * Primitive criptografice pentru seiful local privat.
 *
 * Cheia de date este aleatoare (AES-256-GCM) și este doar împachetată
 * cu un secret de recuperare și, opțional, cu rezultatul WebAuthn PRF.
 * Seiful nu persistă niciodată cheia de date în clar.
 */
const CIPHER = "AES-GCM";
const KDF = "PBKDF2-SHA-256";
const KDF_ITERATIONS = 310_000;
const KEY_BYTES = 32;
const IV_BYTES = 12;
const SALT_BYTES = 16;
const RECOVERY_BYTES = 32;
const PIN_ITERATIONS = 310_000;
const VAULT_AAD = new TextEncoder().encode("camara-private-vault:v1");

export interface WrappedKey {
  salt: string;
  iv: string;
  ciphertext: string;
}

export interface PrivateVaultRecord {
  pinVerifier: { salt: string; hash: string; iterations: number };
  prfCredential?: { credentialId: string; evalSalt: string };
  format: "camara-private-vault";
  version: 1;
  kdf: typeof KDF;
  iterations: typeof KDF_ITERATIONS;
  cipher: typeof CIPHER;
  recovery: WrappedKey;
  /** Prezent doar când dispozitivul a furnizat un rezultat WebAuthn PRF real. */
  prf?: WrappedKey;
  created_at: string;
}

export interface CreatedPrivateVault {
  record: PrivateVaultRecord;
  /** Afișează utilizatorului o singură dată; nu persista această valoare. */
  recoverySecret: string;
  /** Cheia rămâne neexportabilă și trebuie păstrată doar în memorie. */
  dataKey: CryptoKey;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function encode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decode(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Secret de recuperare invalid.");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

async function deriveRecoveryKey(secret: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(new TextEncoder().encode(secret)),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: toArrayBuffer(salt), iterations: KDF_ITERATIONS },
    material,
    { name: CIPHER, length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function derivePrfWrappingKey(prfOutput: Uint8Array, salt: Uint8Array): Promise<CryptoKey> {
  if (prfOutput.byteLength < 32) throw new Error("Rezultatul WebAuthn PRF este invalid.");
  const material = await crypto.subtle.importKey("raw", toArrayBuffer(prfOutput), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: toArrayBuffer(salt), info: VAULT_AAD },
    material,
    { name: CIPHER, length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function wrapRawKey(rawKey: Uint8Array, wrappingKey: CryptoKey, salt: Uint8Array): Promise<WrappedKey> {
  const iv = randomBytes(IV_BYTES);
  const ciphertext = await crypto.subtle.encrypt(
    { name: CIPHER, iv: toArrayBuffer(iv), additionalData: toArrayBuffer(VAULT_AAD) },
    wrappingKey,
    toArrayBuffer(rawKey),
  );
  return { salt: encode(salt), iv: encode(iv), ciphertext: encode(new Uint8Array(ciphertext)) };
}

async function unwrapRawKey(wrapped: WrappedKey, wrappingKey: CryptoKey): Promise<CryptoKey> {
  const iv = decode(wrapped.iv);
  const ciphertext = decode(wrapped.ciphertext);
  if (iv.byteLength !== IV_BYTES || ciphertext.byteLength !== KEY_BYTES + 16) {
    throw new Error("Seiful privat este deteriorat.");
  }
  const raw = new Uint8Array(await crypto.subtle.decrypt(
    { name: CIPHER, iv: toArrayBuffer(iv), additionalData: toArrayBuffer(VAULT_AAD) },
    wrappingKey,
    toArrayBuffer(ciphertext),
  ));
  try {
    return await crypto.subtle.importKey("raw", toArrayBuffer(raw), { name: CIPHER, length: 256 }, false, ["encrypt", "decrypt"]);
  } finally {
    raw.fill(0);
  }
}

async function derivePinVerifier(pin: string, salt: Uint8Array): Promise<Uint8Array> {
  if (!/^\d{4}$/.test(pin)) throw new Error("PIN-ul trebuie să conțină exact 4 cifre.");
  const material = await crypto.subtle.importKey("raw", toArrayBuffer(new TextEncoder().encode(pin)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: toArrayBuffer(salt), iterations: PIN_ITERATIONS },
    material,
    256,
  );
  return new Uint8Array(bits);
}

/** PIN-ul este doar verificare de acces, nu cheie de criptare. */
export async function verifyPrivateVaultPin(record: PrivateVaultRecord, pin: string): Promise<boolean> {
  if (!/^\d{4}$/.test(pin) || !record?.pinVerifier || record.pinVerifier.iterations !== PIN_ITERATIONS) return false;
  const salt = decode(record.pinVerifier.salt);
  const expected = decode(record.pinVerifier.hash);
  if (salt.byteLength !== SALT_BYTES || expected.byteLength !== 32) return false;
  const actual = await derivePinVerifier(pin, salt);
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ actual[i];
  actual.fill(0);
  return diff === 0;
}

/** Creează cheia de date și ambalajul protejat de secretul de recuperare. */
export async function createPrivateVault(pin: string, prfOutput?: Uint8Array, prfCredential?: { credentialId: string; evalSalt: string }): Promise<CreatedPrivateVault> {
  if (!/^\d{4}$/.test(pin)) throw new Error("PIN-ul trebuie să conțină exact 4 cifre.");
  const pinSalt = randomBytes(SALT_BYTES);
  const pinHash = await derivePinVerifier(pin, pinSalt);
  const recoverySecret = encode(randomBytes(RECOVERY_BYTES));
  const rawDataKey = randomBytes(KEY_BYTES);
  const dataKey = await crypto.subtle.importKey("raw", toArrayBuffer(rawDataKey), { name: CIPHER, length: 256 }, false, ["encrypt", "decrypt"]);
  try {
    const recoverySalt = randomBytes(SALT_BYTES);
    const recoveryKey = await deriveRecoveryKey(recoverySecret, recoverySalt);
    const recovery = await wrapRawKey(rawDataKey, recoveryKey, recoverySalt);
    let prf: WrappedKey | undefined;
    if (prfOutput) {
      const prfSalt = randomBytes(SALT_BYTES);
      const prfKey = await derivePrfWrappingKey(prfOutput, prfSalt);
      prf = await wrapRawKey(rawDataKey, prfKey, prfSalt);
    }
    return {
      record: {
        format: "camara-private-vault",
        version: 1,
        kdf: KDF,
        iterations: KDF_ITERATIONS,
        cipher: CIPHER,
        pinVerifier: { salt: encode(pinSalt), hash: encode(pinHash), iterations: PIN_ITERATIONS },
        recovery,
        ...(prf ? { prf, prfCredential } : {}),
        created_at: new Date().toISOString(),
      },
      recoverySecret,
      dataKey,
    };
  } finally {
    rawDataKey.fill(0);
    pinHash.fill(0);
  }
}

/** Deblochează seiful cu secretul de recuperare (fallback universal). */
export async function unlockPrivateVaultWithRecovery(record: PrivateVaultRecord, secret: string): Promise<CryptoKey> {
  assertVaultRecord(record);
  const salt = decode(record.recovery.salt);
  if (salt.byteLength !== SALT_BYTES) throw new Error("Seiful privat este deteriorat.");
  const wrappingKey = await deriveRecoveryKey(secret.trim(), salt);
  return unwrapRawKey(record.recovery, wrappingKey);
}

/** Deblochează seiful numai cu un rezultat PRF obținut de la autentificator. */
export async function unlockPrivateVaultWithPrf(record: PrivateVaultRecord, prfOutput: Uint8Array): Promise<CryptoKey> {
  assertVaultRecord(record);
  if (!record.prf) throw new Error("Acest seif nu are configurată deblocarea biometrică.");
  const salt = decode(record.prf.salt);
  if (salt.byteLength !== SALT_BYTES) throw new Error("Seiful privat este deteriorat.");
  const wrappingKey = await derivePrfWrappingKey(prfOutput, salt);
  return unwrapRawKey(record.prf, wrappingKey);
}

function assertVaultRecord(record: PrivateVaultRecord): void {
  if (
    !record ||
    record.format !== "camara-private-vault" ||
    record.version !== 1 ||
    record.kdf !== KDF ||
    record.iterations !== KDF_ITERATIONS ||
    record.cipher !== CIPHER ||
    !record.recovery
  ) {
    throw new Error("Formatul seifului privat nu este compatibil.");
  }
}

/** Criptează/decriptează payload-uri cu autentificare și IV unic la fiecare operație. */
export async function encryptPrivatePayload(dataKey: CryptoKey, plaintext: Uint8Array, aad: string): Promise<{ iv: string; ciphertext: string }> {
  const iv = randomBytes(IV_BYTES);
  const additionalData = new TextEncoder().encode(aad);
  const ciphertext = await crypto.subtle.encrypt(
    { name: CIPHER, iv: toArrayBuffer(iv), additionalData: toArrayBuffer(additionalData) },
    dataKey,
    toArrayBuffer(plaintext),
  );
  return { iv: encode(iv), ciphertext: encode(new Uint8Array(ciphertext)) };
}

export async function decryptPrivatePayload(dataKey: CryptoKey, encrypted: { iv: string; ciphertext: string }, aad: string): Promise<Uint8Array> {
  const iv = decode(encrypted.iv);
  if (iv.byteLength !== IV_BYTES) throw new Error("Date criptate deteriorate.");
  const additionalData = new TextEncoder().encode(aad);
  const plaintext = await crypto.subtle.decrypt(
    { name: CIPHER, iv: toArrayBuffer(iv), additionalData: toArrayBuffer(additionalData) },
    dataKey,
    toArrayBuffer(decode(encrypted.ciphertext)),
  );
  return new Uint8Array(plaintext);
}
