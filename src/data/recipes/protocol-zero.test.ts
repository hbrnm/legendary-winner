import { describe, expect, it } from "vitest";
import collection from "./protocol-zero.json";

describe("Protocol Zero recipe catalog", () => {
  it("contains all 300 source recipes with unique IDs", () => {
    expect(collection.recipes).toHaveLength(300);
    expect(new Set(collection.recipes.map((recipe) => recipe.id)).size).toBe(300);
  });

  it("preserves the per-serving ingredients, method, and nutrition", () => {
    for (const recipe of collection.recipes) {
      expect(recipe.id).toMatch(/^[DPS]\d{3}$/);
      expect(recipe.name.trim()).not.toBe("");
      expect(recipe.ingredients.trim()).not.toBe("");
      expect(recipe.preparation.trim()).not.toBe("");
      expect(recipe.minutes).toBeGreaterThan(0);
      expect(recipe.kcal).toBeGreaterThan(0);
      expect(recipe.protein_g).toBeGreaterThanOrEqual(0);
      expect(recipe.carbs_g).toBeGreaterThanOrEqual(0);
      expect(recipe.fat_g).toBeGreaterThanOrEqual(0);
      expect(recipe.fiber_g).toBeGreaterThanOrEqual(0);
    }
  });

  it("keeps all three meal groups from the source file", () => {
    expect(new Set(collection.recipes.map((recipe) => recipe.meal))).toEqual(
      new Set(["Dimineață", "Prânz", "Seară"]),
    );
  });
});

import { PRODUCT_SEEDS } from "../products";
import { PROTOCOL_ZERO_RECIPE_SEEDS } from "./index";
import { isUnitCode } from "@/lib/domain/units";

describe("Protocol Zero pantry integration", () => {
  const productIds = new Set(PRODUCT_SEEDS.map((product) => product.id));

  it("imports all 300 recipes into the shared recipe model", () => {
    expect(PROTOCOL_ZERO_RECIPE_SEEDS).toHaveLength(300);
    expect(new Set(PROTOCOL_ZERO_RECIPE_SEEDS.map((recipe) => recipe.id)).size).toBe(300);
    expect(PROTOCOL_ZERO_RECIPE_SEEDS.every((recipe) => /^protocol-zero-[a-z0-9-]+$/.test(recipe.id))).toBe(true);
  });

  it("links every structured ingredient to an existing catalog product", () => {
    for (const recipe of PROTOCOL_ZERO_RECIPE_SEEDS) {
      expect(recipe.ingredients.length, recipe.id).toBeGreaterThanOrEqual(2);
      for (const ingredient of recipe.ingredients) {
        expect(productIds.has(ingredient.p), `${recipe.id}: ${ingredient.p}`).toBe(true);
        if (ingredient.q == null) expect(ingredient.u, recipe.id).toBeNull();
        else {
          expect(ingredient.q, recipe.id).toBeGreaterThan(0);
          expect(isUnitCode(ingredient.u), `${recipe.id}: ${ingredient.u}`).toBe(true);
        }
      }
    }
  });
});
