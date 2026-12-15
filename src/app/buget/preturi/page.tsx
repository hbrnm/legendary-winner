"use client";

import { useMemo, useState } from "react";
import { Tags, Trash2 } from "@/components/ui/icons";
import { AppShell } from "@/components/app/shell";
import { useLanguage } from "@/components/app/language-provider";
import { useAction, useData } from "@/components/app/hooks";
import { useApp } from "@/components/app/app-provider";
import { VariantPicker } from "@/components/shopping/variant-picker";
import { ProductSearch } from "@/components/shopping/product-search";
import { BudgetNavigation } from "@/components/budget/navigation";
import { AddMark, Button, IconButton } from "@/components/ui/button";
import { EmptyState, SectionTitle, Spinner, PageHeader } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import { LabeledInput, LabeledSelect, Segmented } from "@/components/ui/fields";
import { owned, priceIndex, visible } from "@/lib/services/queries";
import { deletePrice, recordPrice } from "@/lib/services/money";
import { createRetailer, createVariant } from "@/lib/services/catalog";
import { compareVariants, variantLabel, variantsOf } from "@/lib/domain/variants";
import { UserError } from "@/lib/services/context";
import { formatRon, parseMoney } from "@/lib/domain/money";
import { canConvert, convert, SHOPPING_UNITS, unitLabel } from "@/lib/domain/units";
import { formatShortDate, toISODate } from "@/lib/domain/dates";
import { SOURCE_LABELS } from "@/lib/domain/budget";
import { now } from "@/lib/clock";
import type { PriceType, Product, ProductPrice, PurchaseSource, UnitCode } from "@/lib/domain/types";

const TYPE_LABELS: Record<PriceType, string> = { platit: "plătit", observat: "văzut", promotie: "promoție", estimat: "estimat" };

/** Etichetele ca ștampile: majuscule, fără pastilă (decizia proprietarului, 18 oct. 2026). */
const STAMP = "whitespace-nowrap text-xs font-medium uppercase tracking-wider";

/** Prețul pe unitatea de referință a produsului (ex. lei/kg), dacă se poate converti. */
function perUnit(p: ProductPrice, unit: UnitCode): number | null {
  if (!canConvert(p.unit, unit)) return null;
  const q = convert(p.quantity, p.unit, unit)!;
  return q > 0 ? p.amount / q : null;
}

