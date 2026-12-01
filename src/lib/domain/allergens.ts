import type { Allergen, FamilyProfile, Product } from "./types";

export const ALLERGEN_IDS: readonly Allergen[] = [
  "gluten",
  "crustacee",
  "oua",
  "peste",
  "arahide",
  "soia",
  "lapte",
  "fructe_coaja",
  "telina",
  "mustar",
  "susan",
  "sulfiti",
  "lupin",
  "moluste",
] as const;

export const ALLERGEN_LABELS_RO: Record<Allergen, string> = {
  gluten: "Gluten",
  crustacee: "Crustacee",
  oua: "Ouă",
  peste: "Pește",
  arahide: "Arahide",
  soia: "Soia",
  lapte: "Lapte",
  fructe_coaja: "Fructe cu coajă",
  telina: "Țelină",
  mustar: "Muștar",
  susan: "Susan",
  sulfiti: "Sulfiți",
  lupin: "Lupin",
  moluste: "Moluște",
};

export type AllergenSafetyStatus = "fara_restrictii" | "alergen" | "neverificat" | "compatibil";

export interface AllergenMatch {
  profileId: string;
  profileName: string;
  allergen: Allergen;
}

export interface AllergenEvaluation {
  status: AllergenSafetyStatus;
  matches: AllergenMatch[];
  unverifiedItems: string[];
}

type ProfileAllergens = Pick<FamilyProfile, "id" | "name" | "allergens">;

export function hasHouseholdAllergens(profiles?: Pick<FamilyProfile, "allergens">[] | null): boolean {
  return Array.isArray(profiles) && profiles.some((p) => (p.allergens?.length ?? 0) > 0);
}

function matchAllergens(allergens: readonly Allergen[], profiles: ProfileAllergens[]): AllergenMatch[] {
  if (!allergens.length) return [];
  const matches: AllergenMatch[] = [];
  for (const profile of profiles) {
    for (const allergen of profile.allergens) {
      if (allergens.includes(allergen)) {
        matches.push({ profileId: profile.id, profileName: profile.name, allergen });
      }
    }
  }
  return matches;
}

/**
 * Evaluează siguranța unui produs (din listă sau cămară) față de alergenii familiei.
 * Regula: lipsa unui produs legat din catalog înseamnă „neverificat”, niciodată „compatibil”.
 */
export function evaluateProductAllergens(
  product: Pick<Product, "allergens"> | null | undefined,
  itemName: string,
  profiles?: ProfileAllergens[] | null,
): AllergenEvaluation {
  if (!profiles || !hasHouseholdAllergens(profiles)) {
    return { status: "fara_restrictii", matches: [], unverifiedItems: [] };
  }
  if (!product) {
    return { status: "neverificat", matches: [], unverifiedItems: [itemName] };
  }
  const matches = matchAllergens(product.allergens ?? [], profiles);
  if (matches.length > 0) {
    return { status: "alergen", matches, unverifiedItems: [] };
  }
  return { status: "compatibil", matches: [], unverifiedItems: [] };
}

/**
 * Evaluează o rețetă față de alergenii familiei, verificând toate ingredientele.
 * Dacă cel puțin un ingredient conține un alergen al familiei -> „alergen”.
 * Dacă nu s-au găsit alergeni dar există ingrediente fără produs în catalog -> „neverificat”.
 */
export function evaluateRecipeAllergens(
  ingredients: { product_id: string | null; display_name?: string | null; name?: string | null }[],
  products: ReadonlyMap<string, Pick<Product, "allergens">>,
  profiles?: ProfileAllergens[] | null,
): AllergenEvaluation {
  if (!profiles || !hasHouseholdAllergens(profiles)) {
    return { status: "fara_restrictii", matches: [], unverifiedItems: [] };
  }
  const seen = new Set<string>();
  const matches: AllergenMatch[] = [];
  const unverifiedItems: string[] = [];

  for (const ing of ingredients) {
    const product = ing.product_id ? products.get(ing.product_id) : undefined;
    if (!product) {
      unverifiedItems.push(ing.display_name ?? ing.name ?? "Ingredient neverificat");
      continue;
    }
    for (const m of matchAllergens(product.allergens ?? [], profiles)) {
      const key = `${m.profileId}:${m.allergen}`;
      if (!seen.has(key)) {
        seen.add(key);
        matches.push(m);
      }
    }
  }

  if (matches.length > 0) {
    return { status: "alergen", matches, unverifiedItems };
  }
  if (unverifiedItems.length > 0) {
    return { status: "neverificat", matches: [], unverifiedItems };
  }
  return { status: "compatibil", matches: [], unverifiedItems: [] };
}
