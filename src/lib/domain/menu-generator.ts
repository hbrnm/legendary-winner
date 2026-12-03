import { createAiProposal, type AiProposal } from "./ai-governance";
import { evaluateRecipeAllergens, hasHouseholdAllergens, type AllergenEvaluation } from "./allergens";
import { roundMoney, sumMoney } from "./money";
import { cookingPriorities, livePantry } from "./pantry";
import type { PriceIndex } from "./pricing";
import { recipeCost } from "./recipes";
import type {
  FamilyProfile,
  ISODate,
  MealPlanItem,
  MealSlot,
  PantryItem,
  Product,
  Recipe,
  RecipeIngredient,
} from "./types";

export interface GeneratedMenuItem {
  date: ISODate;
  slot: MealSlot;
  recipe_id: string;
  recipe_name: string;
  servings: number;
  reason: string;
  estimated_cost: number | null;
  allergen_status: AllergenEvaluation["status"];
}

export interface GenerateMenuInput {
  days: ISODate[];
  slots?: MealSlot[];
  recipes: Recipe[];
  ingredients: RecipeIngredient[];
  products: ReadonlyMap<string, Product>;
  pantry: PantryItem[];
  familyProfiles?: FamilyProfile[];
  prices: PriceIndex;
  favorites?: ReadonlySet<string>;
  existingMeals?: MealPlanItem[];
  servings?: number;
  today: ISODate;
  weeklyBudgetLimit?: number | null;
}

const SLOT_CATEGORY_MATCH: Record<MealSlot, string[]> = {
  mic_dejun: ["mic_dejun", "rapide"],
  pranz: ["pranz", "supe_ciorbe", "traditionale", "carne", "peste", "vegetariene", "salate"],
  cina: ["cina", "rapide", "salate", "vegetariene", "peste"],
  gustare: ["gustari", "deserturi"],
};

/**
 * Generează local (offline-first) o propunere de meniu pe 7 zile,
 * respectând strict alergenii familiei și prioritizând expirările din cămară.
 */
