"use client";

import { useState } from "react";
import { useApp } from "@/components/app/app-provider";
import { useAction, useData } from "@/components/app/hooks";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { FMD_EXCLUSIONS, FMD_SHOPPING_ITEMS } from "@/lib/protocol-zero/data";
import { owned } from "@/lib/services/queries";
import * as shop from "@/lib/services/shopping";

export function FmdShoppingSheet({
  open,
  onClose,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  onAdded?: () => void;
}) {
  const { ctx } = useApp();
  const { run, busy } = useAction();
  const toast = useToast();
  const [checkedExclusions, setCheckedExclusions] = useState<Set<string>>(() => new Set());
  const [confirmedClear, setConfirmedClear] = useState(false);

  const lists = useData(async (c) => (await owned(c.db, "shopping_lists", c.householdId)).filter((l) => !l.archived_at), []);
  const hasExclusion = checkedExclusions.size > 0;

  async function addFmdToShoppingList() {
    if (!ctx || hasExclusion || !confirmedClear) return;
    const ok = await run(async (c) => {
      const targetId = lists?.[0]?.id ?? (await shop.createList(c, { name: "Protocol FMD (5 zile)" }));
      for (const item of FMD_SHOPPING_ITEMS) {
        await shop.addItem(c, targetId, {
          name: item.name,
          quantity: 1,
          unit: "buc",
          note: item.note,
        });
      }
      return true;
    }, "Am adăugat lista FMD în cumpărături.");
    if (ok) {
      toast("Lista FMD (16 produse) a fost adăugată.");
      onAdded?.();
      onClose();
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Verificare siguranță FMD"
      description="Răspunsurile sunt temporare și nu se salvează nicăieri."
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Închide
          </Button>
          <Button
            onClick={() => void addFmdToShoppingList()}
            disabled={busy || hasExclusion || !confirmedClear}
            className="flex-1"
          >
            Adaugă lista FMD (16)
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-ink-2">
          Bifează dacă te regăsești în vreuna dintre situațiile de mai jos:
        </p>
        <ul className="space-y-2">
          {FMD_EXCLUSIONS.map((ex) => {
            const active = checkedExclusions.has(ex.id);
            return (
              <li key={ex.id} className={`rounded-2xl border p-3 ${active ? "border-error bg-error-container/30" : "border-outline-variant bg-surface-container-low"}`}>
                <label className="flex cursor-pointer items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => {
                      setCheckedExclusions((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(ex.id);
                        else next.delete(ex.id);
                        return next;
                      });
                    }}
                    className="mt-0.5 h-5 w-5 shrink-0"
                  />
                  <span>
                    <span className="block font-medium text-ink">{ex.label}</span>
                    {active && <span className="mt-1 block text-xs text-error">{ex.reason}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {hasExclusion ? (
          <p role="alert" className="rounded-2xl bg-error-container px-4 py-3 text-sm font-medium text-on-error-container">
            Protocolul FMD este contraindicat în situația bifată. Consultă medicul înainte de orice restricție calorică.
          </p>
        ) : (
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-outline-variant bg-surface-container-low p-3 text-sm">
            <input
              type="checkbox"
              checked={confirmedClear}
              onChange={(e) => setConfirmedClear(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <span className="text-ink">
              Confirm că nu mă aflu în niciuna dintre situațiile de mai sus și înțeleg că informațiile au scop exclusiv educațional.
            </span>
          </label>
        )}
      </div>
    </Sheet>
  );
}
