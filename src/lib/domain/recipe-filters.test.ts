import { describe, expect, it } from "vitest";
import { recipe } from "@/test/factories";
import { filterRecipes, matchesMealCategory, proteinDesserts } from "./recipe-filters";

// Wrong category precedence must not turn soup or dessert into a main course.
describe("recipe category mapping", () => {
  it("keeps meal categories exclusive when legacy recipes have several tags", () => {
    expect(matchesMealCategory(recipe({ categories: ["pranz", "supe_ciorbe", "carne"] }), "principal")).toBe(false);
    expect(matchesMealCategory(recipe({ categories: ["cina", "salate"] }), "principal")).toBe(false);
    expect(matchesMealCategory(recipe({ categories: ["carne"] }), "principal")).toBe(true);
    expect(matchesMealCategory(recipe({ categories: ["cina"] }), "principal")).toBe(true);
    expect(matchesMealCategory(recipe({ categories: ["mic_dejun", "vegetariene"] }), "principal")).toBe(false);
    expect(matchesMealCategory(recipe({ categories: ["deserturi"] }), "deserturi")).toBe(true);
  });
});

describe("combined recipe filters", () => {
  const recipes = [
    recipe({ id: "a", name: "Supă de legume", categories: ["supe_ciorbe", "vegetariene"], prep_minutes: 10, cook_minutes: 15 }),
    recipe({ id: "b", name: "Supă de post", categories: ["supe_ciorbe", "de_post"], prep_minutes: 10, cook_minutes: 20 }),
    recipe({ id: "c", name: "Supă lentă", categories: ["supe_ciorbe", "de_post", "meal_prep"], prep_minutes: 15, cook_minutes: 60 }),
  ];
  const context = { searchText: new Map([["a", "supă de legume dovlecei"], ["b", "supă de post dovlecei"], ["c", "supă lentă dovlecei"]]), favorites: new Set(["b", "c"]), pantryRecipeIds: new Set(["b"]) };
  it("combines ingredient search, favorites, pantry, category and time", () => {
    expect(filterRecipes(recipes, { query: "DOVLECEI", category: "supe_ciorbe", favoritesOnly: true, pantryOnly: true, time: "30" }, context).map((r) => r.id)).toEqual(["b"]);
  });
  it("uses explicit post tags only, and din timp uses meal prep rather than duration", () => {
    expect(filterRecipes(recipes, { style: "de_post" }, context).map((r) => r.id)).toEqual(["b", "c"]);
    expect(filterRecipes(recipes, { time: "meal_prep" }, context).map((r) => r.id)).toEqual(["c"]);
  });
});

it('combines ready-only with other filters without accepting partial pantry matches', () => {
  const rows = [recipe({id:'full',name:'Supă completă'}),recipe({id:'half',name:'Supă parțială'})];
  const context = {searchText:new Map(), favorites:new Set(['full']),pantryRecipeIds:new Set(['full','half']),readyRecipeIds:new Set(['full'])};
  expect(filterRecipes(rows,{readyOnly:true},context).map(r=>r.id)).toEqual(['full']);
  expect(filterRecipes(rows,{readyOnly:true,favoritesOnly:true,query:'completă'},context).map(r=>r.id)).toEqual(['full']);
});


describe("protein dessert collection", () => {
  it("includes only dessert recipes with at least 10 g protein per serving", () => {
    const rows = [
      recipe({ id: "dessert-10", categories: ["deserturi"], nutrition: { kcal: 180, protein_g: 10, carbs_g: 20, fat_g: 5 } }),
      recipe({ id: "dessert-18", categories: ["deserturi"], nutrition: { kcal: 220, protein_g: 18, carbs_g: 22, fat_g: 6 } }),
      recipe({ id: "dessert-9", categories: ["deserturi"], nutrition: { kcal: 160, protein_g: 9, carbs_g: 18, fat_g: 4 } }),
      recipe({ id: "dessert-unknown", categories: ["deserturi"], nutrition: null }),
      recipe({ id: "meal-high-protein", categories: ["mic_dejun"], nutrition: { kcal: 300, protein_g: 25, carbs_g: 20, fat_g: 10 } }),
    ];
    expect(proteinDesserts(rows).map((row) => row.id)).toEqual(["dessert-10", "dessert-18"]);
  });
});
