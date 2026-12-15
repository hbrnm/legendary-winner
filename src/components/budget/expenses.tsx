"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "@/components/ui/icons";
import { useAction } from "@/components/app/hooks";
import { useLanguage } from "@/components/app/language-provider";
import { Button, IconButton } from "@/components/ui/button";
import { LabeledInput, LabeledSelect } from "@/components/ui/fields";
import { Sheet } from "@/components/ui/sheet";
import { now } from "@/lib/clock";
import { toISODate } from "@/lib/domain/dates";
import { EXPENSE_CATEGORIES, type ExpenseCategoryId } from "@/lib/domain/expense-categories";
import { SOURCE_LABELS } from "@/lib/domain/budget";
import { currencyUnitLabel, parseMoney } from "@/lib/domain/money";
import type { ManualExpense, PurchaseSource, Retailer } from "@/lib/domain/types";
import { deleteExpense, updateExpense } from "@/lib/services/expenses";

/** Existing manual CRUD controls, embedded in the unified transaction row. */
export function ManualExpenseActions({ expense, retailers = [] }: { expense: ManualExpense; retailers?: Retailer[] }) {
  const { locale, currency } = useLanguage();
  const unit = currencyUnitLabel(currency, locale);
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const { run, busy } = useAction();
  const today = toISODate(now());
  const [editing, setEditing] = useState<ManualExpense | null>(null);
  const [removing, setRemoving] = useState<ManualExpense | null>(null);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [category, setCategory] = useState<ExpenseCategoryId>("altele");
  const [place, setPlace] = useState("");
  const [retailerId, setRetailerId] = useState("");
  const [source, setSource] = useState<PurchaseSource | "">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  function openForm(expense: ManualExpense) {
    setEditing(expense);
    setError(null);
    setDescription(expense.description);
    setAmount(expense.amount.toFixed(2).replace(".", ","));
    setDate(expense.spent_on);
    setCategory(expense.category_id);
    setPlace(expense.place_name ?? "");
    setRetailerId(expense.retailer_id ?? "");
    setSource(expense.source ?? "");
    setNote(expense.note ?? "");
  }

  async function save() {
    const value = parseMoney(amount);
    if (!description.trim()) return setError(tr("Scrie descrierea cheltuielii.", "Enter an expense description."));
    if (value == null || value <= 0) return setError(tr("Scrie o sumă mai mare decât zero, cu cel mult două zecimale.", "Enter an amount greater than zero, with at most two decimal places."));
    if (!date || date > today) return setError(tr("Alege data plății, până astăzi.", "Choose a payment date up to today."));
    if (!editing) return;
    // Keep absent legacy metadata and historical retailer references intact on unrelated edits.
    const input = { description: description.trim(), amount: value, category_id: category, spent_on: date,
      ...(place.trim() !== (editing.place_name ?? "") ? { place_name: place.trim() || null } : {}),
      ...(retailerId !== (editing.retailer_id ?? "") ? { retailer_id: retailerId || null } : {}),
      ...(source !== (editing.source ?? "") ? { source: source || null } : {}),
      ...(note.trim() !== (editing.note ?? "") ? { note: note.trim() || null } : {}),
    };
    const ok = await run(async (ctx) => {
      if (editing) await updateExpense(ctx, editing.id, input);
      return true;
    }, tr("Am salvat cheltuiala.", "Expense saved."));
    if (ok) setEditing(null);
  }

  return (
    <>
      <IconButton label={tr(`Modifică cheltuiala ${expense.description}`, `Edit expense ${expense.description}`)} onClick={() => openForm(expense)}><Pencil size={18} /></IconButton>
      <IconButton label={tr(`Șterge cheltuiala ${expense.description}`, `Delete expense ${expense.description}`)} onClick={() => setRemoving(expense)}><Trash2 size={18} /></IconButton>
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={tr(`Modifică cheltuiala ${editing?.description ?? ""}`, `Edit expense ${editing?.description ?? ""}`)}
        footer={<Button block disabled={busy} onClick={save}>{tr("Salvează", "Save")}</Button>}>
        <div className="flex flex-col gap-4">
          <LabeledInput label={tr("Descriere", "Description")} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={120} autoFocus error={error} />
          <LabeledInput label={tr(`Suma (${unit})`, `Amount (${currency})`)} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
          <LabeledInput label={tr("Data plății", "Payment date")} type="date" max={today} value={date} onChange={(event) => setDate(event.target.value)} />
          <LabeledSelect label={tr("Categoria", "Category")} value={category} onChange={(event) => setCategory(event.target.value as ExpenseCategoryId)}>
            {EXPENSE_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </LabeledSelect>
          <LabeledSelect label={tr("Magazin salvat", "Saved store")} value={retailerId} onChange={(event) => {
            const id = event.target.value;
            setRetailerId(id);
            const retailer = retailers.find(item => item.id === id);
            if (retailer) setPlace(retailer.name);
          }}>
            <option value="">{tr("Alt loc / fără magazin salvat", "Other place / no saved store")}</option>
            {retailerId && !retailers.some(item => item.id === retailerId) && <option value={retailerId}>{place || tr("Magazin înregistrat anterior", "Previously recorded store")}</option>}
            {retailers.map(retailer => <option key={retailer.id} value={retailer.id}>{retailer.name}</option>)}
          </LabeledSelect>
          <LabeledInput label={tr("Magazin / Loc", "Store / Place")} value={place} maxLength={120} onChange={(event) => { setPlace(event.target.value); setRetailerId(""); }} />
          <LabeledSelect label={tr("Sursa", "Source")} value={source} onChange={(event) => setSource(event.target.value as PurchaseSource | "")}>
            <option value="">{tr("Nespecificată", "Unspecified")}</option>
            {Object.entries(SOURCE_LABELS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </LabeledSelect>
          <LabeledInput label={tr("Notă (opțional)", "Note (optional)")} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        </div>
      </Sheet>
      <Sheet open={removing !== null} onClose={() => setRemoving(null)} title={tr("Ștergi această cheltuială?", "Delete this expense?")} footer={
        <div className="flex gap-2">
          <Button className="flex-1 px-3" variant="secondary" disabled={busy} onClick={() => setRemoving(null)}>{tr("Anulează", "Cancel")}</Button>
          <Button className="flex-1 px-3" variant="danger" disabled={busy} onClick={async () => {
            if (!removing) return;
            const ok = await run(async (ctx) => { await deleteExpense(ctx, removing.id); return true; }, tr("Am șters cheltuiala.", "Expense deleted."));
            if (ok) setRemoving(null);
          }}>{tr("Șterge", "Delete")}</Button>
        </div>
      }><p className="break-words text-ink-2">{removing?.description}</p></Sheet>
    </>
  );
}
