import { z } from "zod";
import { newId } from "@/lib/db/ids";
import { insertRow, softDelete, updateRow } from "@/lib/db/write";
import { ALLERGEN_IDS } from "@/lib/domain/allergens";
import type { Allergen } from "@/lib/domain/types";
import { type AppCtx, UserError, w } from "./context";
import { parse, parsePatch, zName } from "./validation";

const zAllergen = z.enum(ALLERGEN_IDS as unknown as [Allergen, ...Allergen[]]);

const zTagList = z
  .array(z.string().trim().min(1).max(60))
  .max(10, "Poți adăuga cel mult 10 elemente.")
  .transform((xs) => [...new Set(xs)]);

export const familyProfileInput = z.object({
  user_id: z.string().min(1).nullable().optional().default(null),
  name: zName(60, "Numele"),
  kind: z.enum(["adult", "copil"], { error: "Alege tipul profilului." }),
  age_years: z.number().int("Vârsta trebuie să fie un număr întreg.").min(0, "Vârsta nu poate fi negativă.").max(120, "Vârsta e prea mare.").nullable().optional().default(null),
  allergens: z.array(zAllergen).max(14).transform((xs) => [...new Set(xs)]).default([]),
  restrictions: zTagList.default([]),
  preferences: zTagList.default([]),
});

export async function createFamilyProfile(ctx: AppCtx, input: z.input<typeof familyProfileInput>): Promise<string> {
  const value = parse(familyProfileInput, input);
  const id = newId();
  await insertRow(
    ctx.db,
    "family_profiles",
    {
      id,
      household_id: ctx.householdId,
      user_id: value.kind === "copil" ? null : value.user_id,
      name: value.name,
      kind: value.kind,
      age_years: value.age_years,
      allergens: value.allergens,
      restrictions: value.restrictions,
      preferences: value.preferences,
    },
    w(ctx),
  );
  return id;
}

async function requireOwnedProfile(ctx: AppCtx, id: string) {
  const current = await ctx.db.family_profiles.get(id);
  if (!current || current.deleted_at || current.household_id !== ctx.householdId) {
    throw new UserError("Profilul nu mai este disponibil în această gospodărie.");
  }
  return current;
}

export async function updateFamilyProfile(
  ctx: AppCtx,
  id: string,
  patch: Partial<z.input<typeof familyProfileInput>>,
): Promise<void> {
  const current = await requireOwnedProfile(ctx, id);
  const clean = parsePatch(familyProfileInput, patch);
  const nextKind = clean.kind ?? current.kind;
  await updateRow(
    ctx.db,
    "family_profiles",
    id,
    {
      ...clean,
      ...(nextKind === "copil" ? { user_id: null } : {}),
    },
    w(ctx),
  );
}

export async function deleteFamilyProfile(ctx: AppCtx, id: string): Promise<void> {
  await requireOwnedProfile(ctx, id);
  await softDelete(ctx.db, "family_profiles", id, w(ctx));
}
