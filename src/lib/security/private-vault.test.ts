import { describe, expect, it } from "vitest";
import {
  createPrivateVault,
  decryptPrivatePayload,
  encryptPrivatePayload,
  unlockPrivateVaultWithRecovery,
  unlockPrivateVaultWithPrf,
  verifyPrivateVaultPin,
} from "./private-vault";

describe("seiful privat", () => {
  it("creează și deblochează cheia de date cu secretul de recuperare", async () => {
    const created = await createPrivateVault("1234");
    expect(created.recoverySecret).toHaveLength(43);
    expect(created.record.prf).toBeUndefined();

    const unlocked = await unlockPrivateVaultWithRecovery(created.record, created.recoverySecret);
    const payload = new TextEncoder().encode("date private");
    const encrypted = await encryptPrivatePayload(created.dataKey, payload, "household:row-1");
    const decrypted = await decryptPrivatePayload(unlocked, encrypted, "household:row-1");
    expect(new TextDecoder().decode(decrypted)).toBe("date private");
  });

  it("permite deblocarea cu PRF și păstrează recuperarea ca fallback", async () => {
    const prf = crypto.getRandomValues(new Uint8Array(32));
    const created = await createPrivateVault("1234", prf);
    const unlocked = await unlockPrivateVaultWithPrf(created.record, prf);
    const encrypted = await encryptPrivatePayload(created.dataKey, new TextEncoder().encode("biometric"), "test");
    expect(new TextDecoder().decode(await decryptPrivatePayload(unlocked, encrypted, "test"))).toBe("biometric");
    await expect(unlockPrivateVaultWithPrf(created.record, crypto.getRandomValues(new Uint8Array(32)))).rejects.toThrow();
    await expect(unlockPrivateVaultWithRecovery(created.record, created.recoverySecret)).resolves.toBeTruthy();
  });

  it("respinge un secret greșit și modificarea ciphertext-ului", async () => {
    const created = await createPrivateVault("1234");
    await expect(unlockPrivateVaultWithRecovery(created.record, "secret-gresit")).rejects.toThrow();
    const encrypted = await encryptPrivatePayload(created.dataKey, new TextEncoder().encode("secret"), "table:key");
    await expect(decryptPrivatePayload(created.dataKey, encrypted, "table:alt-key")).rejects.toThrow();
  });
  it("verifică PIN-ul separat de cheia de criptare", async () => {
    const created = await createPrivateVault("4826");
    await expect(verifyPrivateVaultPin(created.record, "4826")).resolves.toBe(true);
    await expect(verifyPrivateVaultPin(created.record, "1111")).resolves.toBe(false);
    await expect(verifyPrivateVaultPin(created.record, "482")).resolves.toBe(false);
    await expect(createPrivateVault("12ab")).rejects.toThrow(/4 cifre/);
  });
});
