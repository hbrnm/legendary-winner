// Rețeta citită de Gemini din fotografii direct ca JSON, după o schemă.
// Modelul doar transcrie ce apare în poze (ingrediente, pași, titlu, porții,
// timpi), păstrând limba originală; traducerea în română și potrivirea cu
// catalogul le face aplicația după. Fără Deno și fără „@/”: îl folosesc și
// funcția Edge `read-recipe`, și testele.

import type { RecipeDraft } from "./recipe-import";

export interface RecipePhotoJson {
  /** Fotografiile nu sunt o rețetă sau nu se pot citi clar; atunci restul e gol. */
  error: string | null;
  name: string | null;
  description: string | null;
  servings: number | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
  ingredients: string[];
  steps: string[];
}

// Aceleași limite ca la ciorna rețetei (src/lib/domain/recipe-import.ts) și traducere.
export const RECIPE_PHOTO_LIMITS = {
  maxName: 120,
  maxDescription: 1000,
  maxIngredient: 200,
  maxIngredients: 100,
  maxStep: 1500,
  maxSteps: 60,
};

function clip(s: string, max: number): string {
  return s.length <= max ? s : s.slice(0, max - 1).trimEnd() + "…";
}

function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  return s ? clip(s, max) : null;
}

function cleanInt(v: unknown, min: number, max: number): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  const n = Math.round(v);
  return n >= min && n <= max ? n : null;
}

function cleanList(v: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    const s = cleanText(item, maxLen);
    if (s) out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

/** Răspunsul modelului, verificat și curățat; null dacă nu are forma cerută. */
export function readRecipePhotoJson(value: unknown, limits = RECIPE_PHOTO_LIMITS): RecipePhotoJson | null {
  const v = value as Record<string, unknown> | null;
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  if (!Array.isArray(v.ingredients) || !Array.isArray(v.steps)) return null;
  return {
    error: cleanText(v.error, 300),
    name: cleanText(v.name, limits.maxName),
    description: cleanText(v.description, limits.maxDescription),
    servings: cleanInt(v.servings, 1, 50),
    prep_minutes: cleanInt(v.prep_minutes, 0, 2880),
    cook_minutes: cleanInt(v.cook_minutes, 0, 2880),
    ingredients: cleanList(v.ingredients, limits.maxIngredients, limits.maxIngredient),
    steps: cleanList(v.steps, limits.maxSteps, limits.maxStep),
  };
}

/**
 * Ciorna rețetei din JSON-ul citit din fotografii; null dacă modelul a raportat
 * o eroare sau nu a găsit cel puțin numele și un ingredient ori un pas.
 */
export function draftFromRecipePhoto(r: RecipePhotoJson): RecipeDraft | null {
  if (r.error) return null;
  if (r.ingredients.length === 0 && r.steps.length === 0) return null;
  const name = r.name ?? "Rețetă din fotografie";
  return {
    name,
    description: r.description ?? "",
    servings: r.servings,
    prep_minutes: r.prep_minutes,
    cook_minutes: r.cook_minutes,
    ingredients: r.ingredients,
    steps: r.steps,
    source_url: null,
  };
}
