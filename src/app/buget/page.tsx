"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AgainIcon, CalendarPlus, Camera, ChevronRight, Copy, Crown, Download, Heart, HouseIcon,
  JarIcon, MapPin, MealNoonIcon, MoreHorizontal, Pencil, Plus, PurseIcon, ReceiptIcon,
  RecipeBookIcon, Shapes, Tags,
} from "@/components/ui/icons";
import { IncomeSheet } from "@/components/budget/income-sheet";
import { BudgetEditorSheet, scopeLabel } from "@/components/budget/budget-editor-sheet";
import { ALL_SPEND, BudgetMonthPicker, budgetSplit, budgetViewHref, selectedBudgetMonth, selectMonthlyBudget } from "@/components/budget/budget-view";
import { CategoryDetailSheet } from "@/components/budget/category-detail-sheet";
import { BudgetNavigation } from "@/components/budget/navigation";
import { RecurringExpensesSheet } from "@/components/budget/recurring-expenses-sheet";
import { SavingsSection } from "@/components/budget/savings-section";
import { projectTransactions } from "@/components/budget/transactions";
import { dispatchCapture } from "@/components/capture/events";
import { AppShell } from "@/components/app/shell";
import { useApp } from "@/components/app/app-provider";
import { useLanguage } from "@/components/app/language-provider";
import { useData } from "@/components/app/hooks";
import { AddMark, Button, IconButton } from "@/components/ui/button";
import { AIProposalCard } from "@/components/ui/ai-proposal-card";
import { Sheet } from "@/components/ui/sheet";
import { createAiProposal, type AiProposal } from "@/lib/domain/ai-governance";
import { householdSavingsSummary } from "@/lib/domain/savings";
import { callAiAssistant, isCloudConfigured } from "@/lib/supabase/client";
import { BudgetBar, Card, DualBudgetBar, EmptyState, PageHeader, SectionTitle, Spinner } from "@/components/ui/misc";
import { LabeledSelect, Segmented } from "@/components/ui/fields";
import { BarList, ColumnChart } from "@/components/budget/charts";
import { listItems, owned, priceIndex, householdSpendRecords, visible } from "@/lib/services/queries";
import { budgetStatus, dailyBudgetAvailable, byCategory, byExpenseCategory, byRetailer, monthlyTotals, matchesScope, spendInPeriod, spendToCsv, sumAmounts, weeklyTotals, type BudgetStatus } from "@/lib/domain/budget";
import { incomeSummary } from "@/lib/domain/income";
import { actualSavingsInPeriod } from "@/lib/domain/promotions";
import { listTotals } from "@/lib/domain/shopping";
import { addMonths, formatMonth, formatShortDate, inPeriod, localDateOf, monthPeriod, startOfMonth, toISODate } from "@/lib/domain/dates";
import { formatRon, roundMoney, sumMoney } from "@/lib/domain/money";
import { normalize } from "@/lib/domain/search";
import { EXPENSE_CATEGORIES, type ExpenseCategoryId } from "@/lib/domain/expense-categories";
import { now } from "@/lib/clock";
import { count } from "@/lib/domain/text";
import type { Budget, BudgetScope } from "@/lib/domain/types";

const MONTHS_SHORT = ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "nov", "dec"];

/** Categoriile de cheltuieli primesc pictogramă; produsele și comercianții, inițială colorată. */
const EXPENSE_ICONS: Record<string, ReactNode> = {
  alimentatie: <MealNoonIcon size={18} />,
  educatie: <RecipeBookIcon size={18} />,
  haine: <Shapes size={18} />,
  transport: <PurseIcon size={18} />,
  locuinta: <HouseIcon size={18} />,
  sanatate: <Heart size={18} />,
  ingrijire: <JarIcon size={18} />,
  activitati: <CalendarPlus size={18} />,
  vacante: <MapPin size={18} />,
  abonamente: <AgainIcon size={18} />,
  cadouri: <Crown size={18} />,
  altele: <MoreHorizontal size={18} />,
  diverse: <Tags size={18} />,
  nealocat: <MoreHorizontal size={18} />,
};

