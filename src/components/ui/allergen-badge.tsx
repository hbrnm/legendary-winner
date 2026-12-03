"use client";

import { AlertTriangle, ShieldCheck } from "@/components/ui/icons";
import { Badge } from "@/components/ui/misc";
import { ALLERGEN_LABELS_RO, type AllergenEvaluation } from "@/lib/domain/allergens";

/**
 * Badge compact pentru liste de cumpărături, cămară și carduri de rețete.
 * Returnează null când familia nu are alergeni configurați (`fara_restrictii`).
 */
export function AllergenStatusBadge({ evaluation }: { evaluation: AllergenEvaluation }) {
  if (evaluation.status === "fara_restrictii" || evaluation.status === "compatibil") return null;
  if (evaluation.status === "alergen") {
    const first = evaluation.matches[0];
    const extra = evaluation.matches.length > 1 ? ` +${evaluation.matches.length - 1}` : "";
    return (
      <Badge tone="accent">
        <AlertTriangle size={12} aria-hidden />
        {first ? `${ALLERGEN_LABELS_RO[first.allergen]} · ${first.profileName}${extra}` : "Alergen"}
      </Badge>
    );
  }
  return (
    <Badge tone="warn">
      Neverificat alergeni
    </Badge>
  );
}

/** Banner complet pentru fișa rețetei, cu nota de verificare a etichetei fizice. */
export function AllergenBanner({ evaluation }: { evaluation: AllergenEvaluation }) {
  if (evaluation.status === "fara_restrictii") return null;

  if (evaluation.status === "alergen") {
    const details = evaluation.matches.map((m) => `${ALLERGEN_LABELS_RO[m.allergen]} (${m.profileName})`).join(", ");
    return (
      <div role="alert" className="mb-4 rounded-2xl bg-accent-soft px-4 py-3 text-sm text-accent">
        <p className="flex items-center gap-2 font-semibold">
          <AlertTriangle size={18} aria-hidden />
          Atenție la alergenii familiei: {details}
        </p>
        <p className="mt-1 text-xs">
          Verifică întotdeauna eticheta fizică a produselor, inclusiv pentru urme sau contaminare încrucișată.
        </p>
      </div>
    );
  }

  if (evaluation.status === "neverificat") {
    return (
      <div role="note" className="mb-4 rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">
        <p className="flex items-center gap-2 font-semibold">
          <AlertTriangle size={18} aria-hidden />
          Neverificat complet pentru alergeni
        </p>
        <p className="mt-1 text-xs">
          Lipsesc date de alergeni pentru: {evaluation.unverifiedItems.slice(0, 4).join(", ")}
          {evaluation.unverifiedItems.length > 4 ? ` (+${evaluation.unverifiedItems.length - 4})` : ""}. Lipsa informațiilor nu înseamnă siguranță — verifică eticheta fizică.
        </p>
      </div>
    );
  }

  return (
    <div role="status" className="mb-4 rounded-2xl bg-surface-2 px-4 py-3 text-sm text-info">
      <p className="flex items-center gap-2 font-medium">
        <ShieldCheck size={18} aria-hidden />
        Compatibil cu alergenii familiei (conform datelor din catalog)
      </p>
      <p className="mt-1 text-xs text-ink-2">
        Verifică întotdeauna eticheta fizică a produselor pentru eventuale urme sau contaminare încrucișată.
      </p>
    </div>
  );
}
