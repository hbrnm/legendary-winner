import { roundMoney, sumMoney } from "./money";
import type { PriceIndex } from "./pricing";
import { normalize } from "./search";
import { lineEstimate } from "./shopping";
import type { ISODate, ShoppingListItem } from "./types";

export interface ReconcileReceiptLine {
  key: string;
  product_id: string | null;
  name: string;
  category_id: string;
  amount: number | null;
}

export interface ReconcileMatch {
  line: ReconcileReceiptLine;
  listItem: ShoppingListItem;
  estimated_amount: number | null;
  actual_amount: number | null;
  price_diff: number | null;
}

export interface ReconcileReplacement {
  missingItem: ShoppingListItem;
  extraLine: ReconcileReceiptLine;
  category_id: string;
}

export interface ReceiptReconciliation {
  matched: ReconcileMatch[];
  extra: ReconcileReceiptLine[];
  missing: ShoppingListItem[];
  replacements: ReconcileReplacement[];
  total_price_diff: number;
}

/**
 * Compară liniile păstrate de pe bon cu o listă de cumpărături:
 * identifică produsele potrivite (+ diferențe de preț), suplimentare, lipsă
 * și eventuale înlocuiri din aceeași categorie.
 */
export function reconcileReceiptWithList(
  receiptLines: ReconcileReceiptLine[],
  listItems: ShoppingListItem[],
  prices?: PriceIndex,
  today: ISODate | null = null,
): ReceiptReconciliation {
  const pool = [...listItems]
    .filter((i) => !i.deleted_at)
    .sort((a, b) => Number(a.checked) - Number(b.checked));

  const matched: ReconcileMatch[] = [];
  const extra: ReconcileReceiptLine[] = [];

  for (const line of receiptLines) {
    const lineName = normalize(line.name);
    let idx = -1;
    if (line.product_id) {
      idx = pool.findIndex((i) => i.product_id === line.product_id);
    }
    if (idx === -1 && lineName) {
      idx = pool.findIndex((i) => normalize(i.name) === lineName);
    }

    if (idx >= 0) {
      const [listItem] = pool.splice(idx, 1);
      const estimated = prices ? lineEstimate(listItem, prices, today).amount : listItem.estimated_price;
      const price_diff =
        estimated != null && line.amount != null ? roundMoney(line.amount - estimated) : null;
      matched.push({
        line,
        listItem,
        estimated_amount: estimated ?? null,
        actual_amount: line.amount,
        price_diff,
      });
    } else {
      extra.push(line);
    }
  }

  // Doar produsele nebifate rămase neacoperite sunt considerate lipsă.
  const missing = pool.filter((i) => !i.checked);

  // Detectare posibile înlocuiri: produs lipsă + produs suplimentar din aceeași categorie alimentară/specifică.
  const replacements: ReconcileReplacement[] = [];
  const usedExtra = new Set<string>();
  const usedMissing = new Set<string>();

  for (const m of missing) {
    if (!m.category_id || m.category_id === "diverse" || m.category_id === "altele") continue;
    const candidate = extra.find(
      (e) => !usedExtra.has(e.key) && e.category_id === m.category_id,
    );
    if (candidate) {
      usedExtra.add(candidate.key);
      usedMissing.add(m.id);
      replacements.push({ missingItem: m, extraLine: candidate, category_id: m.category_id });
    }
  }

  const total_price_diff = roundMoney(
    sumMoney(matched.flatMap((m) => (m.price_diff != null ? [m.price_diff] : []))),
  );

  return {
    matched,
    extra: extra.filter((e) => !usedExtra.has(e.key)),
    missing: missing.filter((m) => !usedMissing.has(m.id)),
    replacements,
    total_price_diff,
  };
}
