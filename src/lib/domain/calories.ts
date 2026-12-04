import { mealForHour, scaleNutrition, type NutritionValues } from "./recipes";
import { normalize } from "./search";
import type { MealSlot } from "./types";
import { convertForProduct } from "./units";

export type CalorieGoalType = "slabit" | "mentinere" | "crestere";
export type CalorieSex = "f" | "m";
export type CalorieActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";

export interface CalorieProfile {
  goal_type: CalorieGoalType;
  sex: CalorieSex;
  age: number;
  weight_kg: number;
  height_cm: number;
  activity: CalorieActivityLevel;
}

export interface CalorieGoal {
  kcal: number | null;
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
}

export interface CaloriePreferences {
  user_id: string;
  goal?: CalorieGoal | null;
  profile?: CalorieProfile | null;
}

export const GOAL_TYPE_OPTIONS: readonly { value: CalorieGoalType; label: string; deltaKcal: number }[] = [
  { value: "slabit", label: "Slăbire", deltaKcal: -450 },
  { value: "mentinere", label: "Menținere", deltaKcal: 0 },
  { value: "crestere", label: "Creștere în greutate", deltaKcal: 300 },
];

export const ACTIVITY_LEVEL_OPTIONS: readonly { value: CalorieActivityLevel; label: string; factor: number }[] = [
  { value: "sedentary", label: "Sedentar (birou, puțină mișcare)", factor: 1.2 },
  { value: "light", label: "Ușor activ (1–3 zile / săpt.)", factor: 1.375 },
  { value: "moderate", label: "Moderat activ (3–5 zile / săpt.)", factor: 1.55 },
  { value: "active", label: "Activ (6–7 zile / săpt.)", factor: 1.725 },
  { value: "very_active", label: "Foarte activ (sport intens / muncă fizică)", factor: 1.9 },
];

export const MEAL_SLOTS: readonly { slot: MealSlot; label: string }[] = [
  { slot: "mic_dejun", label: "Mic dejun" },
  { slot: "pranz", label: "Prânz" },
  { slot: "cina", label: "Cină" },
  { slot: "gustare", label: "Gustări" },
];

export function defaultMealForDate(date: Date): MealSlot {
  return mealForHour(date.getHours());
}

export interface ProductNutritionLabel {
  user_id: string;
  product_id: string;
  basis: "g" | "ml";
  preparation: "raw" | "cooked" | "as_sold";
  values: NutritionValues;
  open_food_facts_code?: string;
}

export interface ProductNutritionSuggestion {
  code: string;
  name: string;
  brand: string;
  quantity: string;
  nutrition: { basis: ProductNutritionLabel["basis"]; values: NutritionValues } | null;
}

export type FoodUnit = "g" | "ml" | "buc";

export interface FoodCalorieSnapshot {
  name: string;
  per_100: NutritionValues | null;
  basis: "g" | "ml";
  piece_grams?: number | null;
  grams_per_ml?: number | null;
  quantity: number;
  unit: FoodUnit;
  source?: string;
  open_food_facts_code?: string;
  product_id?: string;
}

export interface CalorieSnapshot {
  name: string;
  per_serving: NutritionValues | null;
  source: "declared" | "estimated";
  incomplete: boolean;
}

export interface CalorieEntry {
  id: string;
  user_id: string;
  date: string;
  meal?: MealSlot | null;
  logged_at?: string | null;
  recipe: CalorieSnapshot | null;
  food?: FoodCalorieSnapshot | null;
  label?: string | null;
  servings: number;
  manual_kcal: number | null;
}

export const kcalFormat = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 2 });
export const macroFormat = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 1 });

export function foodUnitsFor(food: Pick<FoodCalorieSnapshot, "basis" | "piece_grams" | "grams_per_ml">): FoodUnit[] {
  const units: FoodUnit[] = [food.basis];
  if (food.grams_per_ml && food.grams_per_ml > 0) {
    units.push(food.basis === "g" ? "ml" : "g");
  }
  if (food.piece_grams && food.piece_grams > 0 && (food.basis === "g" || (food.grams_per_ml && food.grams_per_ml > 0))) {
    units.push("buc");
  }
  return units;
}

