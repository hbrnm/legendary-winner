"use client";

import { useCallback, useState } from "react";
import { useLanguage } from "@/components/app/language-provider";
import { Button } from "@/components/ui/button";
import { LabeledInput } from "@/components/ui/fields";
import { kcalFormat, type ProductNutritionSuggestion } from "@/lib/domain/calories";
import { isGtin } from "@/lib/domain/barcode";
import type { NutritionValues } from "@/lib/domain/recipes";
import { callLookupNutrition } from "@/lib/supabase/client";
import { BarcodeCamera } from "./barcode-camera";

export const NUTRIENT_FIELDS = [
  ["kcal", "Energie"],
  ["protein_g", "Proteine"],
  ["carbs_g", "Carbohidrați"],
  ["fat_g", "Grăsimi"],
] as const;

export function NutritionNumbers({ values, fiber }: { values: NutritionValues; fiber?: number }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  return (
    <dl className="space-y-1 text-sm">
      {NUTRIENT_FIELDS.map(([key, label]) => (
        <div key={key} className="flex justify-between gap-1">
          <dt>{locale === "en" ? ({ kcal: "Energy", protein_g: "Protein", carbs_g: "Carbohydrates", fat_g: "Fat" } as Record<string, string>)[key] : label}</dt>
          <dd className="font-semibold tabular">{kcalFormat.format(values[key])} {key === "kcal" ? "kcal" : "g"}</dd>
        </div>
      ))}
      {fiber != null && <div className="flex justify-between gap-1"><dt>{tr("Fibre", "Fiber")}</dt><dd className="font-semibold tabular">{kcalFormat.format(fiber)} g</dd></div>}
    </dl>
  );
}

