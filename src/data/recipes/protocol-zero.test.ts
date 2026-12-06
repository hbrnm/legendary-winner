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