export function foodNutrition(food: FoodCalorieSnapshot): NutritionValues | null {
  if (!food.per_100 || !Number.isFinite(food.quantity) || food.quantity <= 0) return null;
  const amount = convertForProduct(food.quantity, food.unit, food.basis, {
    piece_grams: food.piece_grams,
    grams_per_ml: food.grams_per_ml,
  });
  if (amount == null || !Number.isFinite(amount)) return null;
  return scaleNutrition(food.per_100, amount / 100);
}

export function entryNutrition(entry: CalorieEntry): NutritionValues | null {
  if (entry.manual_kcal != null) return null;
  if (entry.food) return foodNutrition(entry.food);
  return entry.recipe?.per_serving ? scaleNutrition(entry.recipe.per_serving, entry.servings) : null;
}

export function entryEnergy(entry: CalorieEntry): number | null {
  if (entry.manual_kcal != null) return entry.manual_kcal;
  if (entry.food) return foodNutrition(entry.food)?.kcal ?? null;
  return entry.recipe?.per_serving ? entry.recipe.per_serving.kcal * entry.servings : null;
}

export function entryIncomplete(entry: CalorieEntry): boolean {
  return entryEnergy(entry) == null || (entry.manual_kcal == null && entry.recipe?.incomplete === true);
}

/** Formatează macronutrienții prescurtat pentru intrări (P · C · G = Proteine · Carbohidrați · Grăsimi). */
export function formatMacros(values: Pick<NutritionValues, "protein_g" | "carbs_g" | "fat_g">): string {
  return `P ${macroFormat.format(values.protein_g)} g · C ${macroFormat.format(values.carbs_g)} g · G ${macroFormat.format(values.fat_g)} g`;
}

/** Formatează macronutrienții cu cuvinte întregi pentru totalul zilei. */
export function formatDailyMacros(values: Pick<NutritionValues, "protein_g" | "carbs_g" | "fat_g">): string {
  return `Proteine ${macroFormat.format(values.protein_g)} g · Carbohidrați ${macroFormat.format(values.carbs_g)} g · Grăsimi ${macroFormat.format(values.fat_g)} g`;
}

export function dailyTotals(entries: readonly CalorieEntry[]): {
  kcal: number | null;
  macros: Pick<NutritionValues, "protein_g" | "carbs_g" | "fat_g"> | null;
  incomplete: boolean;
} {
  let kcalCount = 0;
  let kcalSum = 0;
  let macroCount = 0;
  let protein_g = 0;
  let carbs_g = 0;
  let fat_g = 0;
  let incomplete = false;

  for (const entry of entries) {
    const energy = entryEnergy(entry);
    if (energy != null) {
      kcalSum += energy;
      kcalCount++;
    }
    if (entryIncomplete(entry)) incomplete = true;
    const n = entryNutrition(entry);
    if (n) {
      protein_g += n.protein_g;
      carbs_g += n.carbs_g;
      fat_g += n.fat_g;
      macroCount++;
    }
  }

  return {
    kcal: kcalCount === 0 ? null : kcalSum,
    macros: macroCount === 0 ? null : { protein_g, carbs_g, fat_g },
    incomplete,
  };
}

export function macrosSummary(entries: CalorieEntry[]): string | null {
  const { macros } = dailyTotals(entries);
  return macros ? formatDailyMacros(macros) : null;
}

export function goalProgress(consumed: number, target: number): { pct: number; remaining: number; over: boolean } {
  const remaining = target - consumed;
  return {
    pct: target > 0 ? Math.min(100, Math.round((consumed / target) * 100)) : 0,
    remaining,
    over: consumed > target,
  };
}

/**
 * Alege întâi alimentele și rețetele folosite frecvent, apoi pe cele folosite
 * recent. Dă prioritate intrărilor cu aceeași alegere pe mai multe zile, astfel
 * încât „Adăugate recent” să devină util ca scurtătură personală, nu doar istoric.
 */
