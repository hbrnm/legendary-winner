/**
 * WebAuthn PRF local-only helper. Nu se presupune suportul după browser/UA:
 * acceptăm biometria numai dacă assertion-ul întoarce efectiv PRF output.
 */
export interface LocalPrfCredential {
  credentialId: string;
  evalSalt: string;
}

export class PrfUnavailableError extends Error {
  constructor() {
    super("Acest dispozitiv sau browser nu oferă WebAuthn PRF. Folosește cheia de recuperare.");
    this.name = "PrfUnavailableError";
  }
}

type PrfClientInputs = AuthenticationExtensionsClientInputs & {
  prf?: { eval?: { first: BufferSource } };
};
type PrfClientOutputs = AuthenticationExtensionsClientOutputs & {
  prf?: { enabled?: boolean; results?: { first?: ArrayBuffer } };
};

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function encode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decode(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Configurația biometrică este invalidă.");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function assertAvailable(): void {
  if (typeof window === "undefined" || !window.isSecureContext || !navigator.credentials || !window.PublicKeyCredential) {
    throw new PrfUnavailableError();
  }
}

function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

async function requestPrf(credentialId: Uint8Array, evalSalt: Uint8Array): Promise<Uint8Array> {
  const extensions: PrfClientInputs = { prf: { eval: { first: toArrayBuffer(evalSalt) } } };
  const credential = await navigator.credentials.get({
    publicKey: {
      challenge: toArrayBuffer(randomBytes(32)),
      rpId: location.hostname,
      allowCredentials: [{ type: "public-key", id: toArrayBuffer(credentialId) }],
      userVerification: "required",
      timeout: 60_000,
      extensions,
    } as PublicKeyCredentialRequestOptions,
  });
  if (!(credential instanceof PublicKeyCredential)) throw new PrfUnavailableError();
  const result = (credential.getClientExtensionResults() as PrfClientOutputs).prf?.results?.first;
  if (!result || result.byteLength < 32) throw new PrfUnavailableError();
  return new Uint8Array(result);
}

/**
 * Creează un passkey de platformă și verifică imediat dacă poate furniza PRF.
 * Dacă PRF nu este returnat, apelantul trebuie să continue exclusiv cu recovery.
 */
export async function registerLocalPrfCredential(): Promise<{ credential: LocalPrfCredential; output: Uint8Array }> {
  assertAvailable();
  const challenge = randomBytes(32);
  const userId = randomBytes(32);
  const evalSalt = randomBytes(32);
  const created = await navigator.credentials.create({
    publicKey: {
      challenge: toArrayBuffer(challenge),
      rp: { name: "Cămara", id: location.hostname },
      user: { id: toArrayBuffer(userId), name: "deblocare-locala@camara", displayName: "Deblocare locală Cămara" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "required",
        userVerification: "required",
      },
      timeout: 60_000,
      attestation: "none",
      extensions: { prf: { eval: { first: toArrayBuffer(evalSalt) } } } as AuthenticationExtensionsClientInputs,
    } as PublicKeyCredentialCreationOptions,
  });
  if (!(created instanceof PublicKeyCredential)) throw new PrfUnavailableError();

  const credential = { credentialId: encode(new Uint8Array(created.rawId)), evalSalt: encode(evalSalt) };
  const output = await requestPrf(new Uint8Array(created.rawId), evalSalt);
  return { credential, output };
}

/** Cere o nouă verificare biometrică și returnează PRF output doar în memorie. */
export async function getLocalPrfOutput(config: LocalPrfCredential): Promise<Uint8Array> {
  assertAvailable();
  const credentialId = decode(config.credentialId);
  const evalSalt = decode(config.evalSalt);
  if (!credentialId.length || evalSalt.length !== 32) throw new Error("Configurația biometrică este invalidă.");
  return requestPrf(credentialId, evalSalt);
}
