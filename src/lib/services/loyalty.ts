import { z } from "zod";
import { newId } from "@/lib/db/ids";
import { insertRow, softDelete, updateRow } from "@/lib/db/write";
import { type AppCtx, UserError, w } from "./context";
import { parse, parsePatch, zName, zNote } from "./validation";

export const loyaltyCardInput = z.object({
  retailer_id: z.string().min(1).nullable().optional().default(null),
  store_name: zName(80, "Magazinul"),
  card_name: zName(80, "Numele cardului"),
  card_code: z.string().trim().max(80, "Codul cardului este prea lung.").nullable().optional().default(null),
  note: zNote.nullable().optional().default(null),
});

async function requireOwnedCard(ctx: AppCtx, id: string) {
  const card = await ctx.db.loyalty_cards.get(id);
  if (!card || card.deleted_at || card.household_id !== ctx.householdId) {
    throw new UserError("Cardul de fidelitate nu mai este disponibil.");
  }
  return card;
}

export async function createLoyaltyCard(ctx: AppCtx, input: z.input<typeof loyaltyCardInput>): Promise<string> {
  const value = parse(loyaltyCardInput, input);
  const id = newId();
  await insertRow(
    ctx.db,
    "loyalty_cards",
    {
      id,
      household_id: ctx.householdId,
      retailer_id: value.retailer_id,
      store_name: value.store_name,
      card_name: value.card_name,
      card_code: value.card_code || null,
      note: value.note || null,
    },
    w(ctx),
  );
  return id;
}

export async function updateLoyaltyCard(
  ctx: AppCtx,
  id: string,
  patch: Partial<z.input<typeof loyaltyCardInput>>,
): Promise<void> {
  await requireOwnedCard(ctx, id);
  const clean = parsePatch(loyaltyCardInput, patch);
  await updateRow(ctx.db, "loyalty_cards", id, clean, w(ctx));
}

export async function deleteLoyaltyCard(ctx: AppCtx, id: string): Promise<void> {
  await requireOwnedCard(ctx, id);
  await softDelete(ctx.db, "loyalty_cards", id, w(ctx));
}