export function recentFoodChoices(entries: readonly CalorieEntry[], limit = 8): CalorieEntry[] {
  const sorted = [...entries].sort((a, b) => (b.logged_at ?? b.date).localeCompare(a.logged_at ?? a.date));
  const keyOf = (entry: CalorieEntry): string | null => {
    if (entry.food) return `food:${entry.food.product_id ?? entry.food.open_food_facts_code ?? normalize(entry.food.name)}`;
    if (entry.recipe) return `recipe:${normalize(entry.recipe.name)}`;
    if (entry.label?.trim()) return `manual:${normalize(entry.label)}`;
    return null;
  };
  const frequency = new Map<string, number>();
  for (const entry of sorted) {
    const key = keyOf(entry);
    if (key) frequency.set(key, (frequency.get(key) ?? 0) + 1);
  }

  const seen = new Set<string>();
  const picked: CalorieEntry[] = [];
  for (const entry of sorted) {
    const key = keyOf(entry);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    picked.push(entry);
  }
  return picked
    .sort((a, b) => {
      const aFrequency = frequency.get(keyOf(a)!) ?? 0;
      const bFrequency = frequency.get(keyOf(b)!) ?? 0;
      return bFrequency - aFrequency || (b.logged_at ?? b.date).localeCompare(a.logged_at ?? a.date);
    })
    .slice(0, limit);
}

export function formatFoodQuantity(food: Pick<FoodCalorieSnapshot, "quantity" | "unit">): string {
  return `${kcalFormat.format(food.quantity)} ${food.unit}`;
}

export function energySummary(entries: CalorieEntry[]): string {
  if (entries.length === 0) return "0 kcal";
  const { kcal, incomplete } = dailyTotals(entries);
  if (kcal == null) return "Calorii necunoscute";
  return `${kcalFormat.format(kcal)} kcal${incomplete ? " · Total incomplet" : ""}`;
}

/**
 * Estimează necesarul caloric zilnic (Mifflin-St Jeor + nivel de activitate + scop)
 * și o distribuție orientativă de macronutrienți.
 */
export function calculateDailyCalorieGoal(
  profile: CalorieProfile,
): { bmr: number; tdee: number; goal: CalorieGoal } | null {
  const { age, weight_kg, height_cm, sex, activity, goal_type } = profile;
  if (
    !Number.isFinite(age) || age < 14 || age > 100 ||
    !Number.isFinite(weight_kg) || weight_kg < 30 || weight_kg > 300 ||
    !Number.isFinite(height_cm) || height_cm < 120 || height_cm > 240
  ) {
    return null;
  }

  const activityOpt = ACTIVITY_LEVEL_OPTIONS.find((a) => a.value === activity);
  const goalOpt = GOAL_TYPE_OPTIONS.find((g) => g.value === goal_type);
  if (!activityOpt || !goalOpt) return null;

  const bmr = 10 * weight_kg + 6.25 * height_cm - 5 * age + (sex === "m" ? 5 : -161);
  const tdee = Math.round(bmr * activityOpt.factor);
  const minKcal = sex === "m" ? 1500 : 1200;
  const kcal = Math.max(minKcal, Math.round((tdee + goalOpt.deltaKcal) / 50) * 50);

  const proteinPerKg = goal_type === "mentinere" ? 1.4 : 1.8;
  const maxProteinG = Math.floor((kcal * 0.45) / 4);
  const protein_g = Math.min(maxProteinG, Math.round((weight_kg * proteinPerKg) / 5) * 5);
  const fat_g = Math.round(((kcal * 0.25) / 9) / 5) * 5;
  const carbs_g = Math.max(0, Math.round(((kcal - protein_g * 4 - fat_g * 9) / 4) / 5) * 5);

  return {
    bmr: Math.round(bmr),
    tdee,
    goal: { kcal, protein_g, carbs_g, fat_g },
  };
}
