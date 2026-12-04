import { describe, expect, it } from "vitest";
import {
  calculateDailyCalorieGoal,
  defaultMealForDate,
  energySummary,
  entryEnergy,
  entryIncomplete,
  entryNutrition,
  foodUnitsFor,
  formatMacros,
  goalProgress,
  macrosSummary,
  recentFoodChoices,
  type CalorieEntry,
  type FoodCalorieSnapshot,
} from "./calories";

const baseRecipe = {
  name: "Omletă cu spanac",
  per_serving: { kcal: 365, protein_g: 22, carbs_g: 4, fat_g: 28 },
  source: "declared" as const,
  incomplete: false,
};

const baseFood: FoodCalorieSnapshot = {
  name: "Ouă",
  per_100: { kcal: 143, protein_g: 12.6, carbs_g: 0.7, fat_g: 9.5 },
  basis: "g",
  piece_grams: 55,
  grams_per_ml: null,
  quantity: 2,
  unit: "buc",
  source: "CIQUAL",
};

function entry(patch: Partial<CalorieEntry> = {}): CalorieEntry {
  return {
    id: "e1",
    user_id: "u1",
    date: "2026-03-08",
    recipe: baseRecipe,
    servings: 1,
    manual_kcal: null,
    ...patch,
  };
}

