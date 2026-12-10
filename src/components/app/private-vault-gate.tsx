"use client";

import { useState } from "react";
import type { CamaraDB } from "@/lib/db/database";
import {
  unlockPrivateVaultWithBiometric,
  unlockPrivateVaultWithRecoverySecret,
} from "@/lib/security/private-vault-service";

export function PrivateVaultGate({ db, onComplete }: {
  db: CamaraDB;
  onComplete: () => Promise<void>;
}) {
  const [recovery, setRecovery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await onComplete();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Migrarea datelor nu a putut fi finalizată.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[100svh] w-full max-w-lg items-center justify-center px-5 py-10">
      <section className="w-full rounded-3xl border border-line bg-[var(--surface)] p-6 shadow-card">
        <p className="text-sm font-semibold text-ink-2">CĂMARA · MOD PRIVAT</p>
        <h1 className="mt-2 text-2xl font-bold">Migrare date locale</h1>
        <p className="mt-2 text-sm text-ink-2">
          Această instalare conține date criptate de o versiune anterioară. Pentru a le păstra,
          introdu cheia de recuperare o singură dată. Datele vor fi trecute în format local necriptat,
          iar PIN-ul și seiful vor fi eliminate.
        </p>

        <div className="mt-6 space-y-4">
          <label className="block text-sm font-medium">Cheie de recuperare
            <textarea
              value={recovery}
              onChange={(e) => setRecovery(e.target.value)}
              rows={3}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="mt-1 w-full rounded-xl border bg-transparent px-4 py-3 font-sans text-base"
              placeholder="Lipește cheia de recuperare"
            />
          </label>
          <button
            disabled={busy || !recovery.trim()}
            onClick={() => void run(() => unlockPrivateVaultWithRecoverySecret(db, recovery.trim()))}
            className="w-full rounded-xl bg-[var(--primary)] px-4 py-3 font-semibold text-brand-ink disabled:opacity-50"
          >
            Migrează datele și elimină criptarea
          </button>
          <button
            disabled={busy}
            onClick={() => void run(() => unlockPrivateVaultWithBiometric(db))}
            className="w-full rounded-xl border px-4 py-3 font-semibold disabled:opacity-50"
          >
            Folosește Face ID / biometrie
          </button>
        </div>

        {error ? <p role="alert" className="mt-4 rounded-lg bg-error-container p-3 text-sm text-on-error-container">{error}</p> : null}
      </section>
    </main>
  );
}
