import { describe, expect, it } from "vitest";
import { generateWeeklyMenuProposal } from "./menu-generator";
import { pantryItem, recipe } from "@/test/factories";
import type { FamilyProfile, Product, RecipeIngredient } from "./types";

const makeIng = (recipe_id: string, product_id: string, quantity: number, unit: RecipeIngredient["unit"]): RecipeIngredient => ({
  id: `${recipe_id}:${product_id}`,
  household_id: null,
  recipe_id,
  product_id,
  quantity,
  unit,
  note: null,
  optional: false,
  sort_order: 1,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
  deleted_at: null,
});

const makeProduct = (id: string, name: string, allergens: Product["allergens"] = []): Product => ({
  id,
  household_id: null,
  name,
  category_id: "lactate",
  subcategory: null,
  default_unit: "buc",
  brand_id: null,
  ean: null,
  season_months: [],
  is_traditional: false,
  is_market_typical: false,
  allergens,
  piece_grams: null,
  grams_per_ml: null,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
  deleted_at: null,
});

describe("menu-generator", () => {
  it("exclude strict rețetele cu alergeni ai familiei și prioritizează produsele care expiră curând", () => {
    const products = new Map([
      ["lapte", makeProduct("lapte", "Lapte", ["lapte"])],
      ["oua", makeProduct("oua", "Ouă", ["oua"])],
      ["cartofi", makeProduct("cartofi", "Cartofi", [])],
    ]);

    const recipes = [
      recipe({ id: "r-lapte", name: "Griș cu lapte", categories: ["mic_dejun"] }),
      recipe({ id: "r-cartofi", name: "Cartofi copți", categories: ["pranz", "cina"] }),
    ];

    const ingredients = [
      makeIng("r-lapte", "lapte", 500, "ml"),
      makeIng("r-cartofi", "cartofi", 500, "g"),
    ];

    const sofia: FamilyProfile = {
      id: "f1",
      household_id: "h1",
      user_id: null,
      name: "Sofia",
      kind: "copil",
      age_years: 5,
      allergens: ["lapte"],
      restrictions: [],
      preferences: [],
      created_at: "2026-12-01T10:00:00Z",
      updated_at: "2026-12-01T10:00:00Z",
      deleted_at: null,
    };

    const pantry = [
      pantryItem({ id: "p1", product_id: "cartofi", name: "Cartofi", quantity: 2, unit: "kg", expires_on: "2026-12-02" }),
    ];

    const proposal = generateWeeklyMenuProposal({
      days: ["2026-12-01", "2026-12-02"],
      slots: ["mic_dejun", "pranz"],
      recipes,
      ingredients,
      products,
      pantry,
      familyProfiles: [sofia],
      prices: new Map(),
      today: "2026-12-01",
    });

    expect(proposal.requires_confirmation).toBe(true);
    expect(proposal.data.length).toBeGreaterThan(0);
    expect(proposal.data.every((m) => m.recipe_id === "r-cartofi")).toBe(true);
    expect(proposal.sources.some((s) => s.includes("1 rețete excluse"))).toBe(true);
  });
});