export function BarcodeLookup({
  initialCode = "",
  cloudAvailable,
  findLocal,
  requireNutritionForAccept = true,
  acceptLabel,
  onAccept,
  startWithCamera = false,
}: {
  initialCode?: string;
  cloudAvailable: boolean;
  findLocal?: (gtin: string) => ProductNutritionSuggestion | null;
  requireNutritionForAccept?: boolean;
  acceptLabel: string;
  onAccept: (suggestion: ProductNutritionSuggestion) => void;
  startWithCamera?: boolean;
}) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const [code, setCode] = useState(initialCode);
  const [suggestion, setSuggestion] = useState<ProductNutritionSuggestion | null>(null);
  const [lookup, setLookup] = useState(false);
  const [status, setStatus] = useState("");
  const [cameraOpen, setCameraOpen] = useState(startWithCamera);
  const closeCamera = useCallback(() => setCameraOpen(false), []);

  const setBarcode = useCallback((value: string) => {
    setCode(value);
    setSuggestion(null);
    setStatus("");
  }, []);

  async function search(overrideCode?: string) {
    const gtin = (overrideCode ?? code).trim();
    setSuggestion(null);
    if (!isGtin(gtin)) {
      setStatus(tr("Verifică cifrele codului de bare.", "Check the barcode digits."));
      return;
    }

    const local = findLocal?.(gtin) ?? null;
    if (local?.nutrition) {
      setSuggestion(local);
      setStatus(tr("Compară produsul, gramajul și valorile cu ambalajul.", "Compare the product, package size, and values with the packaging."));
      return;
    }

    if (!cloudAvailable) {
      if (local) {
        setSuggestion(local);
        setStatus(tr("Datele nutriționale sunt incomplete. Completează caloriile manual.", "Nutrition data is incomplete. Enter the calories manually."));
      } else {
        setStatus(tr("Codul nu a fost găsit local. Conectează-te pentru Open Food Facts sau scrie manual.", "Product not found locally. Connect to search Open Food Facts or enter the values manually."));
      }
      return;
    }

    setLookup(true);
    setStatus(tr("Se caută produsul…", "Searching for product…"));
    try {
      const response = await callLookupNutrition(gtin);
      if (response.status === 429) {
        setStatus(tr("Încearcă din nou peste câteva secunde. Poți completa și manual.", "Try again in a few seconds. You can also enter the values manually."));
        return;
      }
      if (!response.ok) throw new Error("lookup");
      const { product: found } = await response.json() as { product: ProductNutritionSuggestion | null };
      const picked = found ?? local;
      setSuggestion(picked);
      setStatus(
        picked
          ? picked.nutrition
            ? tr("Compară produsul, gramajul și valorile cu ambalajul.", "Compare the product, package size, and values with the packaging.")
            : tr("Datele nutriționale sunt incomplete. Completează valorile de pe ambalaj.", "Nutrition data is incomplete. Enter the values from the package.")
          : tr("Codul nu a fost găsit. Poți completa valorile de pe ambalaj.", "Barcode not found. You can enter the values from the package."),
      );
    } catch {
      if (local) {
        setSuggestion(local);
        setStatus(tr("Căutarea online nu este disponibilă. Am găsit produsul în catalog.", "Online search is unavailable. The product was found in the catalog."));
      } else {
        setStatus(tr("Căutarea nu este disponibilă acum. Poți completa valorile manual.", "Search is currently unavailable. You can enter the values manually."));
      }
    } finally {
      setLookup(false);
    }
  }

  const acceptScan = useCallback((value: string) => {
    setBarcode(value);
    closeCamera();
    setStatus(tr("Cod citit. Apasă «Caută produsul» pentru a verifica rezultatul.", "Code scanned. Select “Search product” to check the result."));
  }, [closeCamera, setBarcode]);

  const title = suggestion ? [suggestion.name, suggestion.brand, suggestion.quantity].filter(Boolean).join(" · ") || suggestion.code : "";
  const isLocalFallback = suggestion ? !suggestion.nutrition && Boolean(findLocal?.(suggestion.code)) : false;

  if (startWithCamera && cameraOpen) {
    return <BarcodeCamera onRead={acceptScan} onClose={closeCamera} closeLabel={tr("Introdu codul manual", "Enter barcode manually")} />;
  }

  return (
    <div className="space-y-3">
      <LabeledInput
        label={tr("Cod de bare", "Barcode")}
        inputMode="numeric"
        maxLength={14}
        value={code}
        disabled={lookup}
        onChange={(event) => setBarcode(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (!lookup && !cameraOpen) void search();
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="auto" variant="outlined" disabled={lookup || cameraOpen} onClick={() => void search()}>
          {tr("Caută produsul", "Search product")}
        </Button>
        {!cameraOpen && (
          <Button type="button" size="auto" variant="ghost" disabled={lookup} onClick={() => setCameraOpen(true)}>
            {tr("Scanează codul", "Scan barcode")}
          </Button>
        )}
      </div>
      {cameraOpen && <BarcodeCamera onRead={acceptScan} onClose={closeCamera} />}
      {status && <p role="status" className="text-sm text-ink-2">{status}</p>}
      {suggestion && (
        <div className="space-y-2">
          <p className="font-semibold">{title}</p>
          {!isLocalFallback && (
            <a className="text-sm text-brand underline" href={`https://world.openfoodfacts.org/product/${suggestion.code}`} target="_blank" rel="noreferrer">
              {tr("Sursă Open Food Facts · ODbL", "Open Food Facts source · ODbL")}
            </a>
          )}
          {suggestion.nutrition && (
            <>
              <p className="text-sm">{tr("La 100", "Per 100")} {suggestion.nutrition.basis}</p>
              <NutritionNumbers values={suggestion.nutrition.values} />
            </>
          )}
          {(suggestion.nutrition || !requireNutritionForAccept) && (
            <Button
              type="button"
              size="auto"
              variant="tonal"
              onClick={() => {
                onAccept(suggestion);
                setSuggestion(null);
              }}
            >
              {acceptLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
