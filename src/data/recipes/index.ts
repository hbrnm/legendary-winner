import type { ProductSeed, RecipeSeed } from "../seed-types";
import type { UnitCode } from "@/lib/domain/types";
import collection from "./meal-catalog.json";
import protocolZero from "./protocol-zero.json";

// Catalogul principal de rețete.
export const RECIPE_SEEDS = collection.recipes as RecipeSeed[];
export const MEAL_INGREDIENT_PRODUCTS = collection.products as ProductSeed[];

// Cele 300 de rețete Protocol Zero folosesc același model de rețetă și aceleași produse ca restul aplicației.
export const PROTOCOL_ZERO_RECIPE_SEEDS: RecipeSeed[] = protocolZero.recipes.map((recipe) => ({
  id: recipe.catalog_recipe_id,
  name: recipe.name,
  description: ["Protocol Zero", recipe.family, recipe.protocol_note].filter(Boolean).join(" · "),
  categories: [recipe.meal === "Dimineață" ? "mic_dejun" : recipe.meal === "Prânz" ? "pranz" : recipe.meal === "Seară" ? "cina" : "gustari", ...(recipe.meal_prep ? ["meal_prep" as const] : [])],
  cuisine: "internationala",
  servings: 1,
  prep: recipe.minutes,
  cook: 0,
  difficulty: "usor",
  nutrition: { kcal: recipe.kcal, protein_g: recipe.protein_g, carbs_g: recipe.carbs_g, fat_g: recipe.fat_g, fiber_g: recipe.fiber_g },
  ingredients: recipe.ingredient_items.map((ingredient) => ({ p: ingredient.p, q: ingredient.q, u: ingredient.u as UnitCode | null, note: ingredient.note, opt: ingredient.opt })),
  steps: [recipe.preparation],
}));
