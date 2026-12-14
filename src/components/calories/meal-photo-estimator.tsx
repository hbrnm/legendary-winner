"use client";

import { useRef, useState } from "react";
import { useLanguage } from "@/components/app/language-provider";
import { AIProposalCard } from "@/components/ui/ai-proposal-card";
import { Button } from "@/components/ui/button";
import { LabeledInput } from "@/components/ui/fields";
import { createAiProposal, type AiProposal } from "@/lib/domain/ai-governance";
import { callEstimateMealPhoto } from "@/lib/supabase/client";

export interface MealPhotoResult {
  label: string;
  kcal: number;
  kcal_min: number;
  kcal_max: number;
}

interface MealPhotoEstimatorProps {
  cloudAvailable: boolean;
  onConfirm: (kcal: number, label: string) => void;
  onCancel: () => void;
}

async function fileToBase64Jpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error(tr("Canvas indisponibil.", "Canvas is unavailable."));
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    return dataUrl.split(",")[1] ?? "";
  } finally {
    bitmap.close();
  }
}

export function MealPhotoEstimator({ cloudAvailable, onConfirm, onCancel }: MealPhotoEstimatorProps) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<AiProposal<MealPhotoResult> | null>(null);
  const [manualLabel, setManualLabel] = useState("");
  const [manualKcal, setManualKcal] = useState("450");

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!cloudAvailable) {
      const kcal = Math.max(50, Math.round(Number(manualKcal) || 450));
      setProposal(
        createAiProposal({
          title: tr("Estimare masă din fotografie (offline)", "Meal photo estimate (offline)"),
          summary: `${manualLabel.trim() || tr("Masă fotografiată", "Photographed meal")} · ~${kcal} kcal (${tr("interval", "range")} ${Math.round(kcal * 0.75)}–${Math.round(kcal * 1.25)} kcal)`,
          sources: [tr("Fotografie locală (fără analiză AI în modul offline/demonstrativ)", "Local photo (no AI analysis in offline/demo mode)")],
          confidence: "scazuta",
          uncertainty_note: tr("Fără conexiune cloud, valoarea este orientativă (±25%). Ajustează înainte de salvare.", "Without a cloud connection, this is an indicative estimate (±25%). Adjust it before saving."),
          possible_errors: [tr("Ingredientele ascunse (ulei, sosuri, brânzeturi) pot schimba semnificativ caloriile.", "Hidden ingredients (oil, sauces, cheese) can significantly change the calorie count.")],
          data: {
            label: manualLabel.trim() || tr("Masă fotografiată", "Photographed meal"),
            kcal,
            kcal_min: Math.round(kcal * 0.75),
            kcal_max: Math.round(kcal * 1.25),
          },
        }),
      );
      return;
    }

    setBusy(true);
    try {
      const data = await fileToBase64Jpeg(file);
      const res = await callEstimateMealPhoto({ image: { mimeType: "image/jpeg", data } });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || tr("Nu am putut analiza fotografia.", "Could not analyse the photo."));
      }
      const est = (await res.json()) as {
        label: string;
        kcal: number;
        kcal_min: number;
        kcal_max: number;
        confidence: "ridicata" | "medie" | "scazuta";
        uncertainty_note?: string;
      };
      setProposal(
        createAiProposal({
          title: tr("Estimare nutrițională din fotografie", "Nutrition estimate from photo"),
          summary: `${est.label} · ~${est.kcal} kcal (interval ${est.kcal_min}–${est.kcal_max} kcal)`,
          sources: [tr("Fotografia mesei (analizată fără stocare permanentă)", "Meal photo (analysed without permanent storage)")],
          confidence: est.confidence ?? "medie",
          uncertainty_note:
            est.uncertainty_note || "Estimare vizuală aproximativă; gramajul real și uleiul adăugat pot varia.",
          possible_errors: [
            `${tr("Interval estimat", "Estimated range")}: ${est.kcal_min}–${est.kcal_max} kcal.`,
            tr("Sosurile, untul sau uleiul nu se văd complet în fotografie.", "Sauces, butter, or oil may not be fully visible in the photo."),
          ],
          data: {
            label: est.label,
            kcal: Math.round(est.kcal),
            kcal_min: Math.round(est.kcal_min),
            kcal_max: Math.round(est.kcal_max),
          },
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Nu am putut estima fotografia.", "Could not estimate the photo."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">{tr("Estimare foto masă", "Meal photo estimate")}</p>
        <Button type="button" size="auto" variant="ghost" onClick={onCancel}>
          {tr("Înapoi", "Back")}
        </Button>
      </div>

      {!proposal ? (
        <div className="space-y-3">
          {!cloudAvailable && (
            <div className="grid grid-cols-2 gap-2">
              <LabeledInput label={tr("Descriere masă", "Meal description")} value={manualLabel} onChange={(e) => setManualLabel(e.target.value)} placeholder={tr("ex. Supă și pâine", "e.g. Soup and bread")} />
              <LabeledInput label={tr("Estimare (kcal)", "Estimate (kcal)")} inputMode="numeric" value={manualKcal} onChange={(e) => setManualKcal(e.target.value)} />
            </div>
          )}
          <Button type="button" block disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? tr("Analizez fotografia…", "Analysing photo…") : tr("Alege sau fotografiază masa", "Choose or take a photo of your meal")}
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              void handleFile(f);
            }}
          />
          {error && <p role="alert" className="text-xs text-accent">{error}</p>}
        </div>
      ) : (
        <AIProposalCard
          proposal={proposal}
          confirmLabel={`${tr("Adaugă", "Add")} ~${proposal.data.kcal} kcal ${tr("în jurnal", "to journal")}`}
          onCancel={() => setProposal(null)}
          onConfirm={() => onConfirm(proposal.data.kcal, proposal.data.label)}
        />
      )}
    </div>
  );
}
