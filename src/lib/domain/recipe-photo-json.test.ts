import { describe, expect, it } from "vitest";
import { draftFromRecipePhoto, readRecipePhotoJson, RECIPE_PHOTO_LIMITS } from "./recipe-photo-json";

describe("readRecipePhotoJson", () => {
  it("curăță spațiile, validează numerele și păstrează listele nevide", () => {
    const parsed = readRecipePhotoJson({
      error: "   ",
      name: "  Plăcintă   cu mere  ",
      description: "Rețeta bunicii.\nFoarte bună.",
      servings: 6.2,
      prep_minutes: 25,
      cook_minutes: 40,
      ingredients: [" 4 mere ", "", "   ", "200 g făină"],
      steps: ["Taie merele.", "  ", "Coace 40 de minute."],
      extra: "ignorat",
    });
    expect(parsed).toEqual({
      error: null,
      name: "Plăcintă cu mere",
      description: "Rețeta bunicii. Foarte bună.",
      servings: 6,
      prep_minutes: 25,
      cook_minutes: 40,
      ingredients: ["4 mere", "200 g făină"],
      steps: ["Taie merele.", "Coace 40 de minute."],
    });
  });

  it("ignoră valorile numerice din afara limitelor și taie textele prea lungi", () => {
    const parsed = readRecipePhotoJson({
      error: null,
      name: "A".repeat(RECIPE_PHOTO_LIMITS.maxName + 20),
      description: "B".repeat(RECIPE_PHOTO_LIMITS.maxDescription + 20),
      servings: 99,
      prep_minutes: -5,
      cook_minutes: 5000,
      ingredients: Array.from({ length: RECIPE_PHOTO_LIMITS.maxIngredients + 10 }, (_, i) => `ing ${i}`),
      steps: ["ok"],
    });
    expect(parsed?.name?.length).toBe(RECIPE_PHOTO_LIMITS.maxName);
    expect(parsed?.description?.length).toBe(RECIPE_PHOTO_LIMITS.maxDescription);
    expect(parsed?.servings).toBeNull();
    expect(parsed?.prep_minutes).toBeNull();
    expect(parsed?.cook_minutes).toBeNull();
    expect(parsed?.ingredients.length).toBe(RECIPE_PHOTO_LIMITS.maxIngredients);
  });

  it("respinge obiectele care nu au listele ingredients și steps", () => {
    expect(readRecipePhotoJson(null)).toBeNull();
    expect(readRecipePhotoJson([])).toBeNull();
    expect(readRecipePhotoJson({ name: "Supă" })).toBeNull();
    expect(readRecipePhotoJson({ ingredients: "2 morcovi", steps: [] })).toBeNull();
  });
});

describe("draftFromRecipePhoto", () => {
  it("transformă JSON-ul valid în RecipeDraft", () => {
    const draft = draftFromRecipePhoto({
      error: null,
      name: "Clătite",
      description: "Rapide",
      servings: 4,
      prep_minutes: 10,
      cook_minutes: 15,
      ingredients: ["2 ouă", "250 ml lapte"],
      steps: ["Amestecă și prăjește."],
    });
    expect(draft).toEqual({
      name: "Clătite",
      description: "Rapide",
      servings: 4,
      prep_minutes: 10,
      cook_minutes: 15,
      ingredients: ["2 ouă", "250 ml lapte"],
      steps: ["Amestecă și prăjește."],
      source_url: null,
    });
  });

  it("pune un titlu implicit când lipsește numele, dar există ingrediente/pași", () => {
    const draft = draftFromRecipePhoto({
      error: null,
      name: null,
      description: null,
      servings: null,
      prep_minutes: null,
      cook_minutes: null,
      ingredients: ["200 g paste"],
      steps: [],
    });
    expect(draft?.name).toBe("Rețetă din fotografie");
    expect(draft?.description).toBe("");
    expect(draft?.source_url).toBeNull();
  });

  it("întoarce null când modelul raportează eroare sau lipsesc și ingredientele și pașii", () => {
    expect(
      draftFromRecipePhoto({
        error: "Blurry photo",
        name: "Supă",
        description: null,
        servings: null,
        prep_minutes: null,
        cook_minutes: null,
        ingredients: ["apă"],
        steps: ["fierbe"],
      }),
    ).toBeNull();
    expect(
      draftFromRecipePhoto({
        error: null,
        name: "Supă",
        description: null,
        servings: null,
        prep_minutes: null,
        cook_minutes: null,
        ingredients: [],
        steps: [],
      }),
    ).toBeNull();
  });
});
