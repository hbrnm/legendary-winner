import { describe, expect, it } from "vitest";
import { bytesToBase64, fitRecipePhoto, pickRecipeEncoding, RECIPE_PHOTO_MAX_BYTES, RECIPE_PHOTO_MAX_SIDE, RECIPE_PHOTO_TARGET_BYTES } from "./recipe-photo-import";

describe("fitRecipePhoto", () => {
  it("nu mărește pozele deja sub limita maximă", () => {
    expect(fitRecipePhoto(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("scalează proporțional pozele mari ca latura mare să fie cel mult maxSide", () => {
    expect(fitRecipePhoto(3200, 2400)).toEqual({ width: RECIPE_PHOTO_MAX_SIDE, height: 1200 });
    expect(fitRecipePhoto(1800, 3600)).toEqual({ width: 800, height: RECIPE_PHOTO_MAX_SIDE });
  });

  it("gestionează dimensiuni nule sau invalide fără NaN", () => {
    expect(fitRecipePhoto(0, 0)).toEqual({ width: 1, height: 1 });
  });
});

describe("pickRecipeEncoding", () => {
  it("alege prima variantă sub țintă", () => {
    expect(pickRecipeEncoding([{ size: 950_000 }, { size: RECIPE_PHOTO_TARGET_BYTES }, { size: 500_000 }])).toEqual({
      size: RECIPE_PHOTO_TARGET_BYTES,
    });
  });

  it("dacă niciuna nu e sub țintă, o alege pe cea mai mică sub limita maximă", () => {
    expect(pickRecipeEncoding([{ size: 1_200_000 }, { size: 980_000 }])).toEqual({ size: 980_000 });
  });

  it("întoarce null dacă toate depășesc limita maximă sau sunt goale", () => {
    expect(pickRecipeEncoding([{ size: 0 }, { size: RECIPE_PHOTO_MAX_BYTES + 1 }])).toBeNull();
  });
});

describe("bytesToBase64", () => {
  it("codifică corect și șiruri mari (peste un bloc de 32 KB)", () => {
    const bytes = new Uint8Array(70_000);
    for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
    const b64 = bytesToBase64(bytes);
    expect(b64.length).toBeGreaterThan(0);
    expect(b64).toBe(Buffer.from(bytes).toString("base64"));
  });
});
