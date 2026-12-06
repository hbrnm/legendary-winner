import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Dexie from "dexie";
import { CamaraDB } from "@/lib/db/database";
import type { AppCtx } from "./context";
import {
  addPantryItem,
  adjustPantry,
  removePantryItem,
  removePantryItems,
  restorePantryItem,
  restorePantryItems,
  sweepConsumed,
  updatePantryItem,
} from "./kitchen";

let ctx: AppCtx;
beforeEach(() => {
  ctx = { db: new CamaraDB(`movements-${Math.random()}`), householdId: "h1", userId: "u1", sync: true };
});
afterEach(async () => {
  await Dexie.delete(ctx.db.name);
});

const add = (name: string, quantity: number, extra: { auto_consume_on?: string } = {}) =>
  addPantryItem(ctx, {
    product_id: null,
    name,
    quantity,
    unit: "kg",
    location_id: "camara",
    purchased_on: null,
    expires_on: null,
    note: null,
    ...extra,
  });

describe("inventory movements", () => {
  it("înregistrează mișcări la adăugare, ajustare, ștergere și restaurare", async () => {
    const id = await add("Făină", 2);
    await adjustPantry(ctx, id, -0.5);
    await removePantryItem(ctx, id);
    await restorePantryItem(ctx, id);

    const movements = await ctx.db.inventory_movements.toArray();
    expect(movements).toHaveLength(4);
    expect(movements.find((m) => m.kind === "adaugare")?.delta_quantity).toBe(2);
    expect(movements.find((m) => m.kind === "ajustare")?.delta_quantity).toBe(-0.5);
    expect(movements.find((m) => m.kind === "stergere")?.delta_quantity).toBe(-1.5);
    expect(movements.find((m) => m.kind === "restaurare")?.delta_quantity).toBe(1.5);
  });

  it("înregistrează diferența doar când editarea schimbă cantitatea", async () => {
    const id = await add("Orez", 1);
    await updatePantryItem(ctx, id, { name: "Orez basmati" });
    await updatePantryItem(ctx, id, { quantity: 1.75 });
    await updatePantryItem(ctx, id, { quantity: 1.75 });
    const movements = await ctx.db.inventory_movements.toArray();
    expect(movements).toHaveLength(2);
    expect(movements.find((m) => m.kind === "adaugare")?.delta_quantity).toBe(1);
    expect(movements.find((m) => m.kind === "ajustare")?.delta_quantity).toBe(0.75);
    expect((await ctx.db.pantry_items.get(id))?.name).toBe("Orez basmati");
  });

  it("înregistrează ștergerea și restaurarea în operațiile bulk", async () => {
    const a = await add("Mere", 2);
    const b = await add("Pere", 3);
    await removePantryItems(ctx, [a, b, a]);
    await restorePantryItems(ctx, [a, b, a]);
    const movements = await ctx.db.inventory_movements.toArray();
    for (const [id, quantity] of [[a, 2], [b, 3]] as const) {
      const itemMovements = movements.filter((m) => m.pantry_item_id === id);
      expect(itemMovements).toHaveLength(3);
      expect(itemMovements.map((m) => m.kind).sort()).toEqual(["adaugare", "restaurare", "stergere"]);
      expect(itemMovements.find((m) => m.kind === "adaugare")?.delta_quantity).toBe(quantity);
      expect(itemMovements.find((m) => m.kind === "stergere")?.delta_quantity).toBe(-quantity);
      expect(itemMovements.find((m) => m.kind === "restaurare")?.delta_quantity).toBe(quantity);
    }
    expect((await ctx.db.pantry_items.get(a))?.deleted_at).toBeNull();
    expect((await ctx.db.pantry_items.get(b))?.deleted_at).toBeNull();
  });

  it("înregistrează consumul automat și îl execută o singură dată", async () => {
    const id = await add("Lapte", 1, { auto_consume_on: "2026-12-05" });
    expect(await sweepConsumed(ctx, "2026-12-06")).toBe(1);
    expect(await sweepConsumed(ctx, "2026-12-06")).toBe(0);
    const movement = (await ctx.db.inventory_movements.toArray()).find((m) => m.kind === "ajustare");
    expect(movement).toMatchObject({ pantry_item_id: id, delta_quantity: -1, note: "Consum automat" });
    expect((await ctx.db.pantry_items.get(id))?.deleted_at).not.toBeNull();
  });

  it("face rollback la stoc și outbox dacă nu poate salva mișcarea", async () => {
    const hook = () => { throw new Error("movement write failed"); };
    ctx.db.inventory_movements.hook("creating", hook);
    try {
      await expect(add("Făină", 2)).rejects.toThrow("movement write failed");
      expect(await ctx.db.pantry_items.count()).toBe(0);
      expect(await ctx.db.inventory_movements.count()).toBe(0);
      expect(await ctx.db.outbox.count()).toBe(0);
    } finally {
      ctx.db.inventory_movements.hook("creating").unsubscribe(hook);
    }
  });
});