export function generateWeeklyMenuProposal(input: GenerateMenuInput): AiProposal<GeneratedMenuItem[]> {
  const slots: MealSlot[] = input.slots ?? ["mic_dejun", "pranz", "cina"];
  const profiles = input.familyProfiles ?? [];
  const servings = Math.max(1, input.servings ?? (profiles.length > 0 ? profiles.length : 2));
  const priorities = cookingPriorities(input.pantry, input.today);
  const pantryProductIds = new Set(livePantry(input.pantry).flatMap((i) => (i.product_id ? [i.product_id] : [])));
  const existingKeys = new Set((input.existingMeals ?? []).filter((m) => !m.deleted_at).map((m) => `${m.date}:${m.slot}`));

  const ingByRecipe = new Map<string, RecipeIngredient[]>();
  for (const ing of input.ingredients) {
    if (ing.deleted_at) continue;
    const list = ingByRecipe.get(ing.recipe_id) ?? [];
    list.push(ing);
    ingByRecipe.set(ing.recipe_id, list);
  }

  let excludedAllergenCount = 0;
  const safeCandidates: Array<{
    recipe: Recipe;
    ings: RecipeIngredient[];
    allergenStatus: AllergenEvaluation["status"];
    baseCost: number | null;
    expiringHits: string[];
    pantryHits: number;
  }> = [];

  for (const r of input.recipes) {
    if (r.deleted_at) continue;
    const ings = ingByRecipe.get(r.id) ?? [];
    const evalAllergen = evaluateRecipeAllergens(ings, input.products, profiles);
    if (evalAllergen.status === "alergen") {
      excludedAllergenCount++;
      continue;
    }
    const expiringHits: string[] = [];
    let pantryHits = 0;
    for (const ing of ings) {
      const p = priorities.get(ing.product_id);
      if (p) expiringHits.push(p.label);
      if (pantryProductIds.has(ing.product_id)) pantryHits++;
    }
    const cost = recipeCost(r, ings, servings, input.prices);
    safeCandidates.push({
      recipe: r,
      ings,
      allergenStatus: evalAllergen.status,
      baseCost: cost.priced_count > 0 ? roundMoney(cost.total) : null,
      expiringHits,
      pantryHits,
    });
  }

  const usedCount = new Map<string, number>();
  const lastDayUsed = new Map<string, number>();
  const plan: GeneratedMenuItem[] = [];

  for (let dayIdx = 0; dayIdx < input.days.length; dayIdx++) {
    const date = input.days[dayIdx];
    for (const slot of slots) {
      if (existingKeys.has(`${date}:${slot}`)) continue;
      if (safeCandidates.length === 0) break;

      const wantedCats = SLOT_CATEGORY_MATCH[slot];
      let best: (typeof safeCandidates)[number] | null = null;
      let bestScore = -Infinity;

      for (const c of safeCandidates) {
        let score = 0;
        if (c.recipe.categories.some((cat) => wantedCats.includes(cat))) score += 25;
        if (input.favorites?.has(c.recipe.id)) score += 15;
        score += c.expiringHits.length * 40;
        score += Math.min(4, c.pantryHits) * 8;
        if (input.weeklyBudgetLimit && c.baseCost != null && c.baseCost > input.weeklyBudgetLimit / 14) {
          score -= 10;
        }
        const uses = usedCount.get(c.recipe.id) ?? 0;
        score -= uses * 35;
        const prevDay = lastDayUsed.get(c.recipe.id);
        if (prevDay != null && dayIdx - prevDay <= 1) score -= 50;

        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }

      if (!best) continue;
      usedCount.set(best.recipe.id, (usedCount.get(best.recipe.id) ?? 0) + 1);
      lastDayUsed.set(best.recipe.id, dayIdx);

      const reason =
        best.expiringHits.length > 0
          ? best.expiringHits[0]
          : best.pantryHits > 0
            ? `Folosește ${best.pantryHits} ${best.pantryHits === 1 ? "produs" : "produse"} din cămară`
            : input.favorites?.has(best.recipe.id)
              ? "Rețetă preferată"
              : "Potrivită pentru acest moment al zilei";

      plan.push({
        date,
        slot,
        recipe_id: best.recipe.id,
        recipe_name: best.recipe.name,
        servings,
        reason,
        estimated_cost: best.baseCost,
        allergen_status: best.allergenStatus,
      });
    }
  }

  const totalEstimated = roundMoney(sumMoney(plan.flatMap((p) => (p.estimated_cost != null ? [p.estimated_cost] : []))));
  const unverifiedCount = plan.filter((p) => p.allergen_status === "neverificat").length;
  const expiringUsedCount = plan.filter((p) => priorities.size > 0 && safeCandidates.find((c) => c.recipe.id === p.recipe_id)?.expiringHits.length).length;

  const sources = [
    `Rețete disponibile (${safeCandidates.length} sigure)`,
    `Cămară (${pantryProductIds.size} produse în stoc${priorities.size > 0 ? `, ${priorities.size} prioritare/expirări` : ""})`,
    hasHouseholdAllergens(profiles)
      ? `Alergeni familie (${excludedAllergenCount} rețete excluse automat)`
      : "Fără alergeni configurați în familie",
  ];
  if (totalEstimated > 0) sources.push(`Cost estimat cumulat: ~${totalEstimated} RON`);

  const possible_errors: string[] = [];
  if (unverifiedCount > 0) {
    possible_errors.push(`${unverifiedCount} mese includ ingrediente fără date de alergeni în catalog — verifică eticheta fizică.`);
  }
  if (safeCandidates.length < 7) {
    possible_errors.push("Catalogul disponibil are puține rețete compatibile; unele rețete se pot repeta.");
  }
  if (totalEstimated === 0) {
    possible_errors.push("Lipsesc prețurile pentru estimarea completă de cost.");
  }

  return createAiProposal({
    title: "Propunere meniu 7 zile",
    summary:
      plan.length === 0
        ? "Nu am găsit sloturi libere sau rețete compatibile cu restricțiile familiei."
        : `Am pregătit ${plan.length} mese pentru ${servings} ${servings === 1 ? "porție" : "porții"}${expiringUsedCount > 0 ? `, valorificând produse care expiră curând` : ""}.`,
    sources,
    confidence: unverifiedCount === 0 && safeCandidates.length >= 7 ? "ridicata" : "medie",
    uncertainty_note: "Propunere generată local din rețetele și stocul actual; o poți ajusta oricând după aplicare.",
    possible_errors,
    data: plan,
  });
}
