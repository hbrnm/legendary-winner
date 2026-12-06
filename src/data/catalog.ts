import type {
  PantryLocation,
  Product,
  ProductAlias,
  ProductCategory,
  Recipe,
  RecipeIngredient,
  RecipeStep,
  Retailer,
} from "@/lib/domain/types";
import { CATEGORY_SEEDS } from "./categories";
import { PRODUCT_SEEDS } from "./products";
import { RECIPE_SEEDS, PROTOCOL_ZERO_RECIPE_SEEDS } from "./recipes";
import { RETAILER_SEEDS } from "./retailers";
import { PANTRY_LOCATION_SEEDS } from "./pantry-locations";
import { RECIPE_PHOTOS, recipePhotoUrl } from "./recipe-photos";

/**
 * Versiunea logică a seed-ului local. Se incrementează când se schimbă
 * structura catalogului, inclusiv când se adaugă rețete noi.
 */
export const CATALOG_VERSION = "2026-12-06T12:00:00.000Z";

// Timestamp-ul rândurilor de catalog rămâne sincronizat cu supabase/seed.sql;
// versiunea logică de mai sus poate avansa fără să regenereze seed-ul SQL.
const CATALOG_DATA_TIMESTAMP = "2026-12-06T00:00:00.000Z";
const meta = { household_id: null, created_at: CATALOG_DATA_TIMESTAMP, updated_at: CATALOG_DATA_TIMESTAMP, deleted_at: null };

export interface Catalog {
  product_categories: ProductCategory[];
  products: Product[];
  product_aliases: ProductAlias[];
  retailers: Retailer[];
  pantry_locations: PantryLocation[];
  recipes: Recipe[];
  recipe_ingredients: RecipeIngredient[];
  recipe_steps: RecipeStep[];
}

export function buildCatalog(): Catalog {
  const allRecipeSeeds = [...RECIPE_SEEDS, ...PROTOCOL_ZERO_RECIPE_SEEDS];
  const photos = new Map(RECIPE_PHOTOS.map((p) => [p.recipe_id, recipePhotoUrl(p)]));
  return {
    product_categories: CATEGORY_SEEDS.map((c, i) => ({ ...meta, id: c.id, name: c.name, icon: c.icon, sort_order: (i + 1) * 10, is_food: c.is_food })),
    products: PRODUCT_SEEDS.map((p) => ({
      ...meta,
      id: p.id,
      name: p.name,
      category_id: p.category,
      subcategory: p.sub ?? null,
      default_unit: p.unit,
      brand_id: null,
      ean: null,
      season_months: p.season ?? [],
      is_traditional: p.traditional ?? false,
      is_market_typical: p.market ?? false,
      allergens: p.allergens ?? [],
      piece_grams: p.piece_g ?? null,
      grams_per_ml: p.g_per_ml ?? null,
    })),
    product_aliases: PRODUCT_SEEDS.flatMap((p) =>
      (p.aliases ?? []).map((alias, i) => ({ ...meta, id: `${p.id}:a${i + 1}`, product_id: p.id, alias })),
    ),
    retailers: RETAILER_SEEDS.map((r) => ({ ...meta, id: r.id, name: r.name, kind: r.kind, details: null })),
    pantry_locations: PANTRY_LOCATION_SEEDS.map((l, i) => ({ ...meta, id: l.id, name: l.name, sort_order: (i + 1) * 10 })),
    recipes: allRecipeSeeds.map((r) => ({
      ...meta,
      id: r.id,
      name: r.name,
      description: r.description,
      categories: r.categories,
      cuisine: r.cuisine,
      servings: r.servings,
      prep_minutes: r.prep,
      cook_minutes: r.cook,
      difficulty: r.difficulty,
      image_url: photos.get(r.id) ?? null,
      nutrition: r.nutrition ?? null,
    })),
    recipe_ingredients: allRecipeSeeds.flatMap((r) =>
      r.ingredients.map((ing, i) => ({
        ...meta,
        id: `${r.id}:i${i + 1}`,
        recipe_id: r.id,
        product_id: ing.p,
        quantity: ing.q,
        unit: ing.q == null ? null : ing.u,
        note: ing.note ?? null,
        optional: ing.opt ?? false,
        sort_order: i,
      })),
    ),
    recipe_steps: allRecipeSeeds.flatMap((r) => r.steps.map((text, i) => ({ ...meta, id: `${r.id}:s${i + 1}`, recipe_id: r.id, position: i, text }))),
  };
}
