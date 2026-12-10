"use client";

import { useState } from "react";
import type { CamaraDB } from "@/lib/db/database";
import {
  activatePrivateVault,
  preparePrivateVault,
  readPrivateVaultRecord,
  unlockPrivateVaultWithBiometric,
  unlockPrivateVaultWithRecoverySecret,
} from "@/lib/security/private-vault-service";
import { verifyPrivateVaultPin } from "@/lib/security/private-vault";

export function PrivateVaultGate({ db, setupMode, onComplete }: {
  db: CamaraDB;
  setupMode: boolean;
  onComplete: () => Promise<void>;
}) {
  const [pin, setPin] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [recovery, setRecovery] = useState("");
  const [prepared, setPrepared] = useState<Awaited<ReturnType<typeof preparePrivateVault>> | null>(null);
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operația nu a putut fi finalizată.");
    } finally {
      setBusy(false);
    }
  }

  async function createVault() {
    if (!/^\d{4}$/.test(pin)) throw new Error("Alege un PIN format din exact 4 cifre.");
    if (pin !== pinConfirm) throw new Error("PIN-urile nu coincid.");
    const result = await preparePrivateVault(db, pin);
    setPrepared(result);
  }

  async function finishSetup() {
    if (!prepared || !savedConfirmed) return;
    await activatePrivateVault(db, prepared.dataKey, prepared.record);
    await onComplete();
  }

  async function unlockWithPin(method: "biometric" | "recovery") {
    const record = await readPrivateVaultRecord(db);
    if (!record) throw new Error("Seiful privat nu a fost găsit.");
    if (!await verifyPrivateVaultPin(record, pin)) throw new Error("PIN incorect.");
    if (method === "biometric") {
      await unlockPrivateVaultWithBiometric(db);
    } else {
      if (!recovery.trim()) throw new Error("Introdu cheia de recuperare.");
      await unlockPrivateVaultWithRecoverySecret(db, recovery.trim());
    }
    await onComplete();
  }

  return (
    <main className="mx-auto flex min-h-[100svh] w-full max-w-lg items-center justify-center px-5 py-10">
      <section className="w-full rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
        <p className="text-sm font-semibold text-[var(--muted)]">CĂMARA · MOD PRIVAT</p>
        <h1 className="mt-2 text-2xl font-bold">{setupMode ? "Configurează seiful privat" : "Deblochează seiful privat"}</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">Datele personale sunt criptate pe acest dispozitiv. Cheia de criptare rămâne doar în memoria aplicației.</p>

        {setupMode && !prepared ? (
          <div className="mt-6 space-y-4">
            <label className="block text-sm font-medium">PIN de acces (4 cifre)
              <input inputMode="numeric" autoComplete="new-password" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} className="mt-1 w-full rounded-xl border bg-transparent px-4 py-3 text-lg tracking-[0.4em]" />
            </label>
            <label className="block text-sm font-medium">Confirmă PIN-ul
              <input inputMode="numeric" autoComplete="new-password" maxLength={4} value={pinConfirm} onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, "").slice(0, 4))} className="mt-1 w-full rounded-xl border bg-transparent px-4 py-3 text-lg tracking-[0.4em]" />
            </label>
            <p className="text-xs text-[var(--muted)]">PIN-ul blochează interfața, dar nu este cheia criptografică și nu protejează singur datele împotriva unui atac offline.</p>
            <button disabled={busy || pin.length !== 4 || pinConfirm.length !== 4} onClick={() => void run(createVault)} className="w-full rounded-xl bg-[var(--primary)] px-4 py-3 font-semibold text-white disabled:opacity-50">Creează seiful</button>
          </div>
        ) : null}

        {setupMode && prepared ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border p-4">
              <p className="text-sm font-semibold">Cheia de recuperare — salveaz-o acum</p>
              <p className="mt-2 break-all rounded-lg bg-black/5 p-3 font-mono text-sm select-all">{prepared.recoverySecret}</p>
              <button type="button" onClick={() => void navigator.clipboard?.writeText(prepared.recoverySecret)} className="mt-2 text-sm font-semibold underline">Copiază cheia</button>
            </div>
            <p className="text-sm text-[var(--muted)]">{prepared.biometricAvailable ? "Deblocarea biometrică a fost configurată. Cheia de recuperare rămâne obligatorie ca rezervă." : "Acest dispozitiv nu a confirmat suportul biometric PRF. La fiecare deblocare vei avea nevoie de cheia de recuperare."}</p>
            <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={savedConfirmed} onChange={(e) => setSavedConfirmed(e.target.checked)} className="mt-1" /> Am salvat cheia de recuperare într-un loc sigur, separat de acest dispozitiv.</label>
            <button disabled={busy || !savedConfirmed} onClick={() => void run(finishSetup)} className="w-full rounded-xl bg-[var(--primary)] px-4 py-3 font-semibold text-white disabled:opacity-50">Am salvat-o — activează criptarea</button>
          </div>
        ) : null}

        {!setupMode ? (
          <div className="mt-6 space-y-4">
            <label className="block text-sm font-medium">PIN (4 cifre)
              <input inputMode="numeric" autoComplete="current-password" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} className="mt-1 w-full rounded-xl border bg-transparent px-4 py-3 text-lg tracking-[0.4em]" />
            </label>
            <button disabled={busy || pin.length !== 4} onClick={() => void run(async () => unlockWithPin("biometric"))} className="w-full rounded-xl border px-4 py-3 font-semibold disabled:opacity-50">Deblochează cu Face ID / biometrie</button>
            <label className="block text-sm font-medium">Cheie de recuperare
              <textarea value={recovery} onChange={(e) => setRecovery(e.target.value)} rows={2} autoCapitalize="none" autoCorrect="off" className="mt-1 w-full rounded-xl border bg-transparent px-4 py-3 font-mono text-sm" placeholder="Lipește cheia de recuperare" />
            </label>
            <button disabled={busy || pin.length !== 4 || !recovery.trim()} onClick={() => void run(async () => unlockWithPin("recovery"))} className="w-full rounded-xl bg-[var(--primary)] px-4 py-3 font-semibold text-white disabled:opacity-50">Deblochează cu cheia de recuperare</button>
            <p className="text-xs text-[var(--muted)]">PIN-ul este verificat înainte de deblocarea biometrică sau prin cheia de recuperare. Dacă biometria nu este disponibilă, cheia de recuperare este obligatorie.</p>
          </div>
        ) : null}

        {error ? <p role="alert" className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-700">{error}</p> : null}
      </section>
    </main>
  );
}
