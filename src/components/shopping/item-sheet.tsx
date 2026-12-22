"use client";

import { useId, useState } from "react";
import { Minus, Trash2 } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { AddButton, Button } from "@/components/ui/button";
import { Field, Input, LabeledInput, LabeledSelect, Segmented, TextArea } from "@/components/ui/fields";
import { useLanguage } from "@/components/app/language-provider";
import type { ProductCategory, ProductVariant, PromoRule, PurchaseSource, Retailer, ShoppingList, ShoppingListItem, UnitCode } from "@/lib/domain/types";
import { VariantPicker, type NewVariant } from "./variant-picker";
import { SHOPPING_UNITS, unitLabel } from "@/lib/domain/units";
import { currencyUnitLabel, formatRon, parseMoney, type CurrencyCode } from "@/lib/domain/money";
import { SOURCE_LABELS } from "@/lib/domain/budget";
import type { LineEstimate } from "@/lib/domain/shopping";
import { formatShortDate } from "@/lib/domain/dates";
import { defaultShelfBasis, SHELF_BASES, totalFromShelfPrice, type ShelfBasis } from "@/lib/domain/pricing";

export interface ItemSheetProps {
  item: ShoppingListItem | null;
  estimate: LineEstimate | null;
  categories: ProductCategory[];
  retailers: Retailer[];
  lists: ShoppingList[];
  focusPrice?: boolean;
  /** Variantele produsului liniei; lipsă = fără secțiunea „Marca și ambalajul”. */
  variants?: { list: ProductVariant[]; brands: ReadonlyMap<string, string>; onCreate: (input: NewVariant) => Promise<string | null> };
  onClose: () => void;
  onSave: (patch: Partial<ShoppingListItem>) => void;
  onMove: (listId: string) => void;
  onDelete: () => void;
}

/** „Din prețuri: 12,50 lei · Lidl, 3 oct. · din alt magazin”: de unde vine estimarea. */
function estimateHint(e: LineEstimate, retailers: Retailer[], locale: "ro" | "en"): string {
  const p = e.price;
  const prefix = locale === "en" ? "From prices" : "Din prețuri";
  if (!p) return `${prefix}: ${formatRon(e.amount)}`;
  const where = retailers.find((r) => r.id === p.retailer_id)?.name ?? SOURCE_LABELS[p.source];
  const flags = [
    p.match === "alt_magazin" && (locale === "en" ? "from another store" : "din alt magazin"),
    p.promo && (locale === "en" ? "promo price" : "preț de promoție"),
    p.stale && (locale === "en" ? "old price" : "preț vechi"),
  ].filter(Boolean);
  return [`${prefix}: ${formatRon(e.amount)}`, `${where}, ${formatShortDate(p.observed_on)}`, ...flags].join(" · ");
}

const STEP: Partial<Record<UnitCode, number>> = { kg: 0.5, g: 100, l: 0.5, ml: 250 };

const decimal = (n: number) => String(n).replace(".", ",");

type Shelf = { price: string; basis: ShelfBasis; quantity: string; unit: UnitCode | "" };

/** Totalul din prețul de la raft, sau ce lipsește ca să-l calculăm. */
function shelfTotal(s: Shelf, locale: "ro" | "en", currency: CurrencyCode): { total: number; hint: string } | { error: string } | null {
  if (!s.price.trim()) return null;
  const shelf = parseMoney(s.price);
  if (shelf == null) return { error: locale === "en" ? "That doesn't look like a price. Enter it like 7.99." : "Prețul nu arată a preț. Scrie-l așa: 7,99." };
  const q = s.quantity ? Number(s.quantity.replace(",", ".")) : null;
  if (q == null || !(q > 0)) return { error: locale === "en" ? "Enter the quantity to calculate the total." : "Scrie cantitatea ca să calculăm totalul." };
  const unit = (s.unit || "buc") as UnitCode;
  const b = SHELF_BASES.find((x) => x.basis === s.basis)!;
  const total = totalFromShelfPrice(shelf, s.basis, q, unit);
  if (total == null) {
    const what = unit === "buc" ? (locale === "en" ? "pieces" : "bucățile") : (locale === "en" ? `quantity in ${unitLabel(unit, 2)}` : `cantitatea în ${unitLabel(unit, 2)}`);
    return { error: locale === "en" ? `Price ${b.label} doesn't match ${what}. Pick another basis or enter the total.` : `Prețul ${b.label} nu se potrivește cu ${what}. Alege altă bază sau scrie totalul.` };
  }
  return {
    total,
    hint: locale === "en"
      ? `Calculated: ${decimal(q)} ${unitLabel(unit, q)} × ${shelf.toFixed(2).replace(".", ",")} ${currency}/${b.short}. You can adjust it.`
      : `Calculat: ${decimal(q)} ${unitLabel(unit, q)} × ${shelf.toFixed(2).replace(".", ",")} ${currencyUnitLabel(currency, "ro")}/${b.short}. Îl poți corecta.`,
  };
}

