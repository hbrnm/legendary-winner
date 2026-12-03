import { describe, expect, it } from "vitest";
import { reconcileReceiptWithList } from "./receipt-reconcile";
import { listItem } from "@/test/factories";

describe("reconciliere bon ↔ listă", () => {
  it("clasifică potrivirile, diferențele de preț, suplimentarele, lipsurile și înlocuirile", () => {
    const items = [
      listItem({ id: "i1", product_id: "lapte", name: "Lapte", category_id: "lactate", estimated_price: 7 }),
      listItem({ id: "i2", product_id: "iaurt", name: "Iaurt grecesc", category_id: "lactate", estimated_price: 5 }),
      listItem({ id: "i3", product_id: "paine", name: "Pâine", category_id: "panificatie", estimated_price: 6 }),
    ];

    const lines = [
      { key: "l1", product_id: "lapte", name: "Lapte", category_id: "lactate", amount: 8.5 },
      { key: "l2", product_id: "kefir", name: "Kefir", category_id: "lactate", amount: 6 },
      { key: "l3", product_id: null, name: "Ciocolată", category_id: "dulciuri-gustari", amount: 10 },
    ];

    const rec = reconcileReceiptWithList(lines, items);
    expect(rec.matched).toHaveLength(1);
    expect(rec.matched[0].price_diff).toBe(1.5);
    expect(rec.total_price_diff).toBe(1.5);

    // Iaurt (lactate) lipsă + Kefir (lactate) suplimentar => posibilă înlocuire
    expect(rec.replacements).toHaveLength(1);
    expect(rec.replacements[0].missingItem.name).toBe("Iaurt grecesc");
    expect(rec.replacements[0].extraLine.name).toBe("Kefir");

    expect(rec.missing.map((m) => m.name)).toEqual(["Pâine"]);
    expect(rec.extra.map((e) => e.name)).toEqual(["Ciocolată"]);
  });
});
