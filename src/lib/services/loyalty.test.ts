import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Dexie from "dexie";
import { CamaraDB } from "@/lib/db/database";
import type { AppCtx } from "./context";
import { createLoyaltyCard, deleteLoyaltyCard, updateLoyaltyCard } from "./loyalty";

let ctx: AppCtx;
beforeEach(() => {
  ctx = { db: new CamaraDB(`loyalty-${Math.random()}`), householdId: "h1", userId: "u1", sync: false };
});
afterEach(async () => {
  await Dexie.delete(ctx.db.name);
});

describe("loyalty service", () => {
  it("creează, actualizează și șterge logic un card de fidelitate fără parole", async () => {
    const id = await createLoyaltyCard(ctx, {
      store_name: "Kaufland",
      card_name: "Kaufland Card",
      card_code: "1234567890",
      note: "Scanare la casă",
    });

    const created = await ctx.db.loyalty_cards.get(id);
    expect(created?.store_name).toBe("Kaufland");
    expect(created?.card_code).toBe("1234567890");

    await updateLoyaltyCard(ctx, id, { card_code: "999888777" });
    expect((await ctx.db.loyalty_cards.get(id))?.card_code).toBe("999888777");

    await deleteLoyaltyCard(ctx, id);
    expect((await ctx.db.loyalty_cards.get(id))?.deleted_at).toBeTruthy();
  });
});
