"use client";

import { useRef, useState } from "react";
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
    if (!ctx) throw new Error("Canvas indisponibil.");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    return dataUrl.split(",")[1] ?? "";
  } finally {
    bitmap.close();
  }
}

export function MealPhotoEstimator({ cloudAvailable, onConfirm, onCancel }: MealPhotoEstimatorProps) {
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
          title: "Estimare masă din fotografie (offline)",
          summary: `${manualLabel.trim() || "Masă fotografiată"} · ~${kcal} kcal (interval ${Math.round(kcal * 0.75)}–${Math.round(kcal * 1.25)} kcal)`,
          sources: ["Fotografie locală (fără analiză AI în modul offline/demonstrativ)"],
          confidence: "scazuta",
          uncertainty_note: "Fără conexiune cloud, valoarea este orientativă (±25%). Ajustează înainte de salvare.",
          possible_errors: ["Ingredientele ascunse (ulei, sosuri, brânzeturi) pot schimba semnificativ caloriile."],
          data: {
            label: manualLabel.trim() || "Masă fotografiată",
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
        throw new Error(body.error || "Nu am putut analiza fotografia.");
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
          title: "Estimare nutrițională din fotografie",
          summary: `${est.label} · ~${est.kcal} kcal (interval ${est.kcal_min}–${est.kcal_max} kcal)`,
          sources: ["Fotografia mesei (analizată fără stocare permanentă)"],
          confidence: est.confidence ?? "medie",
          uncertainty_note:
            est.uncertainty_note || "Estimare vizuală aproximativă; gramajul real și uleiul adăugat pot varia.",
          possible_errors: [
            `Interval estimat: ${est.kcal_min}–${est.kcal_max} kcal.`,
            "Sosurile, untul sau uleiul nu se văd complet în fotografie.",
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
      setError(e instanceof Error ? e.message : "Nu am putut estima fotografia.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">Estimare foto masă</p>
        <Button type="button" size="auto" variant="ghost" onClick={onCancel}>
          Înapoi
        </Button>
      </div>

      {!proposal ? (
        <div className="space-y-3">
          {!cloudAvailable && (
            <div className="grid grid-cols-2 gap-2">
              <LabeledInput label="Descriere masă" value={manualLabel} onChange={(e) => setManualLabel(e.target.value)} placeholder="ex. Supă și pâine" />
              <LabeledInput label="Estimare (kcal)" inputMode="numeric" value={manualKcal} onChange={(e) => setManualKcal(e.target.value)} />
            </div>
          )}
          <Button type="button" block disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? "Analizez fotografia…" : "Alege sau fotografiază masa"}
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
          confirmLabel={`Adaugă ~${proposal.data.kcal} kcal în jurnal`}
          onCancel={() => setProposal(null)}
          onConfirm={() => onConfirm(proposal.data.kcal, proposal.data.label)}
        />
      )}
    </div>
  );
}
