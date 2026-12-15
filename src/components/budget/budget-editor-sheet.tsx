"use client";

import { useState } from "react";
import { Trash2 } from "@/components/ui/icons";
import { useAction } from "@/components/app/hooks";
import { useLanguage } from "@/components/app/language-provider";
import { Button } from "@/components/ui/button";
import { LabeledInput, LabeledSelect, Segmented } from "@/components/ui/fields";
import { Sheet } from "@/components/ui/sheet";
import { createBudget, deleteBudget, updateBudget } from "@/lib/services/money";
import { currencyUnitLabel, parseMoney } from "@/lib/domain/money";
import { EXPENSE_CATEGORIES, type ExpenseCategoryId } from "@/lib/domain/expense-categories";
import type { Budget, BudgetPeriod, BudgetScope, ProductCategory, PurchaseSource, Retailer } from "@/lib/domain/types";

export type ScopeKind = BudgetScope["kind"];

export interface BudgetEditorSheetProps {
  editing: Budget | "nou" | null;
  onClose: () => void;
  categories: ProductCategory[];
  retailers: Retailer[];
  isFirstBudget: boolean;
  initialScope?: BudgetScope;
  initialName?: string;
  onOpenIncome?: () => void;
}

export function scopeLabel(
  scope: BudgetScope,
  names: { categories: Map<string, string>; retailers: Map<string, string> },
): string {
  switch (scope.kind) {
    case "familie":
      return "Toate cheltuielile familiei";
    case "cheltuiala":
      return EXPENSE_CATEGORIES.find((category) => category.id === scope.category_id)?.name ?? "Categorie de cheltuieli";
    case "total":
      return "Toate cumpărăturile";
    case "alimente":
      return "Doar alimente";
    case "nealimentare":
      return "Casă și igienă (nealimentare)";
    case "sursa":
      return scope.source === "piata" ? "Piață și producători locali" : "Supermarket";
    case "categorie":
      return names.categories.get(scope.category_id) ?? "Categorie";
    case "magazin":
      return names.retailers.get(scope.retailer_id) ?? "Magazin";
  }
}

