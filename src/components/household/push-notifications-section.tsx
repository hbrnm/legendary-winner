"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app/app-provider";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/misc";
import { Toggle } from "@/components/ui/fields";
import {
  getCurrentPushSubscription,
  isPushSupported,
  isVapidConfigured,
  subscribePush,
  unsubscribePush,
} from "@/lib/services/push";

export function PushNotificationsSection() {
  const app = useApp();
  const [supported] = useState(() => isPushSupported());
  const vapidReady = isVapidConfigured();
  const [active, setActive] = useState(false);
  const [notifyExpiry, setNotifyExpiry] = useState(true);
  const [notifyBudget, setNotifyBudget] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getCurrentPushSubscription().then((sub) => {
      if (!cancelled) setActive(Boolean(sub));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    if (!app.household || !app.userId) return;
    setBusy(true);
    setStatus(null);
    try {
      await subscribePush({
        householdId: app.household.id,
        userId: app.userId,
        notifyExpiry,
        notifyBudget,
      });
      setActive(true);
      setStatus("Notificările push sunt activate pe acest dispozitiv.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Nu am putut activa notificările.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setStatus(null);
    try {
      await unsubscribePush(app.userId);
      setActive(false);
      setStatus("Notificările push au fost dezactivate pe acest dispozitiv.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Nu am putut dezactiva notificările.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Notificări Push" className="mt-6">
      <SectionTitle>Notificări Push (VAPID)</SectionTitle>
      <Card className="space-y-3 p-4">
        <p className="text-xs text-ink-2">
          Primește alerte pentru produse care expiră curând și depășiri de buget, chiar când aplicația este închisă.
        </p>

        {!supported ? (
          <p className="text-xs text-ink-2">Browserul sau dispozitivul curent nu suportă notificări Web Push.</p>
        ) : !vapidReady || app.mode !== "cloud" ? (
          <p className="text-xs text-ink-2">
            {app.mode !== "cloud"
              ? "Notificările push sunt disponibile după conectarea la un cont Supabase."
              : "Infrastructura VAPID este pregătită; adaugă NEXT_PUBLIC_VAPID_PUBLIC_KEY în mediu pentru activare."}
          </p>
        ) : (
          <>
            <Toggle
              checked={notifyExpiry}
              onChange={setNotifyExpiry}
              label="Produse care expiră curând"
              description="Alertă cu 1–3 zile înainte de expirare."
            />
            <Toggle
              checked={notifyBudget}
              onChange={setNotifyBudget}
              label="Alerte de buget"
              description="Când cheltuielile se apropie sau depășesc plafonul."
            />
            <div className="pt-1">
              {active ? (
                <Button variant="secondary" disabled={busy} onClick={() => void disable()}>
                  Dezactivează notificările
                </Button>
              ) : (
                <Button disabled={busy} onClick={() => void enable()}>
                  Activează notificările
                </Button>
              )}
            </div>
          </>
        )}

        {status && <p className="text-xs text-ink-2">{status}</p>}
      </Card>
    </section>
  );
}