/** Editarea unui produs din listă: cantitate, preț real, magazin, sursă, observații. */
export function ItemSheet(props: ItemSheetProps) {
  if (!props.item) return null;
  return <ItemSheetForm key={props.item.id} {...props} item={props.item} />;
}

function ItemSheetForm({ item, estimate, categories, retailers, lists, focusPrice, variants, onClose, onSave, onMove, onDelete }: ItemSheetProps & { item: ShoppingListItem }) {
  const { locale, currency } = useLanguage();
  const unitLabelMoney = currencyUnitLabel(currency, locale);
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  // O variantă ștearsă între timp nu mai e de ales: linia trece pe „Fără marcă anume”.
  const [variantId, setVariantId] = useState<string | null>(variants?.list.some((v) => v.id === item.variant_id) ? item.variant_id! : null);
  const [quantity, setQuantity] = useState(item.quantity == null ? "" : String(item.quantity).replace(".", ","));
  const [unit, setUnit] = useState<UnitCode | "">(item.unit ?? "");
  const [price, setPrice] = useState(item.actual_price == null ? "" : item.actual_price.toFixed(2).replace(".", ","));
  const [estimated, setEstimated] = useState(item.estimated_price == null ? "" : item.estimated_price.toFixed(2).replace(".", ","));
  const [retailerId, setRetailerId] = useState(item.retailer_id ?? "");
  const [source, setSource] = useState<PurchaseSource>(item.source);
  const [categoryId, setCategoryId] = useState(item.category_id);
  const [priority, setPriority] = useState<"normala" | "ridicata">(item.priority);
  const [note, setNote] = useState(item.note ?? "");
  const [name, setName] = useState(item.name);
  const [promoKind, setPromoKind] = useState<"fara" | "procent" | "multi_buy" | "pret_fix">(item.promo?.kind ?? "fara");
  const [promoVal1, setPromoVal1] = useState(
    item.promo?.kind === "procent"
      ? String(item.promo.percent)
      : item.promo?.kind === "multi_buy"
        ? String(item.promo.buy)
        : item.promo?.kind === "pret_fix"
          ? String(item.promo.promo_unit_price).replace(".", ",")
          : "20",
  );
  const [promoVal2, setPromoVal2] = useState(item.promo?.kind === "multi_buy" ? String(item.promo.free) : "1");
  const [promoCard, setPromoCard] = useState(Boolean(item.promo?.requires_loyalty_card));
  const noteId = useId();
  const [error, setError] = useState<string | null>(null);
  const [atShelf, setAtShelf] = useState(false);
  const [shelf, setShelf] = useState<Pick<Shelf, "price" | "basis">>({ price: "", basis: defaultShelfBasis(item.unit) });
  const computed = atShelf ? shelfTotal({ ...shelf, quantity, unit }, locale, currency) : null;

  /** La raft, orice schimbare a prețului, a bazei sau a cantității recalculează totalul (decizia proprietarului, 12 oct. 2026). */
  function change(next: Partial<Shelf>) {
    if (next.quantity !== undefined) setQuantity(next.quantity);
    if (next.unit !== undefined) setUnit(next.unit);
    const nextShelf = { price: next.price ?? shelf.price, basis: next.basis ?? shelf.basis };
    if (next.price !== undefined || next.basis !== undefined) setShelf(nextShelf);
    if (!atShelf && next.price === undefined && next.basis === undefined) return;
    applyShelf(shelfTotal({ ...nextShelf, quantity: next.quantity ?? quantity, unit: next.unit ?? unit }, locale, currency));
  }

  /** Un total care nu se mai poate calcula se golește, ca să nu rămână unul vechi. */
  function applyShelf(r: ReturnType<typeof shelfTotal>) {
    if (r) setPrice("total" in r ? r.total.toFixed(2).replace(".", ",") : "");
  }

  const step = STEP[(unit || "buc") as UnitCode] ?? 1;
  const q = quantity ? Number(quantity.replace(",", ".")) : null;

  function bump(delta: number) {
    const next = Math.max(step, Math.round(((q ?? 0) + delta) * 1000) / 1000);
    change({ quantity: decimal(next), unit: unit || "buc" });
  }

  function save() {
    const actual = price.trim() ? parseMoney(price) : null;
    const est = estimated.trim() ? parseMoney(estimated) : null;
    if (price.trim() && actual == null) return setError(tr("Prețul nu arată a preț. Scrie-l așa: 12,50.", "That doesn't look like a price. Enter it like 12.50."));
    if (estimated.trim() && est == null) return setError(tr("Prețul estimat nu arată a preț. Scrie-l așa: 12,50.", "The estimated price doesn't look right. Enter it like 12.50."));
    if (q != null && !(q > 0)) return setError(tr("Cantitatea trebuie să fie peste zero (de exemplu 0,5 sau 2).", "Quantity must be greater than zero (e.g. 0.5 or 2)."));
    if (!name.trim()) return setError(tr("Cum se numește produsul?", "What is the product name?"));
    let nextPromo: PromoRule | null = null;
    if (promoKind === "procent") {
      const pct = Number(promoVal1.replace(",", "."));
      if (!Number.isFinite(pct) || pct < 1 || pct > 99) return setError(tr("Procentul promoției trebuie să fie între 1 și 99.", "Discount percentage must be between 1 and 99."));
      nextPromo = { kind: "procent", percent: Math.round(pct), ...(promoCard ? { requires_loyalty_card: true } : {}) };
    } else if (promoKind === "multi_buy") {
      const buy = Math.floor(Number(promoVal1));
      const free = Math.floor(Number(promoVal2));
      if (!Number.isFinite(buy) || buy < 1 || !Number.isFinite(free) || free < 1) return setError(tr("Scrie numere întregi valide pentru promoția N+M (ex. 2+1).", "Enter valid whole numbers for the N+M promo (e.g. 2+1)."));
      nextPromo = { kind: "multi_buy", buy, free, ...(promoCard ? { requires_loyalty_card: true } : {}) };
    } else if (promoKind === "pret_fix") {
      const unitPrice = parseMoney(promoVal1);
      if (unitPrice == null || unitPrice < 0) return setError(tr("Scrie un preț promoțional valid.", "Enter a valid promotional price."));
      nextPromo = { kind: "pret_fix", promo_unit_price: unitPrice, ...(promoCard ? { requires_loyalty_card: true } : {}) };
    }
    const retailer = retailers.find((r) => r.id === retailerId);
    onSave({
      name: name.trim(),
      quantity: q,
      unit: q == null ? null : ((unit || "buc") as UnitCode),
      actual_price: actual,
      estimated_price: est,
      retailer_id: retailerId || null,
      source: retailer?.kind === "piata" ? "piata" : retailer?.kind === "producator" ? "producator" : source,
      category_id: categoryId,
      priority,
      note: note.trim() || null,
      promo: nextPromo,
      ...(variants && item.product_id ? { variant_id: variantId } : {}),
    });
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={item.name}
      footer={
        <div className="flex gap-2">
          <Button variant="danger" onClick={onDelete} icon={<Trash2 size={18} />} aria-label={tr("Șterge din listă", "Remove from list")} className="shrink-0">
            <span className="sr-only sm:not-sr-only">{tr("Șterge", "Delete")}</span>
          </Button>
          <Button className="min-w-0 flex-1" onClick={save}>
            {tr("Salvează", "Save")}
          </Button>
        </div>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label={tr("Cantitate", "Quantity")}>
          <div className="flex min-w-0 items-center gap-1.5">
            <button type="button" aria-label={tr("Mai puțin", "Less")} onClick={() => bump(-step)} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-2">
              <Minus size={18} />
            </button>
            <Input inputMode="decimal" value={quantity} onChange={(e) => change({ quantity: e.target.value })} placeholder="—" className="min-w-0 flex-1 px-2 text-center tabular" aria-label={tr("Cantitate", "Quantity")} />
            <AddButton aria-label={tr("Mai mult", "More")} onClick={() => bump(step)} />
            <select
              aria-label={tr("Unitate", "Unit")}
              value={unit}
              onChange={(e) => change({ unit: e.target.value as UnitCode })}
              className="h-auto min-h-14 w-24 shrink-0 rounded-2xl border-0 bg-surface-container-high px-2.5 py-4 text-base leading-normal text-ink shadow-card focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
            >
              <option value="">{tr("fără unitate", "no unit")}</option>
              {SHOPPING_UNITS.map((u) => (
                <option key={u} value={u}>
                  {unitLabel(u, 2)}
                </option>
              ))}
            </select>
          </div>
        </Field>

        <Segmented<"total" | "raft">
          label={tr("Felul prețului", "Price type")}
          value={atShelf ? "raft" : "total"}
          onChange={(v) => {
            setAtShelf(v === "raft");
            if (v === "raft") applyShelf(shelfTotal({ ...shelf, quantity, unit }, locale, currency));
          }}
          options={[
            { value: "total", label: tr("Total plătit", "Total paid") },
            { value: "raft", label: tr("Preț la raft", "Shelf price") },
          ]}
        />

        {atShelf && (
          <Field label={tr(`Preț la raft (${unitLabelMoney})`, `Shelf price (${currency})`)}>
            <div className="flex items-center gap-2">
              <Input inputMode="decimal" value={shelf.price} onChange={(e) => change({ price: e.target.value })} placeholder="7,99" autoFocus className="min-w-0 flex-1 tabular" aria-label={tr("Preț la raft", "Shelf price")} />
              <select
                aria-label={tr("Baza prețului la raft", "Shelf price basis")}
                value={shelf.basis}
                onChange={(e) => change({ basis: e.target.value as ShelfBasis })}
                className="h-auto min-h-14 w-32 shrink-0 rounded-2xl border-0 bg-surface-container-high px-3 py-4 text-base leading-normal text-ink shadow-card focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              >
                {SHELF_BASES.map((b) => (
                  <option key={b.basis} value={b.basis}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
          </Field>
        )}

        <div className="grid grid-cols-1 gap-3">
          <Field
            label={tr(`Preț plătit (${unitLabelMoney})`, `Price paid (${currency})`)}
            hint={computed && "hint" in computed ? computed.hint : tr("Opțional — pentru toată cantitatea", "Optional — for the full quantity")}
            error={computed && "error" in computed ? computed.error : null}
          >
            <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0,00" autoFocus={focusPrice} className="tabular" aria-label={tr("Preț plătit", "Price paid")} />
          </Field>
        </div>

        <details
          open={Boolean(item.note || item.promo || item.retailer_id || item.priority === "ridicata" || item.source !== "supermarket" || item.estimated_price != null || item.variant_id)}
          className="group/details rounded-2xl border border-line bg-surface"
        >
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-medium text-ink-2 focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
            <span>{tr("Mai multe detalii", "More details")}</span>
            <span className="text-xs text-ink-3 group-open/details:hidden">{tr("magazin, promoție, notițe…", "store, promo, notes…")}</span>
          </summary>
          <div className="flex flex-col gap-4 border-t border-line p-3.5">
            {variants && item.product_id && <VariantPicker variants={variants.list} brands={variants.brands} value={variantId} onChange={setVariantId} onCreate={variants.onCreate} />}

            <Field label={tr(`Preț estimat (${unitLabelMoney})`, `Estimated price (${currency})`)} hint={estimate?.kind === "calculat" ? estimateHint(estimate, retailers, locale) : tr("Opțional", "Optional")}>
              <Input inputMode="decimal" value={estimated} onChange={(e) => setEstimated(e.target.value)} placeholder="—" className="tabular" aria-label={tr("Preț estimat", "Estimated price")} />
            </Field>

            <Field label={tr("De unde", "Where from")}>
              <Segmented<PurchaseSource>
                label={tr("Sursa", "Source")}
                value={source}
                onChange={setSource}
                options={(["supermarket", "piata", "producator", "alta"] as PurchaseSource[]).map((s) => ({
                  value: s,
                  label: locale === "en"
                    ? ({ supermarket: "Supermarket", piata: "Farmers' market", producator: "Producer", alta: "Other" }[s])
                    : (s === "producator" ? "Producător" : SOURCE_LABELS[s]),
                }))}
              />
            </Field>

            <LabeledSelect label={tr("Magazin sau piață", "Store or market")} value={retailerId} onChange={(e) => setRetailerId(e.target.value)}>
              <option value="">{tr("Oriunde", "Anywhere")}</option>
              {retailers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </LabeledSelect>

            <div className="grid grid-cols-2 gap-3">
              <LabeledSelect label={tr("Categorie", "Category")} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </LabeledSelect>
              <LabeledSelect label={tr("Prioritate", "Priority")} value={priority} onChange={(e) => setPriority(e.target.value as "normala" | "ridicata")}>
                <option value="normala">{tr("Normală", "Normal")}</option>
                <option value="ridicata">{tr("Important", "High")}</option>
              </LabeledSelect>
            </div>

            <LabeledInput label={tr("Numele produsului", "Product name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />

            <div className="space-y-2 rounded-2xl bg-surface-2 p-3">
              <LabeledSelect
                label={tr("Promoție (opțional)", "Promo (optional)")}
                value={promoKind}
                onChange={(e) => {
                  const next = e.target.value as "fara" | "procent" | "multi_buy" | "pret_fix";
                  setPromoKind(next);
                  if (next === "procent") setPromoVal1("20");
                  if (next === "multi_buy") { setPromoVal1("2"); setPromoVal2("1"); }
                  if (next === "pret_fix") setPromoVal1("");
                }}
              >
                <option value="fara">{tr("Fără promoție", "No promo")}</option>
                <option value="procent">{tr("Reducere procentuală (%)", "Percentage discount (%)")}</option>
                <option value="multi_buy">{tr("Ofertă tip N+M (ex. 2+1)", "Multi-buy deal (e.g. 2+1)")}</option>
                <option value="pret_fix">{tr("Preț fix promoțional", "Fixed promo price")}</option>
              </LabeledSelect>
              {promoKind === "procent" && (
                <LabeledInput label={tr("Reducere (%)", "Discount (%)")} inputMode="numeric" value={promoVal1} onChange={(e) => setPromoVal1(e.target.value)} placeholder={tr("ex. 20", "e.g. 20")} />
              )}
              {promoKind === "multi_buy" && (
                <div className="grid grid-cols-2 gap-2">
                  <LabeledInput label={tr("Cumperi", "Buy")} inputMode="numeric" value={promoVal1} onChange={(e) => setPromoVal1(e.target.value)} placeholder="2" />
                  <LabeledInput label={tr("Gratuit", "Free")} inputMode="numeric" value={promoVal2} onChange={(e) => setPromoVal2(e.target.value)} placeholder="1" />
                </div>
              )}
              {promoKind === "pret_fix" && (
                <LabeledInput label={tr(`Preț promoțional / unitate (${currency})`, `Promo price / unit (${currency})`)} inputMode="decimal" value={promoVal1} onChange={(e) => setPromoVal1(e.target.value)} placeholder={tr("ex. 9,50", "e.g. 9.50")} />
              )}
              {promoKind !== "fara" && (
                <label className="flex min-h-10 items-center gap-2 text-xs text-ink-2">
                  <input type="checkbox" checked={promoCard} onChange={(e) => setPromoCard(e.target.checked)} className="h-4 w-4 rounded accent-brand" />
                  {tr("Necesită card de fidelitate", "Requires loyalty card")}
                </label>
              )}
            </div>

            <Field label={tr("Observații", "Notes")} htmlFor={noteId}>
              <TextArea id={noteId} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={tr("ex. cel de 3,5% grăsime", "e.g. 3.5% fat")} className="min-h-16" />
            </Field>

            {lists.length > 0 && (
              <LabeledSelect label={tr("Mută în altă listă", "Move to another list")} value="" onChange={(e) => e.target.value && onMove(e.target.value)}>
                <option value="">{tr("Alege lista…", "Choose list…")}</option>
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </LabeledSelect>
            )}
          </div>
        </details>

        {error && (
          <p role="alert" className="text-sm text-accent">
            {error}
          </p>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  );
}
