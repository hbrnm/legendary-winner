"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AgainIcon, Archive, ArrowLeft, ChevronDown, Copy, MoreHorizontal, NotebookIcon, Pencil, ReceiptIcon, Scale, SlidersHorizontal, Store, Trash2 } from "@/components/ui/icons";
import { useActiveShoppingList } from "@/components/shopping/active-list-provider";
import { ListSwitcher } from "@/components/shopping/list-switcher";
import { AppShell } from "@/components/app/shell";
import { useAction, useData } from "@/components/app/hooks";
import { useApp } from "@/components/app/app-provider";
import { ProductSearch, type PickedProduct } from "@/components/shopping/product-search";
import { ItemSheet } from "@/components/shopping/item-sheet";
import { LoyaltyCardsSheet } from "@/components/shopping/loyalty-cards-sheet";
import { AddMark, Button, IconButton } from "@/components/ui/button";
import { Badge, Chip, ChipGroup, EmptyState, Spinner, PageTitle } from "@/components/ui/misc";
import { AllergenStatusBadge } from "@/components/ui/allergen-badge";
import { evaluateProductAllergens } from "@/lib/domain/allergens";
import { ConfirmSheet, Sheet } from "@/components/ui/sheet";
import { LabeledInput, LabeledSelect, Segmented } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { useLanguage } from "@/components/app/language-provider";
import { listItems, owned, priceIndex, householdSpendRecords, visible } from "@/lib/services/queries";
import * as shop from "@/lib/services/shopping";
import { createVariant } from "@/lib/services/catalog";
import { variantLabel, variantsOf } from "@/lib/domain/variants";
import { compareRetailers, estimateFlag, groupByCategory, lineEstimate, listTotals, quickSuggestions, recommendRetailer } from "@/lib/domain/shopping";
import { estimateListSavings, promoLabel } from "@/lib/domain/promotions";
import { budgetStatus, SOURCE_LABELS } from "@/lib/domain/budget";
import { formatQuantity } from "@/lib/domain/units";
import { dispatchCapture } from "@/components/capture/events";
import { formatRon, parseMoney } from "@/lib/domain/money";
import { count } from "@/lib/domain/text";
import { toISODate } from "@/lib/domain/dates";
import { now } from "@/lib/clock";
import type { Retailer, ShoppingListItem } from "@/lib/domain/types";
import type { PriceIndex } from "@/lib/domain/pricing";

