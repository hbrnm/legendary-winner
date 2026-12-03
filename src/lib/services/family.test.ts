import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Dexie from "dexie";
import { CamaraDB } from "@/lib/db/database";
import type { AppCtx } from "./context";
import { createFamilyProfile, deleteFamilyProfile, updateFamilyProfile } from "./family";

let ctx: AppCtx;
beforeEach(() => {
  ctx = { db: new CamaraDB(`family-${Math.random()}`), householdId: "h1", userId: "u1", sync: false };
});
afterEach(async () => {
  await Dexie.delete(ctx.db.name);
});

describe("serviciul family_profiles", () => {
  it("creează, actualizează și șterge logic profiluri adult și copil", async () => {
    const childId = await createFamilyProfile(ctx, {
      name: "Sofia",
      kind: "copil",
      age_years: 5,
      allergens: ["lapte", "lapte", "arahide"],
      restrictions: ["fără miere"],
      preferences: ["fără ciuperci"],
      user_id: "ar-trebui-ignorat",
    });

    const saved = await ctx.db.family_profiles.get(childId);
    expect(saved?.name).toBe("Sofia");
    expect(saved?.kind).toBe("copil");
    expect(saved?.user_id).toBeNull();
    expect(saved?.allergens).toEqual(["lapte", "arahide"]);

    await updateFamilyProfile(ctx, childId, { allergens: ["lapte"], age_years: 6 });
    const updated = await ctx.db.family_profiles.get(childId);
    expect(updated?.age_years).toBe(6);
    expect(updated?.allergens).toEqual(["lapte"]);

    await deleteFamilyProfile(ctx, childId);
    const deleted = await ctx.db.family_profiles.get(childId);
    expect(deleted?.deleted_at).toBeTruthy();
  });

  it("respinge vârsta negativă sau numele gol", async () => {
    await expect(createFamilyProfile(ctx, { name: "   ", kind: "adult" })).rejects.toThrow();
    await expect(createFamilyProfile(ctx, { name: "Matei", kind: "copil", age_years: -1 })).rejects.toThrow();
  });
});