function BudgetScreen({ captureTarget, captureRef }: { captureTarget: HTMLDivElement | null; captureRef: Ref<HTMLDivElement> }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const { mode } = useApp();
  const today = toISODate(now());
  const router = useRouter();
  const params = useSearchParams();
  const month = selectedBudgetMonth(params.get("luna"), today);
  const requestedBudget = params.get("buget");
  const [chartPeriod, setChartPeriod] = useState<"luni" | "saptamani">("luni");
  const split = budgetSplit(params.get("grup"));
  const [detail, setDetail] = useState<{ key: string; label: string } | null>(null);
  const [editing, setEditing] = useState<Budget | "nou" | null>(null);
  const [newBudgetDraft, setNewBudgetDraft] = useState<{ scope?: BudgetScope; name?: string } | null>(null);
  const [incomeOpen, setIncomeOpen] = useState(false);
  const [incomeInitialAdd, setIncomeInitialAdd] = useState(false);
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [aiBudgetOpen, setAiBudgetOpen] = useState(false);
  const [aiBudgetBusy, setAiBudgetBusy] = useState(false);
  const [aiBudgetError, setAiBudgetError] = useState<string | null>(null);
  const [aiBudgetProposal, setAiBudgetProposal] = useState<AiProposal<string[]> | null>(null);
  const fromFabRef = useRef(false);

  useEffect(() => {
    const handleIncome = () => {
      fromFabRef.current = true;
      setIncomeInitialAdd(true);
      setIncomeOpen(true);
    };
    window.addEventListener("camara:income", handleIncome);
    return () => window.removeEventListener("camara:income", handleIncome);
  }, []);

  function handleCloseIncome() {
    setIncomeOpen(false);
    if (fromFabRef.current) {
      fromFabRef.current = false;
      requestAnimationFrame(() => captureTarget?.querySelector("button")?.focus());
    }
  }

  const data = useData(async (ctx) => {
    const [spend, budgets, categories, retailers, lists, prices, transactions, manualExpenses, savingsGoals, savingsContributions, transactionItems] = await Promise.all([
      householdSpendRecords(ctx.db, ctx.householdId),
      owned(ctx.db, "budgets", ctx.householdId),
      visible(ctx.db, "product_categories", ctx.householdId),
      visible(ctx.db, "retailers", ctx.householdId),
      owned(ctx.db, "shopping_lists", ctx.householdId),
      priceIndex(ctx.db, ctx.householdId),
      owned(ctx.db, "shopping_transactions", ctx.householdId),
      owned(ctx.db, "manual_expenses", ctx.householdId),
      owned(ctx.db, "savings_goals", ctx.householdId),
      owned(ctx.db, "savings_contributions", ctx.householdId),
      owned(ctx.db, "shopping_transaction_items", ctx.householdId),
    ]);
    const open = await Promise.all(lists.filter(list => !list.archived_at).map(async list => {
      const items = await listItems(ctx.db, list.id);
      // The paid lines are already in spend. Estimate only amounts that have not been entered yet.
      return listTotals(items.filter(item => !item.checked || item.actual_price == null), prices, today);
    }));
    return {
      spend,
      transactions,
      manualExpenses,
      budgets: budgets.sort((a, b) => a.created_at.localeCompare(b.created_at)),
      categories: categories.sort((a, b) => a.sort_order - b.sort_order),
      retailers: retailers.sort((a, b) => a.name.localeCompare(b.name, "ro")),
      openEstimate: sumMoney(open.map((t) => t.remaining_estimate)),
      openUnknown: open.reduce((n, t) => n + t.unknown_price_count, 0),
      savingsGoals,
      savingsContributions,
      transactionItems,
      // Produsele din „Diverse” ale cumpărăturilor încheiate, de mutat (.tasks/016).
    };
  }, [today]);

  const view = useMemo(() => {
    if (!data) return null;
    const catMap = new Map(data.categories.map((c) => [c.id, c]));
    const retMap = new Map(data.retailers.map((r) => [r.id, r]));
    const period = monthPeriod(month);
    const prevPeriod = monthPeriod(addMonths(month, -1));
    const isCurrent = month === startOfMonth(today);
    const anchor = isCurrent ? today : period.to;
    const budget = selectMonthlyBudget(data.budgets, requestedBudget);
    const scopedSpend = budget ? data.spend.filter(item => matchesScope(item, budget, catMap)) : data.spend;
    const monthSpend = spendInPeriod(scopedSpend, period);
    const prevMonthSpend = spendInPeriod(scopedSpend, prevPeriod);
    const shoppingSpend = monthSpend.filter(item => !item.manual_expense_id);
    const prevShoppingSpend = prevMonthSpend.filter(item => !item.manual_expense_id);
    const chartSpend = scopedSpend.filter(item => localDateOf(item.purchased_at) <= anchor);
    const statuses = data.budgets.filter(b => b.active && (isCurrent || b.period === "lunar")).map(b => budgetStatus(b, data.spend, catMap, anchor));
    const budgetByCategory = new Map<string, (typeof statuses)[number]>();
    for (const status of statuses) {
      const scope = status.budget.scope;
      if (status.budget.period === "lunar" && scope.kind === "cheltuiala" && !budgetByCategory.has(scope.category_id)) {
        budgetByCategory.set(scope.category_id, status);
      }
    }
    const groups = split === "familie" ? byExpenseCategory(monthSpend, catMap)
      : split === "magazine" ? byRetailer(shoppingSpend, retMap) : byCategory(shoppingSpend, catMap);
    const prevGroups = split === "familie" ? byExpenseCategory(prevMonthSpend, catMap)
      : split === "magazine" ? byRetailer(prevShoppingSpend, retMap) : byCategory(prevShoppingSpend, catMap);
    const prevByKey = new Map(prevGroups.map(g => [g.key, g.amount]));
    const mainStatus = statuses.find(status => status.budget.id === budget?.id);
    const useOpenLists = isCurrent && (budget?.scope.kind === "familie" || budget?.scope.kind === "total") && (data.openEstimate > 0 || data.openUnknown > 0);
    const transactionRows = projectTransactions(monthSpend, data.transactions, Boolean(budget && budget.scope.kind !== "familie" && budget.scope.kind !== "total"))
      .filter(row => inPeriod(localDateOf(row.date), period));
    const total = sumAmounts(monthSpend);
    const prevTotal = sumAmounts(prevMonthSpend);
    const monthDeltaPct = prevTotal > 0 ? Math.round(((total - prevTotal) / prevTotal) * 100) : null;

    // Plățile manuale din luna anterioară care încă nu au fost înregistrate în luna curentă.
    const currentManualKeys = new Set(
      data.manualExpenses
        .filter(e => !e.deleted_at && inPeriod(e.spent_on, period))
        .map(e => `${e.category_id}:${normalize(e.description)}`),
    );
    const seenPrev = new Set<string>();
    const recurringCandidates = isCurrent
      ? data.manualExpenses
          .filter(e => !e.deleted_at && inPeriod(e.spent_on, prevPeriod))
          .sort((a, b) => b.spent_on.localeCompare(a.spent_on))
          .filter(e => {
            const k = `${e.category_id}:${normalize(e.description)}`;
            if (currentManualKeys.has(k) || seenPrev.has(k)) return false;
            seenPrev.add(k);
            return true;
          })
      : [];

    return {
      catMap, retMap, monthSpend, scopedSpend, statuses, mainStatus, useOpenLists,
      total, monthDeltaPct, recurringCandidates,
      splitTotal: sumAmounts(split === "familie" ? monthSpend : shoppingSpend),
      split: groups.filter(group => group.amount !== 0).map(group => {
        const related = split === "familie" && (!budget || budget.scope.kind === "familie" || budget.scope.kind === "cheltuiala") ? budgetByCategory.get(group.key) : undefined;
        const prevAmt = prevByKey.get(group.key) ?? 0;
        const catDelta = prevAmt > 0 ? Math.round(((group.amount - prevAmt) / prevAmt) * 100) : null;
        const deltaText = catDelta != null && catDelta !== 0 ? `${catDelta > 0 ? "+" : ""}${catDelta}% ${tr("față de luna trecută", "vs. last month")}` : undefined;
        const budgetText = related ? formatRon(Math.abs(related.remaining)) + (related.over ? tr(" peste bugetul categoriei", " over category budget") : tr(" rămași din bugetul categoriei", " left in category budget")) : undefined;
        return {
          key: group.key, label: group.label, value: group.amount,
          count: group.count,
          avatar: split === "familie"
            ? { initial: group.label.trim().charAt(0).toUpperCase() || "?", glyph: EXPENSE_ICONS[group.key] }
            : { initial: group.label.trim().charAt(0).toUpperCase() || "?" },
          detail: [budgetText, deltaText].filter(Boolean).join(" · ") || undefined,
        };
      }),
      months: monthlyTotals(chartSpend, anchor, 6).map(m => ({
        key: m.period.from, label: MONTHS_SHORT[Number(m.period.from.slice(5, 7)) - 1],
        value: m.amount, current: m.period.from === month,
        noData: !spendInPeriod(chartSpend, m.period).some((item) => item.amount != null),
      })),
      weeks: weeklyTotals(chartSpend, anchor, 8).map(w => ({
        key: w.period.from, label: formatShortDate(w.period.from).replace(/\.$/, ""),
        value: w.amount, current: w.period.to >= anchor,
        noData: !spendInPeriod(chartSpend, w.period).some((item) => item.amount != null),
      })),
      noAmount: monthSpend.filter(item => item.amount == null).length,
      txCount: transactionRows.length,
      pendingCount: transactionRows.filter(row => row.pending).length,
      period,
      actualPromoSavings: actualSavingsInPeriod(data.transactionItems ?? [], period),
    };
  }, [data, month, requestedBudget, split, today]);

  if (!data || !view) return <Spinner />;
  const names = { categories: new Map(data.categories.map(c => [c.id, c.name])), retailers: new Map(data.retailers.map(r => [r.id, r.name])) };
  const { mainStatus } = view;
  const { openEstimate, openUnknown } = data;
  const incomeBudget = selectMonthlyBudget(data.budgets, null);
  const basketStatus = view.useOpenLists ? mainStatus : undefined;
  const otherStatuses = view.statuses.filter(status => status !== mainStatus);
  const isCurrentMonth = month === startOfMonth(today);
  const scope = mainStatus?.budget.id ?? ALL_SPEND;

  function exportCsv(all: boolean) {
    const items = all ? data!.spend : view!.monthSpend;
    const csv = spendToCsv(items, view!.catMap, view!.retMap);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = all ? "camara-cheltuieli.csv" : `camara-cheltuieli-${month.slice(0, 7)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function openCategory(key: string) {
    const bar = view!.split.find((b) => b.key === key);
    if (bar) setDetail({ key: bar.key, label: bar.label });
  }

  function openCategoryBudget() {
    if (!detail) return;
    let scope: BudgetScope | undefined;
    if (split === "familie" && EXPENSE_CATEGORIES.some((c) => c.id === detail.key)) {
      scope = { kind: "cheltuiala", category_id: detail.key as ExpenseCategoryId };
    } else if (split === "categorii" && detail.key !== "_") {
      scope = { kind: "categorie", category_id: detail.key };
    } else if (split === "magazine" && !detail.key.startsWith("sursa:") && detail.key !== "_") {
      scope = { kind: "magazin", retailer_id: detail.key };
    }
    if (!scope) return;
    setNewBudgetDraft({ scope, name: `Buget ${detail.label}` });
    setDetail(null);
    setEditing("nou");
  }

  function renderBudgetCard(s: BudgetStatus) {
    const primary = s === mainStatus;
    const hasLists = s === basketStatus;
    const afterLists = hasLists && openEstimate > 0;
    const balance = afterLists ? roundMoney(s.remaining - openEstimate) : s.remaining;
    const balanceLabel = afterLists
      ? (openUnknown > 0 ? tr("Sold după costurile cunoscute", "Balance after known costs") : tr("Sold după cumpărăturile planificate", "Balance after planned shopping"))
      : balance < 0 ? tr("Depășire", "Over budget") : hasLists ? tr("Rămas înainte de cumpărături", "Remaining before shopping") : tr("Rămas", "Remaining");
    return (
      <div className={primary ? "bento-card-hero p-4 text-ink sm:p-5" : "bento-card p-4 sm:p-5"}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-sans text-lg font-semibold leading-snug">{s.budget.name}</p>
            <p className="text-xs text-ink-2">
              {scopeLabel(s.budget.scope, names)} · {s.budget.period === "lunar" ? formatMonth(s.period.from) : `${formatShortDate(s.period.from)} – ${formatShortDate(s.period.to)}`}
            </p>
          </div>
          {isCurrentMonth && <IconButton label={`${tr("Modifică bugetul", "Edit budget")} ${s.budget.name}`} onClick={() => setEditing(s.budget)} className="-mr-2 -mt-2">
            <Pencil size={18} />
          </IconButton>}
        </div>
        <dl className={`mt-4 grid gap-x-3 gap-y-3 tabular ${hasLists ? "grid-cols-2 sm:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)]" : "grid-cols-1 sm:grid-cols-2"}`}>
          <div className={hasLists ? "col-span-2 min-w-0 sm:col-span-1" : "min-w-0"}>
            <dt className="text-sm font-medium text-ink-2">{balanceLabel}</dt>
            <dd className={`mt-1 wrap-anywhere font-bold leading-tight tracking-tight ${primary ? "text-3xl" : "text-2xl"} ${balance < 0 ? "text-accent" : "text-ink"}`}>
              {formatRon(Math.abs(balance))} <span className={balance < 0 ? "text-sm font-medium" : "sr-only"}>{balance < 0 ? tr("peste buget", "over budget") : tr("rămași", "remaining")}</span>
            </dd>
            <dd className="text-xs text-ink-2">{tr("din", "of")} {formatRon(s.budget.amount)}</dd>
          </div>
          <div className={`min-w-0 ${hasLists ? "border-l pl-3" : "border-t pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3"} ${primary ? "border-meal-hero-border" : "border-line"}`}>
            <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
              {s === basketStatus && openEstimate > 0 && <span aria-hidden className={`h-2 w-2 rounded-full ${s.over ? "bg-accent" : "bg-secondary"}`} />}
              {s.budget.period === "lunar" ? tr("Cheltuit în lună", "Spent this month") : tr("Cheltuit în săptămână", "Spent this week")}
            </dt>
            <dd className="mt-1 wrap-anywhere text-lg font-semibold leading-tight">{formatRon(s.spent)}</dd>
            {primary && view!.monthDeltaPct != null && view!.monthDeltaPct !== 0 && (
              <dd className={`mt-0.5 text-xs font-medium ${view!.monthDeltaPct > 0 ? "text-accent" : "text-info"}`}>
                {view!.monthDeltaPct > 0 ? `+${view!.monthDeltaPct}%` : `${view!.monthDeltaPct}%`} {tr("față de luna trecută", "vs. last month")}
              </dd>
            )}
          </div>
          {s === basketStatus && (
            <div className={`min-w-0 border-l pl-3 ${primary ? "border-meal-hero-border" : "border-line"}`}>
              <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
                {openEstimate > 0 && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-tertiary" />}
                {tr("Liste deschise", "Open lists")}
              </dt>
              <dd className="mt-1 wrap-anywhere text-lg font-semibold leading-tight">
                {openEstimate === 0 && openUnknown > 0 ? tr("Necunoscut", "Unknown") : formatRon(openEstimate)}
              </dd>
            </div>
          )}
        </dl>
        <div className="mt-4">
          {s === basketStatus && openEstimate > 0 ? (
            <DualBudgetBar spent={s.spent} pending={openEstimate} total={s.budget.amount} label={`${s.budget.name}: ${tr("cheltuit și coșul de acum", "spent and current basket")}`} />
          ) : (
            <BudgetBar pct={s.used_pct} label={`${s.budget.name}: ${s.used_pct}% ${tr("folosit", "used")}`} />
          )}
        </div>
        {!isCurrentMonth && <p className="mt-3 text-xs text-ink-2">{tr("Calculat cu plafonul configurat acum.", "Calculated with your current budget limit.")}</p>}
        {s === basketStatus && <p className="mt-3 text-sm text-ink-2">
          {openUnknown > 0 && <>{tr("Estimare parțială", "Partial estimate")} · {locale === "en" ? `${openUnknown} ${openUnknown === 1 ? "item" : "items"}` : count(openUnknown, "produs", "produse")} {tr("fără preț cunoscut.", "without a known price.")} </>}
          <Link href="/cumparaturi/" className="inline-flex min-h-11 items-center font-medium text-brand hover:underline">{tr("Deschide cumpărăturile", "Open shopping")} <ChevronRight size={16} aria-hidden /></Link>
        </p>}
        <div className="mt-2.5 flex flex-wrap gap-2">
          {primary && isCurrentMonth && balance >= 0 && !(s === basketStatus && openUnknown > 0) && (
            <p className="inline-flex items-center rounded-full bg-surface px-3 py-1 text-xs font-medium text-ink-2 tabular">{tr("Disponibil pe zi până la finalul lunii", "Available per day until month end")} · ≈ {formatRon(dailyBudgetAvailable(balance, today))}</p>
          )}
          {primary && isCurrentMonth && s.budget.period === "lunar" && (() => {
            const [y, m, d] = today.split("-").map(Number);
            const daysInMonth = new Date(y!, m!, 0).getDate();
            const monthElapsedPct = Math.round((d! / daysInMonth) * 100);
            const usedRounded = Math.round(s.used_pct);
            const tone = usedRounded > monthElapsedPct + 10 ? "bg-accent-soft text-accent" : usedRounded > monthElapsedPct ? "bg-warn-soft text-warn" : "bg-info-soft text-info";
            return (
              <p className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${tone}`}>
                {tr(`Ai folosit ${usedRounded}% din buget în ziua ${d} din ${daysInMonth}`, `Used ${usedRounded}% of budget on day ${d} of ${daysInMonth}`)}
              </p>
            );
          })()}
          {primary && isCurrentMonth && s.projected != null && (
            <p className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tabular ${s.projected > s.budget.amount ? "bg-accent-soft text-accent" : "bg-surface text-info"}`}>
              {tr("Estimat", "Projected")} ~{formatRon(s.projected)} {tr("la final de lună", "by month end")}
            </p>
          )}
        </div>
        {s.items_without_amount > 0 && <p className="mt-2 text-xs text-warn">{s.items_without_amount === 1 ? tr("Un produs cumpărat nu are preț", "One purchased item has no price") : `${locale === "en" ? `${s.items_without_amount} purchased items have no price` : `${count(s.items_without_amount, "produs", "produse")} cumpărate nu au preț`}`}. {tr("Totalurile declarate ale bonurilor sunt incluse.", "Declared receipt totals are included.")}</p>}
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title={tr("Buget", "Budget")}
        captureRef={captureRef}
      />
      <BudgetNavigation active="rezumat" transactionsHref={budgetViewHref("/buget/tranzactii/", month, scope, { split })} />

      <BudgetMonthPicker month={month} currentMonth={startOfMonth(today)} onChange={next => router.replace(budgetViewHref("/buget/", next, requestedBudget ?? undefined, { split }), { scroll: false })} />
      {data.budgets.filter(budget => budget.active && budget.period === "lunar").length > 1 && <div className="mb-4">
        <LabeledSelect label={tr("Buget și domeniu", "Budget & scope")} value={scope} onChange={event => router.replace(budgetViewHref("/buget/", month, event.target.value, { split }), { scroll: false })}>
          <option value={ALL_SPEND}>{tr("Toate cheltuielile gospodăriei", "All household expenses")}</option>
          {data.budgets.filter(budget => budget.active && budget.period === "lunar").map(budget =>
            <option key={budget.id} value={budget.id}>{budget.name} · {scopeLabel(budget.scope, names)}</option>
          )}
        </LabeledSelect>
      </div>}

      <IncomeSheet
        open={incomeOpen}
        onClose={handleCloseIncome}
        budget={incomeBudget?.scope.kind === "familie" || incomeBudget?.scope.kind === "total" ? incomeBudget : undefined}
        initialAdd={incomeInitialAdd}
      />

      {isCurrentMonth && data.budgets.length === 0 ? (
        <EmptyState icon={<PurseIcon size={32} />} title={tr("Setează un buget", "Set a budget")} action={<Button onClick={() => { setNewBudgetDraft(null); setEditing("nou"); }}>{tr("Setează bugetul lunar", "Set monthly budget")}</Button>}>
          {tr("Spune cât vrei să cheltui pe lună (sau pe săptămână, la piață, la un anumit magazin) și urmărești cum te încadrezi, chiar din magazin.", "Set how much you want to spend monthly (or weekly, at the market, or at a store) and track your pace right from the store.")}
        </EmptyState>
      ) : null}

      {mainStatus && renderBudgetCard(mainStatus)}

      {!mainStatus && <div className="mt-3 rounded-[24px] bg-meal-hero p-5 text-ink shadow-card">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-ink-2">{tr("Cheltuit în lună", "Spent this month")}</p>
            <p className="mt-1 text-3xl font-bold tracking-tight tabular">{formatRon(view.total)}</p>
          </div>
          {view.monthDeltaPct != null && view.monthDeltaPct !== 0 && (
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${view.monthDeltaPct > 0 ? "bg-accent-soft text-accent" : "bg-surface text-info"}`}>
              {view.monthDeltaPct > 0 ? `+${view.monthDeltaPct}%` : `${view.monthDeltaPct}%`} {tr("față de luna trecută", "vs. last month")}
            </span>
          )}
        </div>
      </div>}

      {isCurrentMonth && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon={<Plus size={16} />} onClick={() => dispatchCapture({ mode: "manual" })}>
            {tr("Cheltuială", "Expense")}
          </Button>
          <Button size="sm" variant="secondary" icon={<Camera size={16} />} onClick={() => dispatchCapture({ mode: "scan" })}>
            {tr("Scanează bon", "Scan receipt")}
          </Button>
          {view.recurringCandidates.length > 0 && (
            <Button size="sm" variant="outlined" icon={<Copy size={15} />} onClick={() => setRecurringOpen(true)}>
              {tr("Preia plăți fixe", "Import recurring")} ({view.recurringCandidates.length})
            </Button>
          )}
        </div>
      )}

      {isCurrentMonth && incomeBudget?.income_sources && incomeBudget.income_sources.length > 0 && (() => {
        const incSum = incomeSummary(incomeBudget.income_sources, incomeBudget.amount);
        return (
          <Card aria-label={tr("Venituri lunare", "Monthly income")} as="section" className="mt-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-xs font-medium text-ink-2">{tr("Venituri și alocare", "Income & allocation")}</span>
                <span className="text-base font-bold text-ink tabular-nums">
                  {formatRon(incSum.total)} <span className="text-xs font-normal text-ink-2">{tr("venituri", "income")}</span>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className={`text-xs font-semibold tabular ${incSum.unallocated < 0 ? "text-accent" : "text-info"}`}>
                  {formatRon(Math.abs(incSum.unallocated))} {incSum.unallocated < 0 ? tr("peste venituri", "over income") : tr("nealocați", "unallocated")}
                </span>
                <IconButton
                  label={tr("Modifică veniturile și alocarea", "Edit income & allocation")}
                  onClick={() => {
                    setIncomeInitialAdd(false);
                    setIncomeOpen(true);
                  }}
                >
                  <Pencil size={15} />
                </IconButton>
              </div>
            </div>
            <ul className="mt-2 space-y-1 border-t border-line/70 pt-2">
              {incomeBudget.income_sources.map((source, index) => (
                <li key={index} className="flex justify-between gap-3 text-xs text-ink-2">
                  <span className="min-w-0 truncate">{source.name}</span>
                  <span className="shrink-0 tabular">{formatRon(source.amount)}</span>
                </li>
              ))}
            </ul>
          </Card>
        );
      })()}

      <Link href={budgetViewHref("/buget/tranzactii/", month, scope, { split })} className="app-card mt-3 flex min-h-12 items-center justify-between gap-3 px-4 py-3 transition-colors duration-150 ease-out hover:bg-surface-2/40 active:bg-surface-2">
        <span className="flex items-center gap-2 font-medium"><ReceiptIcon size={18} strokeWidth={1.75} /> {tr("Tranzacții", "Transactions")}</span>
        <span className="flex items-center gap-1 text-sm text-ink-2 tabular">{locale === "en" ? `${view.txCount} ${view.txCount === 1 ? "transaction" : "transactions"}` : count(view.txCount, "tranzacție", "tranzacții")} <ChevronRight size={18} strokeWidth={1.75} className="text-ink-3" /></span>
      </Link>
      {view.pendingCount > 0 && <p className="mt-2 text-xs text-ink-2">{tr("Totalul include sumele înregistrate pentru produse bifate din liste deschise.", "Total includes recorded amounts for checked items in open lists.")}</p>}

      {view.split.length > 0 || view.txCount > 0 || view.months.some((m) => !m.noData) ? (
        <>
          <SectionTitle>{tr("Detalii cheltuieli", "Spending breakdown")}</SectionTitle>
          <div className="mb-3">
            <Segmented
              label={tr("Împarte după", "Group by")}
              value={split}
              onChange={next => router.replace(budgetViewHref("/buget/", month, requestedBudget ?? undefined, { split: next }), { scroll: false })}
              options={[
                { value: "familie", label: tr("Familie", "Family") },
                { value: "categorii", label: tr("Produse", "Products") },
                { value: "magazine", label: tr("Magazine", "Stores") },
              ]}
            />
            {split !== "familie" && <p className="mt-1.5 text-xs text-ink-2">{tr("Aceste grupe includ doar cumpărături.", "These groups include shopping only.")}</p>}
          </div>
          <Card className="p-4">
            <p className="mb-3 text-sm font-medium text-ink">
              {split === "magazine" ? `${tr("Cheltuieli la comercianți în", "Spending by store in")} ${formatMonth(month)}` : `${tr("Cheltuieli totale în", "Total spending in")} ${formatMonth(month)}`}
            </p>
            {view.split.length === 0 ? <p className="text-sm text-ink-2">{tr("Nicio cheltuială în", "No expenses in")} {formatMonth(month)}.</p>
              : <BarList bars={view.split} total={view.splitTotal} onSelect={openCategory}
                hrefFor={key => budgetViewHref("/buget/tranzactii/", month, scope, { key, split })} />}
            {view.noAmount > 0 && <p className="mt-3 text-xs text-ink-2">{locale === "en" ? `${view.noAmount} ${view.noAmount === 1 ? "item" : "items"} without individual price` : count(view.noAmount, "produs fără preț individual", "produse fără preț individual")}. {tr("Totalurile declarate ale bonurilor sunt incluse.", "Declared receipt totals are included.")}</p>}
          </Card>

          <details className="group/trend app-card mt-4">
            <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
              <span>{tr("Evoluția cheltuielilor", "Spending trend")}</span>
              <span className="text-xs font-normal text-ink-2 group-open/trend:hidden">{tr("Vezi graficul", "Show chart")}</span>
            </summary>
            <div className="border-t border-line p-4">
              <Segmented label={tr("Perioada graficului", "Chart period")} value={chartPeriod} onChange={setChartPeriod} options={[
                { value: "luni", label: tr("Luni", "Months") }, { value: "saptamani", label: tr("Săptămâni", "Weeks") },
              ]} />
              <ColumnChart
                key={chartPeriod}
                bars={chartPeriod === "luni" ? view.months : view.weeks}
                title={chartPeriod === "luni" ? tr("Cheltuieli pe lună", "Monthly spending") : tr("Cheltuieli pe săptămână", "Weekly spending")}
                reference={chartPeriod === "luni" && mainStatus?.budget.period === "lunar" ? { value: mainStatus.budget.amount, label: `${tr("Plafon", "Limit")} ${formatRon(mainStatus.budget.amount)}` } : undefined}
              />
              <p className="text-xs text-ink-2">{chartPeriod === "luni" ? tr("6 luni, inclusiv luna selectată", "6 months, including the selected month") : tr("8 săptămâni, până la ultima săptămână cuprinsă în perioada selectată", "8 weeks, up to the last week in the selected period")}.</p>
            </div>
          </details>
        </>
      ) : (
        <Card className="mt-4 p-4 text-sm text-ink-2">
          <p className="font-medium text-ink">{tr("Încă nu ai cheltuieli înregistrate", "No expenses recorded yet")}</p>
          <p className="mt-1">
            {tr(
              "Adaugă o cheltuială sau scanează primul bon — aici vor apărea automat împărțirea pe categorii și evoluția lunară.",
              "Add an expense or scan your first receipt — category breakdown and monthly trends will appear here automatically.",
            )}
          </p>
        </Card>
      )}

      {otherStatuses.length > 0 && <SectionTitle>{tr("Alte bugete", "Other budgets")}</SectionTitle>}
      {otherStatuses.map(status => (
        <details key={status.budget.id} className="app-card mb-2">
          <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-medium">{status.budget.name} · {formatRon(status.spent)} {tr("cheltuiți", "spent")}</summary>
          <div className="px-3 pb-3">{renderBudgetCard(status)}</div>
        </details>
      ))}
      {isCurrentMonth && data.budgets.length > 0 && <Button className="mt-2" variant="ghost" icon={<AddMark size={16} />} onClick={() => { setNewBudgetDraft(null); setEditing("nou"); }}>{tr("Adaugă un buget", "Add a budget")}</Button>}

      <SavingsSection
        goals={data.savingsGoals ?? []}
        contributions={data.savingsContributions ?? []}
        period={view.period}
        today={today}
        actualPromoSavings={view.actualPromoSavings}
      />

      {/* Fără flex-1 în coloană: butoanele își păstrează înălțimea de 44 px. */}
      <div className="mt-6 grid grid-cols-2 gap-2">
        {mode === "cloud" && isCloudConfigured && view.total > 0 && (
          <Button
            variant="secondary"
            block
            className="col-span-2"
            onClick={async () => {
              if (mode !== "cloud" || !isCloudConfigured) return;
              setAiBudgetOpen(true);
              if (aiBudgetBusy) return;
              setAiBudgetBusy(true);
              setAiBudgetError(null);
              try {
                const savings = householdSavingsSummary(data.savingsGoals ?? [], data.savingsContributions ?? [], view.period);
                const res = await callAiAssistant({
                  kind: "budget_summary",
                  month: formatMonth(month),
                  totalSpent: view.total,
                  budgetAmount: mainStatus?.budget.amount ?? null,
                  prevTotalSpent: null,
                  topCategories: view.split.slice(0, 3).map((s) => ({ label: s.label, amount: s.value })),
                  actualPromoSavings: view.actualPromoSavings,
                  totalSaved: savings.total_saved,
                });
                if (!res.ok) throw new Error("Nu am putut genera analiza AI acum.");
                const raw = (await res.json()) as {
                  summary: string;
                  confidence: "ridicata" | "medie" | "scazuta";
                  insights: string[];
                };
                setAiBudgetProposal(
                  createAiProposal({
                    title: `Analiză buget · ${formatMonth(month)}`,
                    summary: raw.summary || "Rezumat financiar lunar generat pe baza datelor tale.",
                    sources: [
                      `Total cheltuit: ${formatRon(view.total)}`,
                      `Top categorii: ${view.split.slice(0, 3).map((s) => s.label).join(", ") || "—"}`,
                      `Economii reale din promoții: ${formatRon(view.actualPromoSavings)}`,
                    ],
                    confidence: raw.confidence,
                    uncertainty_note: "Observații orientative bazate doar pe cheltuielile înregistrate în aplicație.",
                    possible_errors: ["Cheltuielile neintroduse sau fără bon nu sunt incluse în analiză."],
                    data: raw.insights ?? [],
                  }),
                );
              } catch (e) {
                setAiBudgetError(e instanceof Error ? e.message : "Nu am putut genera analiza AI.");
              } finally {
                setAiBudgetBusy(false);
              }
            }}
          >
            Analiză lunară (AI)
          </Button>
        )}
        <Link href="/buget/preturi/" className="col-span-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-secondary-container text-[15px] font-medium text-on-secondary-container transition duration-150 ease-out hover:brightness-95 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          <Tags size={18} /> {tr("Prețuri și comparații", "Prices & comparisons")}
        </Link>
        {data.spend.length > 0 && (
          <>
            <Button variant="secondary" block className="px-2" icon={<Download size={18} />} onClick={() => exportCsv(false)} disabled={view.monthSpend.length === 0}>
              {tr("Exportă luna", "Export month")}
            </Button>
            <Button variant="secondary" block className="px-2" icon={<Download size={18} />} onClick={() => exportCsv(true)}>
              {tr("Exportă tot", "Export all")}
            </Button>
          </>
        )}
      </div>

      <CategoryDetailSheet
        open={detail !== null}
        onClose={() => setDetail(null)}
        categoryKey={detail?.key ?? ""}
        label={detail?.label ?? ""}
        split={split}
        month={month}
        spend={view.scopedSpend}
        categories={view.catMap}
        retailers={view.retMap}
        onSetBudget={detail && ((split === "familie" && EXPENSE_CATEGORIES.some((c) => c.id === detail.key)) || (split === "categorii" && detail.key !== "_") || (split === "magazine" && !detail.key.startsWith("sursa:") && detail.key !== "_")) ? openCategoryBudget : undefined}
      />

      <BudgetEditorSheet
        editing={editing}
        onClose={() => { setEditing(null); setNewBudgetDraft(null); }}
        categories={data.categories}
        retailers={data.retailers}
        isFirstBudget={data.budgets.length === 0}
        initialScope={newBudgetDraft?.scope}
        initialName={newBudgetDraft?.name}
        onOpenIncome={() => {
          setIncomeInitialAdd(false);
          setIncomeOpen(true);
        }}
      />

      <RecurringExpensesSheet
        open={recurringOpen}
        onClose={() => setRecurringOpen(false)}
        candidates={view.recurringCandidates}
        today={today}
      />

      <Sheet open={aiBudgetOpen} onClose={() => setAiBudgetOpen(false)} title="Analiză lunară AI">
        {aiBudgetBusy ? (
          <Spinner />
        ) : aiBudgetError ? (
          <p role="alert" className="text-sm text-accent">{aiBudgetError}</p>
        ) : aiBudgetProposal ? (
          <AIProposalCard
            proposal={aiBudgetProposal}
            confirmLabel="Am înțeles"
            onConfirm={() => setAiBudgetOpen(false)}
          >
            <ul className="list-disc space-y-1.5 pl-4 text-xs text-ink">
              {aiBudgetProposal.data.map((insight) => (
                <li key={insight}>{insight}</li>
              ))}
            </ul>
          </AIProposalCard>
        ) : null}
      </Sheet>
    </>
  );
}

export default function Page() {
  const [captureTarget, setCaptureTarget] = useState<HTMLDivElement | null>(null);

  return (
    <AppShell captureTarget={captureTarget} mainClassName="budget-overview">
      <Suspense fallback={<Spinner />}><BudgetScreen captureTarget={captureTarget} captureRef={setCaptureTarget} /></Suspense>
    </AppShell>
  );
}
