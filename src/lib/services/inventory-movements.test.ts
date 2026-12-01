import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Dexie from "dexie";
import { CamaraDB } from "@/lib/db/database";
import type { AppCtx } from "./context";
import { addPantryItem, adjustPantry, removePantryItem, restorePantryItem } from "./kitchen";

let ctx: AppCtx;
beforeEach(() => {
  ctx = { db: new CamaraDB(`movements-${Math.random()}`), householdId: "h1", userId: "u1", sync: false };
});
afterEach(async () => {
  await Dexie.delete(ctx.db.name);
});

describe("inventory movements", () => {
  it("înregistrează mișcări la adăugare, ajustare, ștergere și restaurare în cămară", async () => {
    const id = await addPantryItem(ctx, {
      product_id: null,
      name: "Făină",
      quantity: 2,
      unit: "kg",
      location_id: "camara",
      purchased_on: null,
      expires_on: null,
      note: null,
    });
    await adjustPantry(ctx, id, -0.5);
    await removePantryItem(ctx, id);
    await restorePantryItem(ctx, id);

    const movements = (await ctx.db.inventory_movements.toArray()).sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
    expect(movements.map((m) => m.kind)).toEqual(["adaugare", "ajustare", "stergere", "restaurare"]);
    expect(movements[0].delta_quantity).toBe(2);
    expect(movements[1].delta_quantity).toBe(-0.5);
  });
});
