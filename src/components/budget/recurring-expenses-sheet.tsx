"use client";

import { useState } from "react";
import { useAction } from "@/components/app/hooks";
import { useLanguage } from "@/components/app/language-provider";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { createExpense } from "@/lib/services/expenses";
import { expenseCategoryName } from "@/lib/domain/expense-categories";
import { parseMoney } from "@/lib/domain/money";
import type { ISODate, ManualExpense } from "@/lib/domain/types";

interface DraftItem {
  sourceId: string;
  selected: boolean;
  description: string;
  category_id: ManualExpense["category_id"];
  amountText: string;
  source: ManualExpense["source"];
  retailer_id: ManualExpense["retailer_id"];
  place_name: ManualExpense["place_name"];
  note: ManualExpense["note"];
}

function RecurringExpensesForm({
  onClose,
  candidates,
  today,
}: {
  onClose: () => void;
  candidates: ManualExpense[];
  today: ISODate;
}) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const { run, busy } = useAction();
  const [items, setItems] = useState<DraftItem[]>(() =>
    candidates.map((expense) => ({
      sourceId: expense.id,
      selected: true,
      description: expense.description,
      category_id: expense.category_id,
      amountText: expense.amount.toFixed(2).replace(".", ","),
      source: expense.source,
      retailer_id: expense.retailer_id,
      place_name: expense.place_name,
      note: expense.note,
    })),
  );
  const [error, setError] = useState<string | null>(null);

  const selected = items.filter((item) => item.selected);

  async function saveSelected() {
    if (selected.length === 0) return onClose();
    const parsed: { item: DraftItem; amount: number }[] = [];
    for (const item of selected) {
      const amount = parseMoney(item.amountText);
      if (amount == null || amount <= 0) {
        setError(tr(`Verifică suma pentru „${item.description}”.`, `Check the amount for “${item.description}”.`));
        return;
      }
      parsed.push({ item, amount });
    }
    const ok = await run(async (ctx) => {
      for (const { item, amount } of parsed) {
        await createExpense(ctx, {
          description: item.description,
          category_id: item.category_id,
          amount,
          spent_on: today,
          source: item.source,
          retailer_id: item.retailer_id,
          place_name: item.place_name,
          note: item.note,
        });
      }
      return true;
    }, parsed.length === 1 ? tr("Am înregistrat plata în această lună.", "Payment recorded for this month.") : tr(`Am înregistrat ${parsed.length} plăți în această lună.`, `Recorded ${parsed.length} payments for this month.`));
    if (ok) onClose();
  }

  return (
    <Sheet
      open={true}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={tr("Preia plăți din luna trecută", "Import payments from last month")}
      footer={
        <Button block onClick={saveSelected} disabled={busy || selected.length === 0}>
          {selected.length === 1 ? tr("Adaugă 1 plată", "Add 1 payment") : tr(`Adaugă ${selected.length} plăți`, `Add ${selected.length} payments`)}
        </Button>
      }
    >
      <p className="mb-3 text-sm text-ink-2">
        {tr("Bifează cheltuielile fixe de luna trecută și ajustează sumele dacă s-au schimbat. Se înregistrează cu data de azi.", "Check last month's recurring expenses and adjust amounts if needed. They will be recorded with today's date.")}
      </p>
      {error && (
        <p role="alert" className="mb-3 rounded-xl bg-accent-soft px-3 py-2 text-sm text-accent">
          {error}
        </p>
      )}
      <ul className="app-card divide-y divide-line overflow-hidden">
        {items.map((item, index) => (
          <li key={item.sourceId} className="flex items-center gap-3 p-3">
            <input
              type="checkbox"
              checked={item.selected}
              aria-label={`Selectează ${item.description}`}
              onChange={() => {
                setError(null);
                setItems((prev) => prev.map((entry, i) => (i === index ? { ...entry, selected: !entry.selected } : entry)));
              }}
              className="h-5 w-5 shrink-0 cursor-pointer"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{item.description}</p>
              <p className="text-xs text-ink-2">{expenseCategoryName(item.category_id)}</p>
            </div>
            <input
              type="text"
              inputMode="decimal"
              aria-label={`Sumă pentru ${item.description}`}
              value={item.amountText}
              disabled={!item.selected}
              onChange={(e) => {
                setError(null);
                const val = e.target.value;
                setItems((prev) => prev.map((entry, i) => (i === index ? { ...entry, amountText: val } : entry)));
              }}
              className="h-11 w-24 shrink-0 rounded-xl border-0 bg-surface-container-high px-2.5 text-right text-sm font-medium tabular-nums text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-50"
            />
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

export function RecurringExpensesSheet({
  open,
  onClose,
  candidates,
  today,
}: {
  open: boolean;
  onClose: () => void;
  candidates: ManualExpense[];
  today: ISODate;
}) {
  if (!open || candidates.length === 0) return null;
  return <RecurringExpensesForm key={candidates.map((c) => c.id).join(",")} onClose={onClose} candidates={candidates} today={today} />;
}