function ListScreen() {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const {activeListId,selectList,ready}=useActiveShoppingList();
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const toast = useToast();
  const { run, busy } = useAction();
  const { variantsEnabled } = useApp();
  const [groupBy, setGroupBy] = useState<"raioane" | "magazine">("raioane");
  const [shopMode, setShopMode] = useState<"planificare" | "magazin">("planificare");
  const [editing, setEditing] = useState<{ id: string; focusPrice: boolean } | null>(null);
  const [menu, setMenu] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [cardsOpen, setCardsOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState("");
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const savingTitle = useRef(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [finishing, setFinishing] = useState(false);
  useEffect(() => {
    const returnToCheckout = (event: Event) => {
      const request = (event as CustomEvent<{ listId: string }>).detail;
      if (request?.listId === id) setFinishing(true);
    };
    window.addEventListener("camara:checkout", returnToCheckout);
    return () => window.removeEventListener("camara:checkout", returnToCheckout);
  }, [id]);
  const [placeFilter, setPlaceFilter] = useState<string | null>(null);
  const [details, setDetails] = useState(false);
  const [captureTarget, setCaptureTarget] = useState<HTMLDivElement | null>(null);
  const [totalPaid, setTotalPaid] = useState("");
  const [paymentRetailer, setPaymentRetailer] = useState<string | null>(null);
  const [paymentSummary, setPaymentSummary] = useState<{ listId: string; result: shop.FinalizeResult } | null>(null);
  const payment = paymentSummary?.listId === id ? paymentSummary.result : null;
  const paymentId = payment?.transaction_id;
  const summaryRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!paymentSummary) return;
    const frame = requestAnimationFrame(() => summaryRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [paymentSummary]);
  const submitting = useRef(false);
  // „În coș”: ce bifezi coboară aici, strâns (decizia proprietarului, 23 oct. 2026).
  const [basketOpen, setBasketOpen] = useState(false);
  // Produsul abia bifat rămâne o clipă la locul lui, cât se desenează bifa.
  const [lingering, setLingering] = useState<Set<string>>(new Set());
  const lingerTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const data = useData(
    async (ctx) => {
      const list = await ctx.db.shopping_lists.get(id);
      if (!list || list.deleted_at || list.household_id !== ctx.householdId) return { list: null } as const;
      const [items, categories, retailers, prices, lists, budgets, spend, pantry, variants, brands, products, familyProfiles, loyaltyCards] = await Promise.all([
        listItems(ctx.db, id),
        visible(ctx.db, "product_categories", ctx.householdId),
        visible(ctx.db, "retailers", ctx.householdId),
        priceIndex(ctx.db, ctx.householdId),
        owned(ctx.db, "shopping_lists", ctx.householdId),
        owned(ctx.db, "budgets", ctx.householdId),
        householdSpendRecords(ctx.db, ctx.householdId),
        owned(ctx.db, "pantry_items", ctx.householdId),
        visible(ctx.db, "product_variants", ctx.householdId),
        visible(ctx.db, "brands", ctx.householdId),
        visible(ctx.db, "products", ctx.householdId),
        owned(ctx.db, "family_profiles", ctx.householdId),
        owned(ctx.db, "loyalty_cards", ctx.householdId),
      ]);
      const mainBudget = budgets.find((b) => b.active && b.period === "lunar" && b.scope.kind === "familie") ?? budgets.find((b) => b.active && b.period === "lunar" && (b.scope.kind === "total" || b.scope.kind === "alimente")) ?? budgets.find((b) => b.active && b.scope.kind === "total");
      const catMap = new Map(categories.map((c) => [c.id, c]));
      const budget = mainBudget ? budgetStatus(mainBudget, spend, catMap, toISODate(now())) : null;
      return {
        list,
        items,
        categories: categories.sort((a, b) => a.sort_order - b.sort_order),
        retailers: retailers.sort((a, b) => a.name.localeCompare(b.name, "ro")),
        prices,
        recentRetailerIds: [...new Set([...spend].filter((row) => row.retailer_id && !row.id.startsWith("in-curs")).sort((a, b) => b.purchased_at.localeCompare(a.purchased_at)).map((row) => row.retailer_id!))].slice(0, 5),
        otherLists: lists.filter((l) => l.id !== id && !l.archived_at),
        budget,
        recordedTransactions: budget ? new Set(spend.map((row) => row.transaction_id)) : undefined,
        paymentTransaction: paymentId ? await ctx.db.shopping_transactions.get(paymentId) : undefined,
        paymentPending: paymentId ? await ctx.db.outbox.where("[table+row_id]").equals(["shopping_transactions", paymentId]).filter((entry) => !!entry.checkout).count() : 0,
        variants,
        variantById: new Map(variants.map((v) => [v.id, v])),
        brands: new Map(brands.map((b) => [b.id, b.name])),
        products: new Map(products.map((p) => [p.id, p])),
        familyProfiles,
        loyaltyCards,
        suggestions: quickSuggestions({
          listProductIds: items.flatMap((i) => (i.product_id ? [i.product_id] : [])),
          pantry,
          history: spend.filter((s) => !s.id.startsWith("in-curs")),
          today: toISODate(now()),
        }),
      };
    },
    [id, paymentId],
  );
  useEffect(()=>{
    if(ready && data?.list && !data.list.archived_at && activeListId!==data.list.id)selectList(data.list.id);
  },[ready,data?.list,activeListId,selectList]);


  const today = toISODate(now());
  const totals = useMemo(() => (data?.list ? listTotals(data.items, data.prices, today) : null), [data, today]);
  const estimatedPromoSavings = useMemo(() => (data?.list ? estimateListSavings(data.items, data.prices, today) : 0), [data, today]);

  const groups = useMemo(() => {
    if (!data?.list) return [];
    const visibleItems = data.items.filter((i) => (!i.checked || lingering.has(i.id)) && (!placeFilter || (placeFilter.startsWith("source:") ? (i.source ?? "supermarket") === placeFilter.slice(7) : (i.retailer_id ?? data.list.default_retailer_id) === placeFilter)));
    if (groupBy === "raioane") return groupByCategory(visibleItems, data.categories).map((g) => ({ key: g.category?.id ?? "_", title: g.category?.name ?? tr("Altele", "Other"), items: g.items }));
    const retailers = new Map(data.retailers.map((r) => [r.id, r]));
    const map = new Map<string, ShoppingListItem[]>();
    for (const i of visibleItems) {
      const k = i.retailer_id ?? `sursa:${i.source ?? "supermarket"}`;
      map.set(k, [...(map.get(k) ?? []), i]);
    }
    return [...map.entries()]
      .map(([k, items]) => ({
        key: k,
        title: retailers.get(k)?.name ?? (k.startsWith("sursa:") ? (k === "sursa:supermarket" ? tr("Oriunde", "Anywhere") : SOURCE_LABELS[k.slice(6) as keyof typeof SOURCE_LABELS]) : tr("Altele", "Other")),
        items: groupByCategory(items, data.categories).flatMap((g) => g.items),
      }))
      .sort((a, b) => a.title.localeCompare(b.title, "ro"));
  }, [data, groupBy, lingering, placeFilter, locale]);

  if (!data) return <AppShell wide><Spinner /></AppShell>;
  if (!data.list) {
    return (
      <AppShell wide>
        <EmptyState title={tr("Lista nu mai există", "This list no longer exists")} action={<Button onClick={() => router.push("/cumparaturi/?toate=1")}>{tr("Înapoi la liste", "Back to lists")}</Button>}>
          {tr("Poate a fost ștearsă de alt membru al gospodăriei.", "It may have been deleted by another household member.")}
        </EmptyState>
      </AppShell>
    );
  }
  const list = data.list;
  const assignedPlaces = new Set(data.items.flatMap((item) => item.retailer_id ? [item.retailer_id] : []));
  const contextualRetailers = data.retailers.filter((retailer) => retailer.household_id || assignedPlaces.has(retailer.id) || retailer.id === list.default_retailer_id);
  const checkoutPlaces = [...new Set([...(data.recentRetailerIds ?? []), ...contextualRetailers.map((retailer) => retailer.id)])]
    .flatMap((placeId) => { const retailer = data.retailers.find((place) => place.id === placeId); return retailer ? [retailer] : []; }).slice(0, 5);
  const editingItem = editing ? (data.items.find((i) => i.id === editing.id) ?? null) : null;
  const variantText = (item: ShoppingListItem) => {
    const v = item.variant_id ? data.variantById.get(item.variant_id) : undefined;
    return v && !v.deleted_at ? variantLabel(v, v.brand_id ? data.brands.get(v.brand_id) : null) : null;
  };

  async function saveTitle(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (savingTitle.current) return;
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      if (data?.list) setTitleDraft(data.list.name);
      setEditingTitle(false);
      return;
    }
    if (data?.list && trimmed !== data.list.name) {
      savingTitle.current = true;
      try {
        await run((ctx) => shop.updateList(ctx, id, { name: trimmed }), tr("Am actualizat numele listei.", "List name updated."));
      } finally {
        savingTitle.current = false;
      }
    }
    setEditingTitle(false);
  }

  async function onPick({ product, parsed }: PickedProduct): Promise<boolean> {
    const itemId = await run((ctx) => shop.addItem(ctx, id, { product_id: product?.id ?? null, name: product ? undefined : parsed.text, quantity: parsed.quantity, unit: parsed.unit }));
    return typeof itemId === "string" && itemId.length > 0;
  }

  async function toggle(item: ShoppingListItem) {
    if (!item.checked) {
      // Pe Android, o vibrație scurtă la bifă; pe iPhone nu există.
      try {
        navigator.vibrate?.(10);
      } catch {}
      setLingering((xs) => new Set(xs).add(item.id));
      clearTimeout(lingerTimers.current.get(item.id));
      lingerTimers.current.set(
        item.id,
        setTimeout(() => {
          lingerTimers.current.delete(item.id);
          setLingering((xs) => {
            const next = new Set(xs);
            next.delete(item.id);
            return next;
          });
        }, 500),
      );
    }
    await run((ctx) => shop.setChecked(ctx, item.id, !item.checked));
  }

  async function archive() {
    if (await run(async (ctx) => (await shop.archiveList(ctx, id), true)))
      toast(tr("Am pus-o deoparte.", "List archived."), { action: { label: tr("Anulează", "Undo"), run: () => void run((ctx) => shop.restoreList(ctx, id)) } });
  }

  const basket = data.items.filter((i) => i.checked && !lingering.has(i.id) && (!placeFilter || (placeFilter.startsWith("source:") ? (i.source ?? "supermarket") === placeFilter.slice(7) : (i.retailer_id ?? list.default_retailer_id) === placeFilter)));
  const allIn = !list.archived_at && totals != null && totals.item_count > 0 && totals.checked_count === totals.item_count;

  const itemRow = (item: ShoppingListItem) => {
    const est = lineEstimate(item, data.prices, today);
    const flag = estimateFlag(est);
    const inStore = shopMode === "magazin";
    return (
      <li key={item.id} className={`flex items-stretch border-b border-line last:border-b-0 ${item.priority === "ridicata" && !item.checked ? "border-l-[3px] border-l-accent" : ""}`}>
        <button
          type="button"
          role="checkbox"
          aria-checked={item.checked}
          aria-label={`${item.checked ? tr("Debifează", "Uncheck") : tr("Bifează", "Check")} ${item.name}`}
          onClick={() => toggle(item)}
          className={`flex shrink-0 items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${inStore ? "w-14 min-h-14" : "w-12 min-h-12"}`}
        >
          <CheckMark checked={item.checked} animate={lingering.has(item.id)} />
        </button>
        <button
          type="button"
          onClick={() => setEditing({ id: item.id, focusPrice: false })}
          className={`flex min-w-0 flex-1 flex-col justify-center pr-2 text-left transition-colors duration-150 ease-out hover:bg-surface-2/60 active:bg-surface-2 rounded-l-md focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2 ${inStore ? "min-h-14 py-2.5" : "min-h-12 py-2"}`}
        >
          <span className={`${inStore ? "text-base" : "text-[15px]"} leading-tight ${item.checked ? "text-ink-3 line-through" : "text-ink font-medium"}`}>
            {item.name}
            {item.priority === "ridicata" && !item.checked && (
              <Badge tone="accent" className="ml-2 align-middle">
                {tr("neapărat", "Essential")}
              </Badge>
            )}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
            <span className="truncate">
              {[formatQuantity(item.quantity, item.unit), variantText(item), item.note, data.retailers.find((r) => r.id === item.retailer_id)?.name, item.source !== "supermarket" ? SOURCE_LABELS[item.source] : null].filter(Boolean).join(" · ")}
            </span>
            {!item.checked && item.promo && (
              <Badge tone="brand">{promoLabel(item.promo)}</Badge>
            )}
            {!item.checked && (
              <AllergenStatusBadge
                evaluation={evaluateProductAllergens(
                  item.product_id ? data.products?.get(item.product_id) : null,
                  item.name,
                  data.familyProfiles,
                )}
              />
            )}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setEditing({ id: item.id, focusPrice: true })}
          aria-label={`${tr("Prețul pentru", "Price for")} ${item.name}`}
          className="flex w-[5.5rem] shrink-0 flex-col items-end justify-center pr-2 text-right transition-colors duration-150 ease-out hover:bg-surface-2/60 active:bg-surface-2 focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2"
        >
          {item.actual_price != null ? (
            <span className="text-sm font-medium tabular text-ink">{formatRon(item.actual_price)}</span>
          ) : est.amount != null ? (
            <>
              <span className="text-sm tabular text-ink-2">~{formatRon(est.amount)}</span>
              {flag && <span className="font-sans text-xs leading-tight text-ink-2">{flag}</span>}
            </>
          ) : (
            <span className="font-sans text-xs text-ink-2">{item.checked ? tr("cât a costat?", "How much did it cost?") : tr("preț?", "Price?")}</span>
          )}
        </button>
      </li>
    );
  };

  const remainingBudget = data.budget ? data.budget.remaining - (totals?.remaining_estimate ?? 0) : null;
  const paymentBudget = payment && data.recordedTransactions?.has(payment.transaction_id) ? data.budget : null;
  const paymentConflict = payment?.attempt_id && data.paymentTransaction?.id === payment.transaction_id &&
    data.paymentTransaction.checkout_attempt_id !== payment.attempt_id;
  const paymentPending = payment?.attempt_id && (data.paymentTransaction?.id !== payment.transaction_id || data.paymentPending > 0);
  const paymentSummaryLink = list.archived_at ? "/cumparaturi/?toate=1" : "/cumparaturi/istoric/";
  const showCheckout = !list.archived_at && Boolean(totals?.item_count);
  const otherPlaces = [...new Set(data.items.map((item) => item.source))].filter((source) => source && source !== "supermarket");
  const secondaryPlaces = [
    ...contextualRetailers.map(({ id, name }) => ({ id, name })),
    ...otherPlaces.map((source) => ({ id: `source:${source}`, name: SOURCE_LABELS[source] })),
  ];
  const selectedPlace = secondaryPlaces.find((place) => place.id === placeFilter);

  return (
    <AppShell captureTarget={captureTarget} mainClassName={`shopping-list ${showCheckout ? "shopping-list-with-checkout" : ""}`}>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <Link href="/cumparaturi/?toate=1" aria-label={tr("Toate listele", "All lists")} className="order-1 -ml-2 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2">
          <ArrowLeft size={20} />
        </Link>
        <div className="order-2 flex-1 min-[520px]:hidden" />
        <div className="order-5 w-full min-w-0 min-[520px]:order-2 min-[520px]:w-auto min-[520px]:flex-1">
          {editingTitle ? (
            <form onSubmit={saveTitle}>
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => void saveTitle()}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setEditingTitle(false);
                    setTitleDraft(list.name);
                  }
                }}
                maxLength={80}
                autoFocus
                className="w-full border-b border-brand bg-transparent text-[clamp(1.75rem,1.45rem+1.25vw,2.25rem)] font-bold leading-[1.15] tracking-[-0.025em] text-ink outline-none"
                aria-label={tr("Numele listei", "List name")}
              />
            </form>
          ) : (
            <div className="flex items-center gap-1.5">
              <PageTitle variant="editorial" className="line-clamp-2 min-w-0">
                {list.name}
              </PageTitle>
              <ListSwitcher currentListId={list.id} lists={[list, ...data.otherLists]} compact />
            </div>
          )}
        </div>
        <IconButton label={tr("Opțiunile listei", "List options")} onClick={() => setMenu(true)} className="order-3">
          <MoreHorizontal size={20} />
        </IconButton>
        <div ref={setCaptureTarget} className="order-4 shrink-0" />
      </div>

      {!!totals?.item_count && (
        <section aria-label={tr("Sumarul listei", "List summary")} className="mb-3 rounded-[20px] bg-meal-hero px-4 py-3 text-ink shadow-card">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-semibold tabular-nums">
              {totals.checked_count} {tr("din", "of")} {totals.item_count} {tr("în coș", "in basket")}
              {list.is_recurring && <span className="font-normal text-ink-2"> · {tr("se reia", "recurring")}</span>}
              {list.archived_at && <span className="font-normal text-ink-2"> · {tr("pusă deoparte", "archived")}</span>}
            </p>
            <p className="shrink-0 text-xs font-medium text-ink-2 tabular-nums">
              {totals.projected_total > 0 ? (
                <>{tr("Estimare", "Estimate")} <strong className="text-sm font-bold text-ink">~{formatRon(totals.projected_total)}</strong></>
              ) : totals.unknown_price_count > 0 ? (
                `${totals.unknown_price_count} ${tr("fără preț", "without a price")}`
              ) : null}
            </p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface" aria-hidden="true">
            <div className="h-full rounded-full bg-sprout transition-[width]" style={{ width: `${(totals.checked_count / totals.item_count) * 100}%` }} />
          </div>
          {estimatedPromoSavings > 0 && (
            <p className="mt-2 text-xs font-medium text-on-primary-container tabular-nums">
              {tr("Economii estimate din promoții:", "Estimated savings from promotions:")} ~{formatRon(estimatedPromoSavings)}
            </p>
          )}
        </section>
      )}

      {paymentConflict && (
        <p role="status" className="mb-4 app-card p-4 text-sm">
          {tr("Tura a fost deja confirmată pe alt dispozitiv.", "This shopping trip was already confirmed on another device.")} <Link href="/cumparaturi/istoric/" className="font-semibold text-brand underline">{tr("Vezi cumpărăturile confirmate", "View confirmed purchases")}</Link>.
        </p>
      )}
      {payment && !paymentConflict && (
        <section ref={summaryRef} tabIndex={-1} aria-labelledby="shopping-payment-title" className="mb-4 app-card p-4 focus-visible:outline-2 focus-visible:outline-brand">
          <div role="status">
            <h2 id="shopping-payment-title" className="text-section-title font-semibold text-on-surface">{paymentPending ? tr("Cumpărături salvate pe dispozitiv", "Shopping saved on this device") : tr("Cumpărături înregistrate", "Shopping recorded")}</h2>
            {paymentPending && <p className="mt-1 text-sm text-ink-2">{tr("Confirmarea în gospodărie așteaptă sincronizarea.", "Household confirmation is waiting to sync.")}</p>}
            <dl className="mt-3 grid gap-y-2 tabular">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <dt className="text-sm text-ink-2">{tr("Total înregistrat", "Recorded total")}</dt>
                <dd className="text-2xl font-bold tracking-tight">{formatRon(payment.total)}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3 border-t border-line pt-2 text-sm">
                <dt className="text-ink-2">{tr("Adăugate în cămară", "Added to pantry")}</dt>
                <dd className="font-semibold">{count(payment.added_to_pantry, tr("produs", "item"), tr("produse", "items"))}</dd>
              </div>
              {paymentBudget && (
                <div className="flex flex-wrap justify-between gap-x-3 border-t border-line pt-2 text-sm">
                  <dt className="text-ink-2">{paymentBudget.budget.name}</dt>
                  <dd className={paymentBudget.over ? "font-semibold text-accent" : "font-semibold"}>
                    {formatRon(Math.abs(paymentBudget.remaining))} {paymentBudget.over ? tr("peste buget", "over budget") : tr("rămași", "remaining")}
                  </dd>
                </div>
              )}
            </dl>
            {payment.pending_pantry > 0 && <p className="mt-2 text-sm text-warn">{tr("Produsele fără cantitate pot fi adăugate în cămară după completarea cantității.", "Items without a quantity can be added to the pantry after you enter one.")}</p>}
            {payment.without_price > 0 && <p className="mt-1 text-sm text-ink-2">{count(payment.without_price, tr("produs", "item"), tr("produse", "items"))} fără preț individual.</p>}
          </div>
          <Link href={paymentSummaryLink} className="inline-flex min-h-12 items-center text-sm font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand">
            {list.archived_at ? tr("Înapoi la liste", "Back to lists") : tr("Istoricul cumpărăturilor", "Shopping history")}
          </Link>
        </section>
      )}

      {!list.archived_at && data.items.length > 0 && (
        <div className="mb-3">
          <Segmented
            value={shopMode}
            onChange={(v) => setShopMode(v as "planificare" | "magazin")}
            label={tr("Mod afișare listă", "List display mode")}
            options={[
              { value: "planificare", label: tr("Planificare", "Planning") },
              { value: "magazin", label: tr("În magazin", "In store") },
            ]}
          />
        </div>
      )}

      {!list.archived_at && shopMode === "planificare" && (
        <div className="relative z-20 mb-2.5">
          <ProductSearch placeholder={tr("Ce-ți trebuie? ex. 2 kg roșii", "What do you need? e.g. 2 kg tomatoes")} onPick={onPick} />
        </div>
      )}

      {data.items.length > 0 && (
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <ChipGroup role="group" aria-label={tr("Locul cumpărăturilor — filtre", "Shopping location filters")}>
            <Chip active={!placeFilter} onClick={() => setPlaceFilter(null)}>{tr("Toate", "All")}</Chip>
            <Chip active={placeFilter === "source:supermarket"} onClick={() => setPlaceFilter(placeFilter === "source:supermarket" ? null : "source:supermarket")}>{tr("Supermarket", "Supermarket")}</Chip>
            {selectedPlace && <Chip active onClick={() => setPlaceFilter(null)}>{selectedPlace.name}</Chip>}
          </ChipGroup>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGroupBy(groupBy === "raioane" ? "magazine" : "raioane")}
              aria-label={groupBy === "raioane" ? tr("Grupează pe magazine", "Group by stores") : tr("Grupează pe raioane", "Group by aisles")}
              className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-surface-2/85 px-3.5 text-sm font-medium text-ink transition-colors duration-150 ease-out hover:bg-surface-container-high active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-brand sm:flex-initial"
            >
              <Store size={15} aria-hidden />
              <span>{groupBy === "raioane" ? tr("Raioane", "Aisles") : tr("Magazine", "Stores")}</span>
            </button>
            <button
              type="button"
              onClick={() => setCardsOpen(true)}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-surface-2/85 px-3.5 text-sm font-medium text-ink transition-colors duration-150 ease-out hover:bg-surface-container-high active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-brand sm:flex-initial"
            >
              {tr("Carduri", "Cards")}
            </button>
            <button
              type="button"
              onClick={() => setDetails(true)}
              className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-surface-2/85 px-3.5 text-sm font-medium text-ink transition-colors duration-150 ease-out hover:bg-surface-container-high active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-brand sm:flex-initial"
            >
              <SlidersHorizontal size={15} aria-hidden />
              <span>{tr("Filtre", "Filters")}</span>
            </button>
          </div>
        </div>
      )}

      {data.items.length === 0 ? (
        <EmptyState icon={<NotebookIcon size={32} />} title={tr("Foaia e albă", "Your list is empty")}>
          {tr("Scrie sus ce-ți trebuie („2 kg cartofi”, „lapte”) sau ia direct dintr-o rețetă ori din planul meselor.", "Add what you need above (e.g. “2 kg potatoes”, “milk”), or add items directly from a recipe or meal plan.")}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-3.5">
          {groups.length > 0 && (
            <section aria-labelledby="shopping-to-buy" className="space-y-3">
              <h2 id="shopping-to-buy" className="flex items-baseline justify-between gap-2 px-1 text-sm font-semibold text-ink">
                {tr("De luat", "To buy")} <span className="text-xs font-medium tabular text-ink-2">{count(groups.reduce((sum, group) => sum + group.items.length, 0), tr("produs", "item"), tr("produse", "items"))}</span>
              </h2>
              {groups.map((group) => (
                <details key={`${id}:${groupBy}:${group.key}`} open className="group/aisle">
                  <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 px-1 py-1 text-xs font-semibold uppercase tracking-wider text-ink-2 focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1 truncate">{group.title}</span>
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium tabular text-ink-2">{group.items.length}</span>
                    <ChevronDown size={15} className="shrink-0 text-ink-3 transition-transform group-open/aisle:rotate-180" />
                  </summary>
                  <ul className="mt-1 app-card overflow-hidden">{group.items.map(itemRow)}</ul>
                </details>
              ))}
            </section>
          )}
          {groups.length === 0 && basket.length === 0 && placeFilter && (
            <EmptyState title={tr("Niciun produs pentru acest filtru", "No items match this filter")} action={<Button variant="secondary" onClick={() => setPlaceFilter(null)}>{tr("Arată toate produsele", "Show all items")}</Button>} />
          )}
          {basket.length > 0 && (
            <section aria-label={tr("În coș", "In basket")} className="app-card">
              <button
                type="button"
                aria-expanded={basketOpen}
                onClick={() => setBasketOpen((v) => !v)}
                className="flex min-h-12 w-full items-center gap-2 rounded-[20px] px-3.5 text-left text-sm font-semibold text-info focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
              >
                <span className="flex-1">{tr("În coș", "In basket")} ({basket.length})</span>
                <ChevronDown size={18} className={`transition-transform duration-200 ${basketOpen ? "rotate-180" : ""}`} />
              </button>
              {basketOpen && <ul className="border-t border-line">{basket.map(itemRow)}</ul>}
            </section>
          )}
        </div>
      )}

      {!list.archived_at && shopMode === "planificare" && data.suggestions.length > 0 && (
        <section aria-label={tr("Poate-ți mai trebuie", "You may also need")} className="mt-3">
          <details key={id} className="group/suggestions app-card">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-[20px] px-3 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
              <span className="flex-1">{tr("Poate-ți mai trebuie", "You may also need")}</span>
              <span className="text-xs font-medium tabular text-ink-2">{data.suggestions.length}</span>
              <ChevronDown size={16} className="shrink-0 text-ink-2 group-open/suggestions:rotate-180" />
            </summary>
            <div className="space-y-3 border-t border-line p-3">
              {QUICK_GROUPS.map(([reason, titleRo, titleEn]) => {
                const items = data.suggestions.filter((s) => s.reason === reason);
                if (items.length === 0) return null;
                return (
                  <div key={reason}>
                    <h3 className={`mb-1.5 px-1 text-xs ${reason === "terminat" ? "text-warn" : "text-ink-2"}`}>{tr(titleRo, titleEn)}</h3>
                    <ul className="flex flex-wrap gap-2">
                      {items.map((s) => (
                        <li key={s.product_id}>
                          <button
                            type="button"
                            onClick={() => run((ctx) => shop.addItem(ctx, id, { product_id: s.product_id }))}
                            aria-label={`Adaugă ${s.name}`}
                            className="inline-flex min-h-12 items-center gap-1.5 rounded-full bg-surface-container px-3.5 text-left text-sm text-ink transition duration-150 ease-out hover:bg-surface-container-high active:scale-[0.98]"
                          >
                            <AddMark size={16} />
                            <span>{s.name}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </details>
        </section>
      )}

      {!!totals?.item_count && (
        <div className={showCheckout ? "shopping-list-checkout" : "mt-4 border-t border-line pt-3"}>
          <div className="mx-auto flex max-w-3xl items-center gap-3 sm:gap-4">
            <div className="min-w-0 flex-1 tabular">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-xl font-bold tracking-tight text-ink">{formatRon(totals.spent)}</span>
                <span className="text-xs text-ink-2">{tr("plătiți până acum", "paid so far")}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
                {totals.unknown_price_count > 0 && (
                  <span className="inline-flex items-center rounded-full bg-surface-container-high px-2 py-0.5 text-ink-2">
                    {totals.unknown_price_count} {tr("fără preț", "without a price")}
                  </span>
                )}
                {remainingBudget != null ? (
                  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-medium ${remainingBudget < 0 ? "bg-accent-soft font-semibold text-accent" : "bg-info-soft text-info"}`}>
                    {remainingBudget < 0 ? `${tr("Ai trecut de buget cu", "You are over budget by")} ${formatRon(-remainingBudget)}` : `${tr("Mai ai", "You have")} ${formatRon(remainingBudget)} ${data.budget?.budget.period === "saptamanal" ? tr("săptămâna asta", "this week") : tr("luna asta", "this month")}`}
                  </span>
                ) : null}
              </div>
              {allIn && <p className="mt-1 font-sans text-sm font-semibold text-sprout">{tr("Ai tot! Poți înregistra plata.", "All items are checked! You can record the payment.")}</p>}
            </div>
            {showCheckout && (
              <div className="flex shrink-0 items-center gap-2">
                <IconButton
                  label={tr("Scanează bon", "Scan receipt")}
                  onClick={() => dispatchCapture({ mode: "scan", listId: id })}
                  className="border border-outline-variant bg-surface-container-low text-ink hover:bg-surface-2"
                >
                  <ReceiptIcon size={18} />
                </IconButton>
                <Button
                  variant={allIn ? "primary" : "secondary"}
                  size="sm"
                  className="whitespace-nowrap px-5 shadow-card"
                  onClick={() => {
                    setFinishing(true);
                  }}
                  disabled={totals.checked_count === 0}
                >
                  {tr("Am plătit", "I’ve paid")}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
      <ItemSheet
        item={editingItem}
        estimate={editingItem ? lineEstimate(editingItem, data.prices, today) : null}
        categories={data.categories}
        retailers={data.retailers}
        lists={data.otherLists}
        focusPrice={editing?.focusPrice}
        variants={
          variantsEnabled && editingItem?.product_id
            ? {
                list: variantsOf(data.variants, editingItem.product_id),
                brands: data.brands,
                onCreate: async (input) => (await run((ctx) => createVariant(ctx, { ...input, product_id: editingItem.product_id! }), tr("Am adăugat varianta.", "Variant added."))) ?? null,
              }
            : undefined
        }
        onClose={() => setEditing(null)}
        onSave={async (patch) => {
          const item = editingItem!;
          await run(async (ctx) => {
            const { actual_price, ...rest } = patch;
            await shop.updateItem(ctx, item.id, rest);
            if (actual_price !== item.actual_price) await shop.setActualPrice(ctx, item.id, actual_price ?? null);
          });
          setEditing(null);
        }}
        onMove={async (to) => {
          await run((ctx) => shop.moveItem(ctx, editingItem!.id, to), tr("Am mutat produsul.", "Item moved."));
          setEditing(null);
        }}
        onDelete={async () => {
          const item = editingItem!;
          setEditing(null);
          await run((ctx) => shop.deleteItem(ctx, item.id));
          toast(`Am scos „${item.name}” din listă.`, {
            action: {
              label: tr("Anulează", "Undo"),
              run: () => void run((ctx) => shop.restoreItem(ctx, item.id)),
            },
          });
        }}
      />

      <Sheet open={menu} onClose={() => setMenu(false)} title={tr("Opțiunile listei", "List options")}>
        <div className="flex flex-col">
          {[
            {
              icon: Pencil,
              label: tr("Schimbă numele", "Rename"),
              run: () => {
                setNewName(list.name);
                setRenaming(true);
              },
            },
            { icon: Scale, label: tr("Unde iese mai ieftin", "Where is it cheaper"), run: () => setComparing(true) },
            { icon: Store, label: tr("Carduri de fidelitate", "Loyalty cards"), run: () => setCardsOpen(true) },
            { icon: AgainIcon, label: list.is_recurring ? tr("Nu o mai relua", "Stop repeating") : tr("Păstreaz-o pentru data viitoare", "Keep for next time"), run: () => run((ctx) => shop.updateList(ctx, id, { is_recurring: !list.is_recurring })) },
            ...(list.archived_at ? [] : [{ icon: ReceiptIcon, label: tr("Adaugă bon", "Add receipt"), run: () => dispatchCapture({ mode: "scan", listId: id }) }]),
            {
              icon: Copy,
              label: tr("Fă o copie", "Duplicate"),
              run: async () => {
                const copy = await run((ctx) => shop.duplicateList(ctx, id), tr("Gata copia.", "Copy created."));
                if (copy) router.push(`/cumparaturi/lista/?id=${copy}`);
              },
            },
            list.archived_at
              ? { icon: Archive, label: tr("Pune la loc", "Restore"), run: () => run((ctx) => shop.restoreList(ctx, id), tr("Lista e din nou activă.", "The list is active again.")) }
              : { icon: Archive, label: tr("Pune deoparte", "Archive"), run: archive },
            { icon: Trash2, label: tr("Șterge lista", "Delete list"), run: () => setConfirmDelete(true), danger: true },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              onClick={() => {
                setMenu(false);
                void o.run();
              }}
              className={`flex min-h-12 items-center gap-3 rounded-xl px-2 text-left text-[15px] ${"danger" in o && o.danger ? "text-accent hover:bg-accent-soft" : "text-ink hover:bg-surface-2"}`}
            >
              <o.icon size={20} />
              {o.label}
            </button>
          ))}
          <div className="mt-3 flex items-center gap-2 border-t border-line pt-3 text-sm text-ink-2">
            <Store size={16} /> {tr("Poți alege magazinul fiecărui produs din fereastra lui; apoi grupează „Pe magazine”.", "You can choose a store for each item in its details, then group the list by store.")}
          </div>
        </div>
      </Sheet>

      <Sheet open={comparing} onClose={() => setComparing(false)} title={tr("Cât ar costa lista", "How much would this list cost")}>
        <CompareStores items={data.items} prices={data.prices} retailers={data.retailers} today={today} />
      </Sheet>

      <LoyaltyCardsSheet
        open={cardsOpen}
        onClose={() => setCardsOpen(false)}
        cards={data.loyaltyCards ?? []}
        retailers={data.retailers}
        activeRetailerId={list.default_retailer_id}
      />

      <Sheet
        open={renaming}
        onClose={() => setRenaming(false)}
        title={tr("Schimbă numele listei", "Rename list")}
        footer={
          <Button
            block
            onClick={async () => {
              await run((ctx) => shop.updateList(ctx, id, { name: newName }));
              setRenaming(false);
            }}
          >
            {tr("Salvează", "Save")}
          </Button>
        }
      >
        <LabeledInput label={tr("Numele listei", "List name")} value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={80} autoFocus />
      </Sheet>

      <ConfirmSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={tr("Ștergi lista?", "Delete this list?")}
        message={
          <>
            {tr(`Lista „${list.name}” va dispărea pentru toți membrii gospodăriei. Cumpărăturile deja finalizate rămân în istoric și în buget.`, `The list “${list.name}” will disappear for everyone in the household. Completed purchases will remain in history and the budget.`)}
          </>
        }
        confirmLabel={tr("Șterge", "Delete")}
        onConfirm={async () => {
          if (!(await run(async (ctx) => (await shop.deleteList(ctx, id), true)))) return;
          toast(tr("Am șters lista.", "List deleted."), { action: { label: tr("Anulează", "Undo"), run: () => void run((ctx) => shop.restoreDeletedList(ctx, id)) } });
          router.push("/cumparaturi/?toate=1");
        }}
      />

      <Sheet open={details} onClose={() => setDetails(false)} title={tr("Detaliile listei", "List details")}>
        <div className="mb-4 space-y-3">
          <Segmented
            label={tr("Grupare", "Grouping")}
            value={groupBy}
            onChange={setGroupBy}
            options={[
              { value: "raioane", label: tr("Pe raioane", "By aisle") },
              { value: "magazine", label: tr("Pe magazine", "By store") },
            ]}
          />
          {secondaryPlaces.length > 0 && (
            <ChipGroup role="group" aria-label={tr("Magazine și alte locuri", "Stores and other places")}>
              {secondaryPlaces.map(({ id, name }) => (
                <Chip key={id} active={placeFilter === id} onClick={() => setPlaceFilter(placeFilter === id ? null : id)}>{name}</Chip>
              ))}
            </ChipGroup>
          )}
        </div>
        <LabeledSelect label={tr("Locul obișnuit", "Default shopping location")} value={list.default_retailer_id ?? ""} onChange={(e) => void run((ctx) => shop.updateList(ctx, id, { default_retailer_id: e.target.value || null }))}>
          <option value="">{tr("De oriunde", "Anywhere")}</option>
          {data.retailers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </LabeledSelect>
        <p className="mt-3 text-sm text-ink-2">{tr("Alege alt loc pentru un produs apăsând pe numele lui.", "Choose another location for an item by tapping its name.")}</p>
      </Sheet>
      <Sheet
        open={finishing}
        onClose={() => setFinishing(false)}
        title={tr("Am plătit", "I’ve paid")}
        footer={
          <Button
            block
            disabled={busy || (totals?.checked_count ?? 0) === 0 || (Boolean(totalPaid.trim()) && parseMoney(totalPaid) == null)}
            onClick={async () => {
              if (submitting.current) return;
              submitting.current = true;
              try {
                const r = await run((ctx) => shop.finalizeShopping(ctx, id, {
                  addToPantry: true,
                  ...(totalPaid.trim() ? { totalPaid: parseMoney(totalPaid)! } : {}),
                  retailerId: (paymentRetailer ?? list.default_retailer_id) || null,
                }));
                if (r) {
                  setFinishing(false);
                  setTotalPaid("");
                  setPaymentSummary({ listId: id, result: r });
                }
              } finally { submitting.current = false; }
            }}
          >
            {tr("Finalizează cumpărăturile", "Complete shopping")}
          </Button>
        }
      >
        {totals && (
          <div className="flex flex-col gap-4 text-[15px]">
            <p>{tr("Înregistrezi", "Recording")} {count(totals.checked_count, tr("produs", "item"), tr("produse", "items"))} {tr("bifat", "checked")}.</p>
            <LabeledInput label={tr("Total plătit (lei)", "Total paid (RON)")} inputMode="decimal" value={totalPaid} onChange={(e) => setTotalPaid(e.target.value)} placeholder={tr("Opțional, ex. 125,50", "Optional, e.g. 125.50")} autoFocus hint={tr("Prețurile individuale se păstrează.", "Individual prices are kept.")} />
            {Boolean(totalPaid.trim()) && parseMoney(totalPaid) == null && <p role="alert" className="text-sm text-warn">{tr("Scrie un total valid, de exemplu 25,50.", "Enter a valid total, for example 25.50.")}</p>}
            <Button variant="secondary" icon={<ReceiptIcon size={18} />} onClick={() => { setFinishing(false); dispatchCapture({ mode: "scan", listId: id }); }}>{tr("Scanează bonul", "Scan receipt")}</Button>
            <ChipGroup role="group" aria-label={tr("Locuri salvate", "Saved locations")}>
              {checkoutPlaces.map((r) => <Chip key={r.id} active={(paymentRetailer ?? list.default_retailer_id) === r.id} onClick={() => setPaymentRetailer(r.id)}>{r.name}</Chip>)}
            </ChipGroup>
            <LabeledSelect label={tr("Locul cumpărăturilor", "Shopping location")} value={paymentRetailer ?? list.default_retailer_id ?? ""} onChange={(e) => setPaymentRetailer(e.target.value)}>
              <option value="">{tr("De oriunde", "Anywhere")}</option>
              {data.retailers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </LabeledSelect>
            {totals.checked_without_price_count > 0 && <p className="text-sm text-ink-2">{count(totals.checked_without_price_count, tr("produs", "item"), tr("produse", "items"))} {tr("fără preț individual. Poți completa doar totalul acum.", "without an individual price. You can enter only the total now.")}</p>}
            {totals.item_count > totals.checked_count && <p className="text-sm text-ink-2">{tr("Produsele nebifate rămân pe listă.", "Unchecked items will remain on the list.")}</p>}
            {list.is_recurring && <p className="text-sm text-ink-2">{tr("Produsele cumpărate se debifează pentru data viitoare.", "Purchased items will be unchecked for next time.")}</p>}
          </div>
        )}
      </Sheet>
    </AppShell>
  );
}

/** Grupurile din „Poate-ți mai trebuie”, în ordinea în care apar. */
const QUICK_GROUPS = [
  ["terminat", "S-a terminat în cămară", "Ran out in pantry"],
  ["des", "Cumperi des", "Frequently purchased"],
] as const;

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <ListScreen />
    </Suspense>
  );
}

function CompareStores({ items, prices, retailers, today }: { items: ShoppingListItem[]; prices: PriceIndex; retailers: Retailer[]; today: string }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const rows = compareRetailers(items, prices, today);
  if (rows.length === 0) {
    return <p className="text-[15px] text-ink-2">{tr("Nu ai încă prețuri pe magazine pentru produsele din listă. Ele apar după cumpărături sau din Buget → Prețuri.", "There are no store prices for these items yet. They appear after shopping or under Budget → Prices.")}</p>;
  }
  const names = new Map(retailers.map((r) => [r.id, r.name]));
  const rec = recommendRetailer(items, prices, { today });
  return (
    <div className="flex flex-col gap-3">
      {rec && (
        <div className="rounded-2xl bg-sprout-soft p-3 text-sm text-ink">
          <p className="font-semibold">
            Recomandat: {names.get(rec.recommended.retailer_id) ?? rec.recommended.retailer_id}
          </p>
          <p className="text-xs text-ink-2">
            Economisești ~{formatRon(rec.savings_ron)} ({rec.savings_pct}%) față de {names.get(rec.compared_against.retailer_id) ?? rec.compared_against.retailer_id}.
          </p>
        </div>
      )}
      <p className="text-sm text-ink-2">Doar prețurile văzute sau plătite la fiecare magazin. Produsele fără preț acolo nu intră în total.</p>
      <ul className="app-card divide-y divide-line overflow-hidden">
        {rows.map((r) => (
          <li key={r.retailer_id} className="flex min-h-14 flex-col justify-center border-b border-line px-4 py-2 last:border-b-0">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] text-ink">{names.get(r.retailer_id) ?? r.retailer_id}</span>
              <span className="text-[15px] font-medium tabular text-ink">~{formatRon(r.total)}</span>
            </div>
            <span className="text-xs text-ink-2">
              {[
                `${r.priced_count} ${tr("din", "of")} ${r.item_count} ${tr("produse", "items")} ${r.priced_count === 1 ? tr("are", "has") : tr("au", "have")} ${tr("preț aici", "a price here")}`,
                r.promo_count > 0 && `${r.promo_count} ${tr("la promoție", "on promotion")}`,
                r.stale_count > 0 && `${r.stale_count} ${r.stale_count === 1 ? tr("preț vechi", "stale price") : tr("prețuri vechi", "stale prices")}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Bifa desenată: pătrat cu colțuri rotunjite care se umple, iar bifa se scrie dintr-o trăsătură. */
function CheckMark({ checked, animate }: { checked: boolean; animate: boolean }) {
  return (
    <svg viewBox="0 0 28 28" className="h-7 w-7" aria-hidden>
      <rect
        x="2.5"
        y="2.5"
        width="23"
        height="23"
        rx="7.5"
        strokeWidth={1.75}
        className={`transition-colors duration-200 ${checked ? "fill-sprout stroke-sprout" : "fill-surface-2 stroke-outline-variant"}`}
      />
      {checked && <path d="M8.6 14.6l3.7 3.5 7.4-8" fill="none" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className={`stroke-sprout-ink ${animate ? "draw-check" : ""}`} />}
    </svg>
  );
}
