"use client";

import { useState } from "react";
import { useLanguage } from "@/components/app/language-provider";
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
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const { run, busy } = useAction();
  const toast = useToast();
  const [checkedExclusions, setCheckedExclusions] = useState<Set<string>>(() => new Set());
  const [confirmedClear, setConfirmedClear] = useState(false);

  const lists = useData(async (c) => (await owned(c.db, "shopping_lists", c.householdId)).filter((l) => !l.archived_at), []);
  const hasExclusion = checkedExclusions.size > 0;

  async function addFmdToShoppingList() {
    if (!ctx || hasExclusion || !confirmedClear) return;
    const ok = await run(async (c) => {
      const targetId = lists?.[0]?.id ?? (await shop.createList(c, { name: tr("Protocol FMD (5 zile)", "FMD protocol (5 days)") }));
      for (const item of FMD_SHOPPING_ITEMS) {
        await shop.addItem(c, targetId, {
          name: item.name,
          quantity: 1,
          unit: "buc",
          note: item.note,
        });
      }
      return true;
    }, tr("Am adăugat lista FMD în cumpărături.", "Added the FMD list to shopping."));
    if (ok) {
      toast(tr("Lista FMD (16 produse) a fost adăugată.", "The FMD list (16 items) was added."));
      onAdded?.();
      onClose();
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={tr("Verificare siguranță FMD", "FMD safety check")}
      description={tr("Răspunsurile sunt temporare și nu se salvează nicăieri.", "Your answers are temporary and are not saved.")}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            {tr("Închide", "Close")}
          </Button>
          <Button
            onClick={() => void addFmdToShoppingList()}
            disabled={busy || hasExclusion || !confirmedClear}
            className="flex-1"
          >
            {tr("Adaugă lista FMD (16)", "Add FMD list (16 items)")}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-ink-2">
          {tr("Bifează dacă te regăsești în vreuna dintre situațiile de mai jos:", "Check any of the situations below that apply to you:")}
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
                    <span className="block font-medium text-ink">{locale === "en" ? ({ pregnancy: "Pregnancy or breastfeeding", diabetes_meds: "Diabetes or glucose-lowering / blood-pressure medication (without medical advice)", underweight_ed: "Underweight (BMI < 18.5) or history of eating disorders", minor_illness: "Under 18, over 70 (frailty), or currently acutely ill" } as Record<string, string>)[ex.id] : ex.label}</span>
                    {active && <span className="mt-1 block text-xs text-error">{locale === "en" ? ({ pregnancy: "Calorie and protein restriction is contraindicated during pregnancy and breastfeeding.", diabetes_meds: "There is a real risk of hypoglycemia or a sudden drop in blood pressure without clinician-led dose adjustments.", underweight_ed: "This protocol is not suitable for people with low body reserves or vulnerability to dietary restriction.", minor_illness: "The body needs adequate energy and protein during growth or acute recovery." } as Record<string, string>)[ex.id] : ex.reason}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {hasExclusion ? (
          <p role="alert" className="rounded-2xl bg-error-container px-4 py-3 text-sm font-medium text-on-error-container">
            {tr("Protocolul FMD este contraindicat în situația bifată. Consultă medicul înainte de orice restricție calorică.", "FMD is contraindicated in the selected situation. Consult a clinician before any calorie restriction.")}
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
              {tr("Confirm că nu mă aflu în niciuna dintre situațiile de mai sus și înțeleg că informațiile au scop exclusiv educațional.", "I confirm that none of the situations above apply to me and understand that this information is for educational purposes only.")}
            </span>
          </label>
        )}
      </div>
    </Sheet>
  );
}