function BudgetEditorForm({
  editing,
  onClose,
  categories,
  retailers,
  isFirstBudget,
  initialScope,
  initialName,
  onOpenIncome,
}: BudgetEditorSheetProps & { editing: Budget | "nou" }) {
  const { locale, currency } = useLanguage();
  const unit = currencyUnitLabel(currency, locale);
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const { run, busy } = useAction();
  const [fName, setFName] = useState(() => (editing === "nou" ? (initialName ?? (isFirstBudget ? tr("Bugetul lunii", "Monthly budget") : "")) : editing.name));
  const [fAmount, setFAmount] = useState(() => (editing === "nou" ? "" : editing.amount.toFixed(2).replace(".", ",")));
  const [fPeriod, setFPeriod] = useState<BudgetPeriod>(() => (editing === "nou" ? "lunar" : editing.period));
  const seedScope = editing === "nou" ? initialScope : editing.scope;
  const [fKind, setFKind] = useState<ScopeKind>(() => seedScope?.kind ?? "familie");
  const [fValue, setFValue] = useState(() =>
    !seedScope
      ? ""
      : seedScope.kind === "sursa"
        ? seedScope.source
        : seedScope.kind === "categorie" || seedScope.kind === "cheltuiala"
          ? seedScope.category_id
          : seedScope.kind === "magazin"
            ? seedScope.retailer_id
            : "",
  );
  const [formError, setFormError] = useState<string | null>(null);

  const names = {
    categories: new Map(categories.map((c) => [c.id, c.name])),
    retailers: new Map(retailers.map((r) => [r.id, r.name])),
  };

  async function save() {
    const amount = parseMoney(fAmount);
    if (amount == null || amount <= 0) return setFormError(tr("Scrie suma bugetului, de exemplu 2500.", "Enter the budget amount, e.g. 2500."));
    let scope: BudgetScope;
    if (fKind === "sursa") scope = { kind: "sursa", source: (fValue || "piata") as PurchaseSource };
    else if (fKind === "categorie") {
      if (!fValue) return setFormError(tr("Alege categoria.", "Choose a category."));
      scope = { kind: "categorie", category_id: fValue };
    } else if (fKind === "cheltuiala") {
      if (!fValue || !EXPENSE_CATEGORIES.some((category) => category.id === fValue)) return setFormError(tr("Alege categoria.", "Choose a category."));
      scope = { kind: "cheltuiala", category_id: fValue as ExpenseCategoryId };
    } else if (fKind === "magazin") {
      if (!fValue) return setFormError(tr("Alege magazinul.", "Choose a store."));
      scope = { kind: "magazin", retailer_id: fValue };
    } else scope = { kind: fKind };
    const input = { name: fName || scopeLabel(scope, names), period: fPeriod, scope, amount };
    const ok = await run(async (ctx) => {
      if (editing === "nou") await createBudget(ctx, input);
      else await updateBudget(ctx, (editing as Budget).id, input);
      return true;
    }, tr("Am salvat bugetul.", "Budget saved."));
    if (ok) onClose();
  }

  return (
    <Sheet
      open={true}
      onClose={onClose}
      title={editing === "nou" ? tr("Buget nou", "New budget") : tr("Modifică bugetul", "Edit budget")}
      footer={
        <div className="flex gap-2">
          {editing !== "nou" && (
            <Button
              variant="danger"
              icon={<Trash2 size={18} />}
              disabled={busy}
              onClick={async () => {
                const ok = await run((ctx) => deleteBudget(ctx, (editing as Budget).id), tr("Am șters bugetul.", "Budget deleted."));
                if (ok) onClose();
              }}
            >
              {tr("Șterge", "Delete")}
            </Button>
          )}
          <Button className="min-w-0 flex-1 px-3" onClick={save} disabled={busy}>
            {tr("Salvează", "Save")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <LabeledInput
          label={tr(`Suma (${unit})`, `Amount (${currency})`)}
          inputMode="decimal"
          value={fAmount}
          onChange={(e) => {
            setFAmount(e.target.value);
            setFormError(null);
          }}
          placeholder={tr("ex. 2500", "e.g. 2500")}
          autoFocus
          error={formError}
        />
        <Segmented<BudgetPeriod>
          label={tr("Perioada", "Period")}
          value={fPeriod}
          onChange={setFPeriod}
          options={[
            { value: "lunar", label: tr("Pe lună", "Monthly") },
            { value: "saptamanal", label: tr("Pe săptămână", "Weekly") },
          ]}
        />
        <LabeledSelect
          label={tr("Pentru", "For")}
          value={fKind}
          onChange={(e) => {
            setFKind(e.target.value as ScopeKind);
            setFValue("");
          }}
        >
          <option value="familie">{tr("Toate cheltuielile familiei", "All family expenses")}</option>
          <option value="cheltuiala">{tr("O categorie de cheltuieli", "An expense category")}</option>
          <option value="total">{tr("Toate cumpărăturile", "All shopping")}</option>
          <option value="alimente">{tr("Doar alimente", "Food only")}</option>
          <option value="nealimentare">{tr("Casă și igienă (nealimentare)", "Home & hygiene (non-food)")}</option>
          <option value="sursa">{tr("Supermarket sau piață", "Supermarket or market")}</option>
          <option value="categorie">{tr("O categorie", "A category")}</option>
          <option value="magazin">{tr("Un magazin", "A store")}</option>
        </LabeledSelect>
        {fKind === "sursa" && (
          <LabeledSelect label={tr("Sursa", "Source")} value={fValue || "piata"} onChange={(e) => setFValue(e.target.value)}>
            <option value="supermarket">Supermarket</option>
            <option value="piata">{tr("Piață și producători locali", "Market & local producers")}</option>
            <option value="alta">{tr("Altă sursă", "Other source")}</option>
          </LabeledSelect>
        )}
        {fKind === "cheltuiala" && (
          <LabeledSelect label={tr("Categoria", "Category")} value={fValue} onChange={(event) => setFValue(event.target.value)}>
            <option value="">{tr("Alege…", "Choose…")}</option>
            {EXPENSE_CATEGORIES.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </LabeledSelect>
        )}
        {fKind === "categorie" && (
          <LabeledSelect label={tr("Categoria", "Category")} value={fValue} onChange={(e) => setFValue(e.target.value)}>
            <option value="">{tr("Alege…", "Choose…")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </LabeledSelect>
        )}
        {fKind === "magazin" && (
          <LabeledSelect label={tr("Magazinul", "Store")} value={fValue} onChange={(e) => setFValue(e.target.value)}>
            <option value="">{tr("Alege…", "Choose…")}</option>
            {retailers.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </LabeledSelect>
        )}
        <LabeledInput
          label={tr("Nume (opțional)", "Name (optional)")}
          value={fName}
          onChange={(e) => setFName(e.target.value)}
          maxLength={60}
          placeholder={tr("ex. Piața din weekend", "e.g. Weekend market")}
        />
        {fKind === "familie" && onOpenIncome && (
          <div className="pt-1">
            <Button
              type="button"
              variant="secondary"
              block
              onClick={() => {
                onClose();
                onOpenIncome();
              }}
            >
              {tr("Configurează veniturile lunare", "Configure monthly income")}
            </Button>
          </div>
        )}
        <p className="text-xs text-ink-2">
          {tr("Bugetul e suma planificată. Cheltuiala reală include plățile manuale și produsele bifate la cumpărături, potrivit categoriei alese.", "The budget is your planned limit. Actual spending includes manual payments and checked shopping items for the chosen category.")}
        </p>
      </div>
    </Sheet>
  );
}

export function BudgetEditorSheet(props: BudgetEditorSheetProps) {
  if (!props.editing) return null;
  const key = props.editing === "nou" ? "nou" : props.editing.id;
  return <BudgetEditorForm key={key} {...props} editing={props.editing} />;
}
