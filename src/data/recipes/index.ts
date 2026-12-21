import type { ProductSeed, RecipeSeed } from "../seed-types";
import collection from "./meal-catalog.json";

// Catalogul principal de rețete.
export const RECIPE_SEEDS = collection.recipes as RecipeSeed[];
export const MEAL_INGREDIENT_PRODUCTS = collection.products as ProductSeed[];
