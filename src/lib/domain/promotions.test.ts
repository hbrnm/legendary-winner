import { describe, expect, it } from "vitest";
import { actualSavingsInPeriod, applyPromo, estimateListSavings, promoLabel } from "./promotions";
import { buildPriceIndex } from "./pricing";
import type { ShoppingListItem, ShoppingTransactionItem } from "./types";

describe("promotions domain", () => {
  it("calculează reducere procentuală, 2+1 și preț fix", () => {
    const pct = applyPromo(100, 2, { kind: "procent", percent: 25 });
    expect(pct.savings).toBe(25);
    expect(pct.final_total).toBe(75);
    expect(pct.applied).toBe(true);

    const twoPlusOne = applyPromo(30, 3, { kind: "multi_buy", buy: 2, free: 1 });
    expect(twoPlusOne.savings).toBe(10);
    expect(twoPlusOne.final_total).toBe(20);
    expect(twoPlusOne.applied).toBe(true);

    const underThreshold = applyPromo(20, 2, { kind: "multi_buy", buy: 2, free: 1 });
    expect(underThreshold.savings).toBe(0);
    expect(underThreshold.applied).toBe(false);
    expect(underThreshold.hint).toBe("Mai adaugă 1 pentru 2+1");

    const fixed = applyPromo(24, 2, { kind: "pret_fix", promo_unit_price: 9.5, requires_loyalty_card: true });
    expect(fixed.savings).toBe(5);
    expect(fixed.final_total).toBe(19);
    expect(promoLabel({ kind: "pret_fix", promo_unit_price: 9.5, requires_loyalty_card: true })).toBe("9,50 lei/buc · card");
  });

  it("calculează economiile estimate pe listă și economiile reale din bonuri", () => {
    const prices = buildPriceIndex([
      {
        id: "p1",
        household_id: "h1",
        product_id: "prod1",
        retailer_id: null,
        source: "supermarket",
        amount: 10,
        currency: "RON",
        quantity: 1,
        unit: "buc",
        price_type: "observat",
        confidence: "ridicata",
        observed_on: "2026-12-01",
        transaction_item_id: null,
        created_at: "2026-12-01T10:00:00Z",
        updated_at: "2026-12-01T10:00:00Z",
        deleted_at: null,
      },
    ]);

    const listItems: ShoppingListItem[] = [
      {
        id: "i1",
        household_id: "h1",
        list_id: "l1",
        product_id: "prod1",
        name: "Lapte",
        quantity: 3,
        unit: "buc",
        category_id: "lactate",
        estimated_price: null,
        actual_price: null,
        retailer_id: null,
        source: "supermarket",
        priority: "normala",
        note: null,
        checked: false,
        checked_at: null,
        checked_by: null,
        origin: "manual",
        sort_order: 1,
        promo: { kind: "multi_buy", buy: 2, free: 1 },
        created_at: "2026-12-01T10:00:00Z",
        updated_at: "2026-12-01T10:00:00Z",
        deleted_at: null,
      },
    ];

    expect(estimateListSavings(listItems, prices, "2026-12-01")).toBe(10);

    const txItems: ShoppingTransactionItem[] = [
      {
        id: "t1",
        household_id: "h1",
        transaction_id: "tx1",
        list_item_id: "i1",
        product_id: "prod1",
        name: "Lapte",
        quantity: 3,
        unit: "buc",
        category_id: "lactate",
        amount: 20,
        discount_amount: 10,
        retailer_id: null,
        source: "supermarket",
        purchased_at: "2026-12-01T12:00:00Z",
        created_at: "2026-12-01T12:00:00Z",
        updated_at: "2026-12-01T12:00:00Z",
        deleted_at: null,
      },
    ];

    expect(actualSavingsInPeriod(txItems, { from: "2026-12-01", to: "2026-12-31" })).toBe(10);
  });
});
