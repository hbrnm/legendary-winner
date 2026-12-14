"use client";

import { AlertTriangle, ShieldCheck } from "@/components/ui/icons";
import { Badge } from "@/components/ui/misc";
import { useLanguage } from "@/components/app/language-provider";
import { ALLERGEN_LABELS_RO, type AllergenEvaluation } from "@/lib/domain/allergens";

/**
 * Badge compact pentru liste de cumpărături, cămară și carduri de rețete.
 * Returnează null când familia nu are alergeni configurați (`fara_restrictii`).
 */
export function AllergenStatusBadge({ evaluation }: { evaluation: AllergenEvaluation }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const allergenLabel = (key: keyof typeof ALLERGEN_LABELS_RO) => locale === "en" ? ({ gluten: "Gluten", crustacee: "Crustaceans", oua: "Eggs", peste: "Fish", arahide: "Peanuts", soia: "Soybeans", lapte: "Milk", fructe_coaja: "Tree nuts", telina: "Celery", mustar: "Mustard", susan: "Sesame", sulfiti: "Sulphites", lupin: "Lupin", moluste: "Molluscs" } as Record<string, string>)[key] : ALLERGEN_LABELS_RO[key];
  if (evaluation.status === "fara_restrictii" || evaluation.status === "compatibil") return null;
  if (evaluation.status === "alergen") {
    const first = evaluation.matches[0];
    const extra = evaluation.matches.length > 1 ? ` +${evaluation.matches.length - 1}` : "";
    return (
      <Badge tone="accent">
        <AlertTriangle size={12} aria-hidden />
        {first ? `${allergenLabel(first.allergen)} · ${first.profileName}${extra}` : tr("Alergen", "Allergen")}
      </Badge>
    );
  }
  return (
    <Badge tone="warn">
      {tr("Neverificat alergeni", "Allergens not verified")}
    </Badge>
  );
}

/** Banner complet pentru fișa rețetei, cu nota de verificare a etichetei fizice. */
export function AllergenBanner({ evaluation }: { evaluation: AllergenEvaluation }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const allergenLabel = (key: keyof typeof ALLERGEN_LABELS_RO) => locale === "en" ? ({ gluten: "Gluten", crustacee: "Crustaceans", oua: "Eggs", peste: "Fish", arahide: "Peanuts", soia: "Soybeans", lapte: "Milk", fructe_coaja: "Tree nuts", telina: "Celery", mustar: "Mustard", susan: "Sesame", sulfiti: "Sulphites", lupin: "Lupin", moluste: "Molluscs" } as Record<string, string>)[key] : ALLERGEN_LABELS_RO[key];
  if (evaluation.status === "fara_restrictii") return null;

  if (evaluation.status === "alergen") {
    const details = evaluation.matches.map((m) => `${allergenLabel(m.allergen)} (${m.profileName})`).join(", ");
    return (
      <div role="alert" className="mb-4 rounded-2xl bg-accent-soft px-4 py-3 text-sm text-accent">
        <p className="flex items-center gap-2 font-semibold">
          <AlertTriangle size={18} aria-hidden />
          {tr("Atenție la alergenii familiei:", "Household allergen warning:")} {details}
        </p>
        <p className="mt-1 text-xs">
          {tr("Verifică întotdeauna eticheta fizică a produselor, inclusiv pentru urme sau contaminare încrucișată.", "Always check the physical product label, including for traces and cross-contamination.")}
        </p>
      </div>
    );
  }

  if (evaluation.status === "neverificat") {
    return (
      <div role="note" className="mb-4 rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">
        <p className="flex items-center gap-2 font-semibold">
          <AlertTriangle size={18} aria-hidden />
          {tr("Neverificat complet pentru alergeni", "Not fully checked for allergens")}
        </p>
        <p className="mt-1 text-xs">
          {tr("Lipsesc date de alergeni pentru:", "Allergen data is missing for:")} {evaluation.unverifiedItems.slice(0, 4).join(", ")}
          {evaluation.unverifiedItems.length > 4 ? ` (+${evaluation.unverifiedItems.length - 4})` : ""}. {tr("Lipsa informațiilor nu înseamnă siguranță — verifică eticheta fizică.", "Missing information does not mean safe — check the physical label.")}
        </p>
      </div>
    );
  }

  return (
    <div role="status" className="mb-4 rounded-2xl bg-surface-2 px-4 py-3 text-sm text-info">
      <p className="flex items-center gap-2 font-medium">
        <ShieldCheck size={18} aria-hidden />
        {tr("Compatibil cu alergenii familiei (conform datelor din catalog)", "Compatible with household allergen profiles (based on catalog data)")}
      </p>
      <p className="mt-1 text-xs text-ink-2">
        {tr("Verifică întotdeauna eticheta fizică a produselor pentru eventuale urme sau contaminare încrucișată.", "Always check the physical product label for possible traces or cross-contamination.")}
      </p>
    </div>
  );
}
