import { inPeriod, localDateOf, type Period } from "./dates";
import { roundMoney, sumMoney } from "./money";
import type { PriceIndex } from "./pricing";
import { lineEstimate } from "./shopping";
import type { ISODate, PromoRule, ShoppingListItem, ShoppingTransactionItem } from "./types";

export interface PromoOutcome {
  original_total: number;
  final_total: number;
  savings: number;
  applied: boolean;
  hint: string | null;
}

/**
 * Aplică o regulă de promoție pe un total de linie și cantitate.
 */
export function applyPromo(baseTotal: number, quantity: number, promo: PromoRule | null | undefined): PromoOutcome {
  const cleanBase = roundMoney(Math.max(0, baseTotal));
  if (!promo || cleanBase <= 0 || quantity <= 0) {
    return { original_total: cleanBase, final_total: cleanBase, savings: 0, applied: false, hint: null };
  }

  switch (promo.kind) {
    case "procent": {
      const pct = Math.max(0, Math.min(100, promo.percent));
      const savings = roundMoney(cleanBase * (pct / 100));
      return {
        original_total: cleanBase,
        final_total: roundMoney(Math.max(0, cleanBase - savings)),
        savings,
        applied: savings > 0,
        hint: null,
      };
    }
    case "multi_buy": {
      const buy = Math.max(1, Math.floor(promo.buy));
      const free = Math.max(1, Math.floor(promo.free));
      const bundle = buy + free;
      if (quantity < bundle) {
        const missing = bundle - quantity;
        return {
          original_total: cleanBase,
          final_total: cleanBase,
          savings: 0,
          applied: false,
          hint: `Mai adaugă ${missing} pentru ${buy}+${free}`,
        };
      }
      const freeUnits = Math.floor(quantity / bundle) * free;
      const unitPrice = cleanBase / quantity;
      const savings = roundMoney(Math.min(cleanBase, freeUnits * unitPrice));
      return {
        original_total: cleanBase,
        final_total: roundMoney(Math.max(0, cleanBase - savings)),
        savings,
        applied: savings > 0,
        hint: null,
      };
    }
    case "pret_fix": {
      const promoTotal = roundMoney(Math.max(0, promo.promo_unit_price) * quantity);
      const savings = roundMoney(Math.max(0, cleanBase - promoTotal));
      return {
        original_total: cleanBase,
        final_total: roundMoney(Math.max(0, cleanBase - savings)),
        savings,
        applied: savings > 0,
        hint: null,
      };
    }
  }
}

export function promoLabel(promo: PromoRule): string {
  const base =
    promo.kind === "procent"
      ? `-${promo.percent}%`
      : promo.kind === "multi_buy"
        ? `${promo.buy}+${promo.free}`
        : `${promo.promo_unit_price.toFixed(2).replace(".", ",")} lei/buc`;
  return promo.requires_loyalty_card ? `${base} · card` : base;
}

/**
 * Economiile estimate (pre-cumpărături) pentru produsele nebifate dintr-o listă.
 */
export function estimateListSavings(
  items: ShoppingListItem[],
  prices: PriceIndex,
  today: ISODate | null = null,
): number {
  const savings: number[] = [];
  for (const item of items) {
    if (item.deleted_at || item.checked || !item.promo) continue;
    const est = lineEstimate(item, prices, today);
    if (est.amount == null || est.amount <= 0) continue;
    const outcome = applyPromo(est.amount, item.quantity ?? 1, item.promo);
    if (outcome.savings > 0) savings.push(outcome.savings);
  }
  return roundMoney(sumMoney(savings));
}

/**
 * Economiile reale (post-bon) înregistrate pe tranzacțiile dintr-o perioadă.
 */
export function actualSavingsInPeriod(
  items: ShoppingTransactionItem[],
  period: Period,
): number {
  const savings: number[] = [];
  for (const item of items) {
    if (item.deleted_at) continue;
    if (!inPeriod(localDateOf(item.purchased_at), period)) continue;
    if (item.discount_amount != null && item.discount_amount > 0) {
      savings.push(item.discount_amount);
    }
  }
  return roundMoney(sumMoney(savings));
}