describe("calorii și rezumatul zilnic", () => {
  it("calculează energia pentru porții fracționare, valori manuale și rețete fără date", () => {
    expect(entryEnergy(entry({ servings: 0.5 }))).toBe(182.5);
    expect(entryEnergy(entry({ manual_kcal: 240, servings: 3 }))).toBe(240);
    expect(entryEnergy(entry({ recipe: { ...baseRecipe, per_serving: null } }))).toBeNull();
  });

  it("identifică intrările incomplete sau necunoscute", () => {
    expect(entryIncomplete(entry())).toBe(false);
    expect(entryIncomplete(entry({ recipe: { ...baseRecipe, incomplete: true } }))).toBe(true);
    expect(entryIncomplete(entry({ recipe: { ...baseRecipe, per_serving: null }, manual_kcal: 150 }))).toBe(false);
    expect(entryIncomplete(entry({ recipe: { ...baseRecipe, per_serving: null } }))).toBe(true);
  });

  it("formatează rezumatul zilnic pentru gol, necunoscut, complet și parțial", () => {
    expect(energySummary([])).toBe("0 kcal");
    expect(energySummary([entry({ recipe: { ...baseRecipe, per_serving: null } })])).toBe("Calorii necunoscute");
    expect(energySummary([entry({ servings: 0.5 }), entry({ id: "e2", recipe: null, manual_kcal: 100 })])).toBe("282,5 kcal");
    expect(energySummary([
      entry({ servings: 0.5 }),
      entry({ id: "e2", recipe: { ...baseRecipe, per_serving: null, incomplete: true } }),
    ])).toBe("182,5 kcal · Total incomplet");
  });

  it("calculează energia și macronutrienții pentru alimente în g, ml și bucăți", () => {
    expect(foodUnitsFor(baseFood)).toEqual(["g", "buc"]);
    expect(foodUnitsFor({ basis: "ml", piece_grams: null, grams_per_ml: 1.03 })).toEqual(["ml", "g"]);

    const eggEntry = entry({ recipe: null, food: baseFood });
    expect(entryEnergy(eggEntry)).toBeCloseTo(157.3);
    expect(entryNutrition(eggEntry)?.protein_g).toBeCloseTo(13.86);
    expect(entryIncomplete(eggEntry)).toBe(false);

    const unknownFood = entry({ recipe: null, food: { ...baseFood, per_100: null } });
    expect(entryEnergy(unknownFood)).toBeNull();
    expect(entryIncomplete(unknownFood)).toBe(true);
  });

  it("formatează macronutrienții prescurtat pe intrări (P/C/G) și integral pe totalul zilei", () => {
    expect(formatMacros({ protein_g: 20, carbs_g: 2, fat_g: 22 })).toBe("P 20 g · C 2 g · G 22 g");
    expect(macrosSummary([])).toBeNull();
    expect(macrosSummary([entry({ recipe: null, manual_kcal: 200 })])).toBeNull();
    expect(macrosSummary([
      entry({ servings: 0.5 }),
      entry({ id: "e2", recipe: null, food: baseFood }),
      entry({ id: "e3", recipe: null, manual_kcal: 100 }),
    ])).toBe("Proteine 24,9 g · Carbohidrați 2,8 g · Grăsimi 24,5 g");
  });

  it("calculează progresul obiectivului, masa propusă și alimentele recente fără dubluri", () => {
    expect(goalProgress(1500, 2000)).toEqual({ pct: 75, remaining: 500, over: false });
    expect(goalProgress(2300, 2000)).toEqual({ pct: 100, remaining: -300, over: true });

    expect(defaultMealForDate(new Date("2026-03-08T08:30:00"))).toBe("mic_dejun");
    expect(defaultMealForDate(new Date("2026-03-08T13:00:00"))).toBe("pranz");
    expect(defaultMealForDate(new Date("2026-03-08T16:30:00"))).toBe("gustare");
    expect(defaultMealForDate(new Date("2026-03-08T20:00:00"))).toBe("cina");

    const recents = recentFoodChoices([
      entry({ id: "1", recipe: null, food: baseFood, date: "2026-03-06", logged_at: "2026-03-06T08:00:00Z" }),
      entry({ id: "2", recipe: null, manual_kcal: 90, date: "2026-03-07", logged_at: "2026-03-07T09:00:00Z" }),
      entry({ id: "3", recipe: null, food: { ...baseFood, quantity: 3 }, date: "2026-03-08", logged_at: "2026-03-08T08:00:00Z" }),
      entry({ id: "4", recipe: null, manual_kcal: 45, label: "Cafea", date: "2026-03-07", logged_at: "2026-03-07T10:00:00Z" }),
    ]);
    expect(recents.map((item) => item.id)).toEqual(["3", "4"]);
  });

  it("prioritizează alimentele folosite frecvent, apoi ordonează după cea mai recentă utilizare", () => {
    const frequent = (id: string, date: string) => entry({
      id,
      date,
      logged_at: `${date}T08:00:00Z`,
      recipe: null,
      food: { ...baseFood, name: "Iaurt", product_id: "yogurt-1" },
    });
    const recent = entry({
      id: "latest",
      date: "2026-03-08",
      logged_at: "2026-03-08T12:00:00Z",
      recipe: null,
      food: { ...baseFood, name: "Măr", product_id: "apple-1" },
    });
    expect(recentFoodChoices([
      frequent("y1", "2026-03-06"),
      frequent("y2", "2026-03-07"),
      recent,
    ]).map((item) => item.id)).toEqual(["y2", "latest"]);
  });

  it("estimează aportul caloric și macronutrienții în funcție de scop și respectă pragurile de siguranță", () => {
    const maintenance = calculateDailyCalorieGoal({
      goal_type: "mentinere",
      sex: "m",
      age: 32,
      weight_kg: 78,
      height_cm: 178,
      activity: "moderate",
    });
    expect(maintenance).not.toBeNull();
    // BMR = 10*78 + 6.25*178 - 5*32 + 5 = 780 + 1112.5 - 160 + 5 = 1737.5 -> TDEE = 2693 -> rounded 2700
    expect(maintenance!.bmr).toBe(1738);
    expect(maintenance!.tdee).toBe(2693);
    expect(maintenance!.goal.kcal).toBe(2700);
    expect(maintenance!.goal.protein_g).toBe(110);

    const cut = calculateDailyCalorieGoal({
      goal_type: "slabit",
      sex: "f",
      age: 35,
      weight_kg: 45,
      height_cm: 155,
      activity: "sedentary",
    });
    expect(cut).not.toBeNull();
    // TDEE is ~1279, -450 would be 829, clamped to female safe minimum 1200
    expect(cut!.goal.kcal).toBe(1200);

    const invalid = calculateDailyCalorieGoal({
      goal_type: "crestere",
      sex: "m",
      age: 10,
      weight_kg: 70,
      height_cm: 175,
      activity: "active",
    });
    expect(invalid).toBeNull();
  });
});