function PricesScreen() {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const typeLabel = (t: PriceType) => locale === "en" ? ({ platit: "paid", observat: "observed", promotie: "promo", estimat: "estimated" } as const)[t] : TYPE_LABELS[t];
  const { run, busy } = useAction();
  const { variantsEnabled } = useApp();
  const [variantId, setVariantId] = useState<string | null>(null);
  const [product, setProduct] = useState<Product | null>(null);
  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState<UnitCode>("kg");
  const [source, setSource] = useState<PurchaseSource>("supermarket");
  const [retailerId, setRetailerId] = useState("");
  const [date, setDate] = useState(toISODate(now()));
  const [type, setType] = useState<PriceType>("observat");
  const [newPlace, setNewPlace] = useState("");
  const [error, setError] = useState<string | null>(null);

  const data = useData(async (ctx) => {
    const [prices, retailers, products, variants, brands, index] = await Promise.all([
      owned(ctx.db, "product_prices", ctx.householdId),
      visible(ctx.db, "retailers", ctx.householdId),
      visible(ctx.db, "products", ctx.householdId),
      visible(ctx.db, "product_variants", ctx.householdId),
      visible(ctx.db, "brands", ctx.householdId),
      priceIndex(ctx.db, ctx.householdId),
    ]);
    const bought = await ctx.db.shopping_transaction_items.bulkGet(prices.flatMap((p) => (p.transaction_item_id ? [p.transaction_item_id] : [])));
    return {
      prices,
      // Numele de pe bon al cumpărăturii din care vine prețul (.tasks/016).
      receiptNames: new Map(bought.flatMap((i) => (i?.receipt_name ? [[i.id, i.receipt_name] as const] : []))),
      retailers: retailers.sort((a, b) => a.name.localeCompare(b.name, "ro")),
      products: new Map(products.map((p) => [p.id, p])),
      variants,
      brands: new Map(brands.map((b) => [b.id, b.name])),
      index,
    };
  });

  const view = useMemo(() => {
    if (!data) return null;
    const retailerName = new Map(data.retailers.map((r) => [r.id, r.name]));
    const place = (p: ProductPrice) => (p.retailer_id ? (retailerName.get(p.retailer_id) ?? "—") : SOURCE_LABELS[p.source]);
    const receiptName = (p: ProductPrice) => (p.transaction_item_id ? (data.receiptNames.get(p.transaction_item_id) ?? null) : null);
    const variantById = new Map(data.variants.map((v) => [v.id, v]));
    const variantName = (id: string | null | undefined) => {
      const v = id ? variantById.get(id) : undefined;
      return v ? variantLabel(v, v.brand_id ? data.brands.get(v.brand_id) : null) : null;
    };
    if (!product) {
      const recent = [...data.prices].sort((a, b) => b.observed_on.localeCompare(a.observed_on) || b.updated_at.localeCompare(a.updated_at)).slice(0, 25);
      return { place, receiptName, variantName, recent, history: [], compare: [], brands: [], productVariants: [] };
    }
    const history = data.prices.filter((p) => p.product_id === product.id).sort((a, b) => b.observed_on.localeCompare(a.observed_on));
    const latestByPlace = new Map<string, ProductPrice>();
    for (const p of history) {
      const k = p.retailer_id ?? `sursa:${p.source}`;
      if (!latestByPlace.has(k)) latestByPlace.set(k, p);
    }
    const compare = [...latestByPlace.values()]
      .map((p) => ({ p, unitPrice: perUnit(p, product.default_unit) }))
      .sort((a, b) => (a.unitPrice ?? Infinity) - (b.unitPrice ?? Infinity));
    // Prețul pe kg pe mărci, doar când produsul are prețuri pe variante.
    const byBrand = compareVariants(data.index, product.id, toISODate(now()));
    const brandsRows = variantsEnabled && byBrand.some((r) => r.variant_id) ? byBrand : [];
    return { place, receiptName, variantName, recent: [], history, compare, brands: brandsRows, productVariants: variantsOf(data.variants, product.id) };
  }, [data, product, variantsEnabled]);

  if (!data || !view) return <Spinner />;

  function openAdd() {
    setAdding(true);
    setError(null);
    setAmount("");
    setQuantity("1");
    setUnit(product?.default_unit ?? "kg");
    setSource(product?.is_market_typical ? "piata" : "supermarket");
    setRetailerId("");
    setType("observat");
    setDate(toISODate(now()));
    setVariantId(null);
  }

  async function save() {
    const a = parseMoney(amount);
    const q = Number(quantity.replace(",", "."));
    if (!product) return setError(tr("Alege produsul.", "Choose a product."));
    if (a == null) return setError(tr("Scrie prețul, de exemplu 8,50.", "Enter the price, e.g. 8.50."));
    if (!(q > 0)) return setError(tr("Cantitatea trebuie să fie mai mare decât zero.", "Quantity must be greater than zero."));
    const ok = await run(async (ctx) => {
      let rid = retailerId || null;
      if (retailerId === "_nou") {
        if (!newPlace.trim()) throw new UserError(tr("Scrie numele pieței sau al producătorului.", "Enter the market or producer name."));
        rid = await createRetailer(ctx, { name: newPlace, kind: source === "producator" ? "producator" : source === "piata" ? "piata" : "alta" });
      }
      await recordPrice(ctx, { product_id: product.id, amount: a, quantity: q, unit, source, retailer_id: rid, price_type: type, observed_on: date, variant_id: variantsEnabled ? variantId : null });
      return true;
    }, tr("Am salvat prețul.", "Price saved."));
    if (ok) setAdding(false);
  }

  const placeOptions = data.retailers.filter((r) => (source === "supermarket" ? !["piata", "producator"].includes(r.kind) : source === "alta" ? true : r.kind === source));

  return (
    <>
      <PageHeader back={{ href: "/buget/", label: tr("Înapoi la buget", "Back to budget") }} title={tr("Prețuri", "Prices")} />
      <BudgetNavigation active="preturi" />
      <p className="mb-3 text-sm text-ink-2">
        {tr("Prețurile sunt cele plătite sau văzute de gospodăria ta. Aplicația nu preia prețuri din magazine și nu afișează prețuri oficiale.", "Prices are the ones paid or seen by your household. The app does not fetch store prices or show official prices.")}
      </p>

      <ProductSearch allowNew={false} placeholder={tr("Caută un produs (ex. roșii)", "Search a product (e.g. tomatoes)")} onPick={({ product: p }) => p && setProduct(p)} />

      {product ? (
        <>
          <div className="mt-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-section-title font-semibold leading-snug tracking-tight text-on-surface">{product.name}</h2>
              <p className="text-xs text-ink-2">{tr("Comparație pe", "Comparison per")} {unitLabel(product.default_unit, 1)}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setProduct(null)}>
                {tr("Toate", "All")}
              </Button>
              <Button size="sm" icon={<AddMark size={16} />} onClick={openAdd}>
                {tr("Preț", "Price")}
              </Button>
            </div>
          </div>

          {view.compare.length === 0 ? (
            <EmptyState icon={<Tags size={28} />} title={tr("Niciun preț încă", "No prices yet")} action={<Button onClick={openAdd}>{tr("Adaugă un preț", "Add a price")}</Button>}>
              {tr("Prețurile apar automat după ce finalizezi cumpărăturile cu prețuri introduse, sau le poți nota aici (ex. de la piață).", "Prices appear automatically after completing shopping with entered prices, or you can note them here (e.g. from the market).")}
            </EmptyState>
          ) : (
            <>
              {view.brands.length > 0 && (
                <>
                  <SectionTitle>{view.brands.every((r) => r.unit === "l") ? tr("Prețul pe litru, pe mărci", "Price per liter, by brand") : tr("Prețul pe kg, pe mărci", "Price per kg, by brand")}</SectionTitle>
                  <ul className="app-card divide-y divide-line overflow-hidden">
                    {view.brands.map((r) => {
                      const p = data.prices.find((x) => x.id === r.price_id)!;
                      return (
                        <li key={r.variant_id ?? "_"} className="flex items-center gap-3 px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px]">{view.variantName(r.variant_id) ?? tr("Fără marcă anume", "No specific brand")}</p>
                            <p className="text-xs text-ink-2">
                              <span>{formatShortDate(r.observed_on)}</span> · {view.place(p)} {r.promo && <span className={`${STAMP} text-accent`}>{tr("promoție", "promo")}</span>} {r.stale && <span className={`${STAMP} text-ink-2`}>{tr("preț vechi", "old price")}</span>}
                            </p>
                          </div>
                          <span className="font-medium">
                            {formatRon(r.per)}/{r.unit}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
              <SectionTitle>{tr("Cel mai recent preț, pe locuri", "Latest price, by store")}</SectionTitle>
              <ul className="app-card divide-y divide-line overflow-hidden">
                {view.compare.map(({ p, unitPrice }, k) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px]">
                        {view.place(p)} {k === 0 && view.compare.length > 1 && unitPrice != null && <span className={`${STAMP} text-brand`}>{tr("cel mai bun", "best")}</span>}
                      </p>
                      <p className="text-xs text-ink-2">
                        <span>{formatShortDate(p.observed_on)}</span> · {typeLabel(p.price_type)} · {SOURCE_LABELS[p.source]}
                      </p>
                      {view.receiptName(p) && <p className="text-xs text-ink-2">{tr("pe bon:", "on receipt:")} {view.receiptName(p)}</p>}
                    </div>
                    <span className="text-right">
                      <span className="block font-medium">{unitPrice != null ? `${formatRon(unitPrice)}/${unitLabel(product.default_unit, 1)}` : formatRon(p.amount)}</span>
                      {unitPrice == null && <span className="text-xs text-ink-2">{tr("pentru", "for")} {p.quantity.toLocaleString("ro-RO")} {unitLabel(p.unit, p.quantity)}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              <SectionTitle>{tr("Istoric", "History")}</SectionTitle>
              <ul className="app-card divide-y divide-line overflow-hidden">
                {view.history.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1 text-sm">
                      <p>
                        <span>{formatShortDate(p.observed_on)}</span> · {view.place(p)}
                        {view.variantName(p.variant_id) && ` · ${view.variantName(p.variant_id)}`}
                      </p>
                      <p className="text-xs text-ink-2">
                        <span>
                          {formatRon(p.amount)} {tr("pentru", "for")} {p.quantity.toLocaleString("ro-RO")} {unitLabel(p.unit, p.quantity)}
                        </span>{" "}
                        · {typeLabel(p.price_type)}
                      </p>
                      {view.receiptName(p) && <p className="text-xs text-ink-2">{tr("pe bon:", "on receipt:")} {view.receiptName(p)}</p>}
                    </div>
                    <span className="text-sm">{perUnit(p, product.default_unit) != null ? formatRon(perUnit(p, product.default_unit)) : ""}</span>
                    {!p.transaction_item_id && (
                      <IconButton label={tr("Șterge prețul", "Delete price")} onClick={() => run((ctx) => deletePrice(ctx, p.id))}>
                        <Trash2 size={16} />
                      </IconButton>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ) : (
        <>
          <SectionTitle>{tr("Prețuri recente", "Recent prices")}</SectionTitle>
          {view.recent.length === 0 ? (
            <EmptyState icon={<Tags size={28} />} title={tr("Niciun preț încă", "No prices yet")}>
              {tr("Caută un produs mai sus ca să-i notezi prețul. Prețurile plătite în magazin se salvează singure când finalizezi cumpărăturile.", "Search a product above to record its price. Store prices are saved automatically when you finish shopping.")}
            </EmptyState>
          ) : (
            <ul className="app-card divide-y divide-line overflow-hidden">
              {view.recent.map((p) => {
                const prod = data.products.get(p.product_id);
                const unit = canConvert(p.unit, "kg") ? "kg" : canConvert(p.unit, "l") ? "l" : p.unit;
                const unitPrice = perUnit(p, unit);
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => prod && setProduct(prod)} disabled={!prod} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-left transition-colors duration-150 ease-out hover:bg-surface-2 active:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="text-[15px]">{prod?.name ?? tr("Produs șters", "Deleted product")}</p>
                        <p className="text-xs text-ink-2">
                          <span>{formatShortDate(p.observed_on)}</span> · {view.place(p)}
                        </p>
                      </div>
                      <span className="min-w-0 text-sm tabular">
                        <span className="block font-medium">{formatRon(p.amount)} <span className="text-xs font-normal text-ink-2">{p.transaction_item_id ? tr("plătit", "paid") : tr("înregistrat", "recorded")}</span></span>
                        <span className="block text-xs text-ink-2">
                          {p.quantity.toLocaleString("ro-RO")} {unitLabel(p.unit, p.quantity)}
                          {unitPrice != null && ` · ${formatRon(unitPrice)}/${unitLabel(unit, 1)}`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title={`${tr("Preț pentru", "Price for")} ${product?.name ?? ""}`} footer={<Button block onClick={save} disabled={busy}>{tr("Salvează prețul", "Save price")}</Button>}>
        <div className="flex flex-col gap-4">
          {variantsEnabled && product && (
            <VariantPicker
              variants={view.productVariants}
              brands={data.brands}
              value={variantId}
              onChange={(id) => {
                setVariantId(id);
                // Cu gramajul cunoscut, prețul e de obicei pe un pachet.
                if (id && data.variants.find((v) => v.id === id)?.net_quantity) {
                  setQuantity("1");
                  setUnit("pachet");
                }
              }}
              onCreate={async (input) => (await run((ctx) => createVariant(ctx, { ...input, product_id: product.id }), tr("Am adăugat varianta.", "Variant added."))) ?? null}
            />
          )}
          <div className="grid grid-cols-[1fr_1fr_7rem] gap-2">
            <LabeledInput label={tr("Prețul (lei)", "Price (RON)")} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="8,50" autoFocus error={error} />
            <LabeledInput label={tr("pentru", "for")} inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            <LabeledSelect label={tr("unitate", "unit")} value={unit} onChange={(e) => setUnit(e.target.value as UnitCode)}>
              {SHOPPING_UNITS.map((u) => (
                <option key={u} value={u}>
                  {unitLabel(u, 2)}
                </option>
              ))}
            </LabeledSelect>
          </div>
          <Segmented<PurchaseSource>
            label={tr("De unde", "Where from")}
            value={source}
            onChange={(v) => {
              setSource(v);
              setRetailerId("");
            }}
            options={(["supermarket", "piata", "producator", "alta"] as PurchaseSource[]).map((s) => ({ value: s, label: s === "producator" ? tr("Producător", "Producer") : SOURCE_LABELS[s] }))}
          />
          <LabeledSelect label={source === "supermarket" ? tr("Magazinul", "Store") : source === "piata" ? tr("Piața", "Market") : source === "producator" ? tr("Producătorul", "Producer") : tr("Locul", "Place")} value={retailerId} onChange={(e) => setRetailerId(e.target.value)}>
            <option value="">{tr("Nu contează", "Any")}</option>
            {placeOptions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
            {source !== "supermarket" && <option value="_nou">{tr("+ Adaugă", "+ Add")} {source === "piata" ? tr("o piață", "a market") : source === "producator" ? tr("un producător", "a producer") : tr("un loc", "a place")} {tr("nou", "new")}</option>}
          </LabeledSelect>
          {retailerId === "_nou" && <LabeledInput label={tr("Numele", "Name")} value={newPlace} onChange={(e) => setNewPlace(e.target.value)} placeholder={source === "piata" ? tr("ex. Piața Obor", "e.g. Farmers Market") : tr("ex. Ion, ouă de țară din Bran", "e.g. Local farm eggs")} maxLength={80} />}
          <div className="grid grid-cols-2 gap-2">
            <LabeledInput label={tr("Data", "Date")} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <LabeledSelect label={tr("Tipul", "Type")} value={type} onChange={(e) => setType(e.target.value as PriceType)}>
              <option value="observat">{tr("Văzut la raft/tarabă", "Seen on shelf")}</option>
              <option value="platit">{tr("Plătit", "Paid")}</option>
              <option value="promotie">{tr("Promoție", "Promo")}</option>
              <option value="estimat">{tr("Estimarea mea", "My estimate")}</option>
            </LabeledSelect>
          </div>
        </div>
      </Sheet>
    </>
  );
}

export default function Page() {
  return (
    <AppShell>
      <PricesScreen />
    </AppShell>
  );
}
