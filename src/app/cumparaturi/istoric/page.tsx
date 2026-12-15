"use client";

import { useState } from "react";
import Link from "next/link";
import { ReceiptIcon, Trash2 } from "@/components/ui/icons";
import { AppShell } from "@/components/app/shell";
import { useAction, useData } from "@/components/app/hooks";
import { useLanguage } from "@/components/app/language-provider";
import { EmptyState, Spinner, PageHeader } from "@/components/ui/misc";
import { ShoppingNavigation } from "@/components/shopping/navigation";
import { ConfirmSheet, Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/fields";
import { owned, spendRecords, visible } from "@/lib/services/queries";
import { deleteTransaction, setTransactionItemAmount } from "@/lib/services/shopping";
import { currencyUnitLabel, formatRon, parseMoney, sumMoney } from "@/lib/domain/money";
import { formatLongDate, formatMonth, localDateOf } from "@/lib/domain/dates";
import { formatQuantity } from "@/lib/domain/units";
import { SOURCE_LABELS } from "@/lib/domain/budget";
import { capitalizeFirst, count } from "@/lib/domain/text";
import type { ShoppingTransaction, ShoppingTransactionItem } from "@/lib/domain/types";

interface Trip {
  tx: ShoppingTransaction;
  /** Pe rândul principal: magazinele, altfel sursa, altfel numele listei (ca la Cheltuieli recente pe Acasă). */
  title: string;
  listNote: string | null;
  items: ShoppingTransactionItem[];
  total: number;
  missing: number;
}

/** Lista în curs: produsele bifate înainte de „Gata”, socotite deja în buget (decizia proprietarului, 23 oct. 2026). */
interface OpenTrip {
  listId: string;
  title: string;
  date: string;
  count: number;
  total: number;
  missing: number;
}

function HistoryScreen() {
  const { locale, currency } = useLanguage();
  const unit = currencyUnitLabel(currency, locale);
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const { run } = useAction();
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const data = useData(async (ctx) => {
    const [txs, items, lists, retailers] = await Promise.all([
      owned(ctx.db, "shopping_transactions", ctx.householdId),
      owned(ctx.db, "shopping_transaction_items", ctx.householdId),
      ctx.db.shopping_lists.where("household_id").equals(ctx.householdId).toArray(),
      visible(ctx.db, "retailers", ctx.householdId),
    ]);
    const listName = new Map(lists.map((l) => [l.id, l.name]));
    const retailerName = new Map(retailers.map((r) => [r.id, r.name]));
    const pending = (await spendRecords(ctx.db, ctx.householdId)).filter((i) => i.transaction_id.startsWith("in-curs:"));
    const openTrips: OpenTrip[] = [...new Set(pending.map((i) => i.transaction_id))].map((key) => {
      const its = pending.filter((i) => i.transaction_id === key);
      const listId = key.slice("in-curs:".length);
      return {
        listId,
        title: tr(`În curs: ${listName.get(listId) ?? "Cumpărături"}`, `In progress: ${listName.get(listId) ?? "Shopping"}`),
        date: its.map((i) => i.purchased_at).sort().at(-1)!,
        count: its.length,
        total: sumMoney(its.map((i) => i.amount ?? 0)),
        missing: its.filter((i) => i.amount == null).length,
      };
    });
    const trips: Trip[] = txs
      .map((tx) => {
        const its = items.filter((i) => i.transaction_id === tx.id).sort((a, b) => (a.receipt_name || a.name).localeCompare(b.receipt_name || b.name, "ro"));
        const places = [...new Set(its.map((i) => (i.retailer_id ? (retailerName.get(i.retailer_id) ?? "") : i.source !== "supermarket" ? SOURCE_LABELS[i.source] : "")).filter(Boolean))];
        const name = tx.list_id ? (listName.get(tx.list_id) ?? tr("Listă ștearsă", "Deleted list")) : tr("Cumpărături", "Shopping");
        const title = (tx.retailer_id ? retailerName.get(tx.retailer_id) : null) || places.join(", ") || name;
        // Lista apare sub titlu doar dacă există și nu e deja titlul.
        return { tx, title, listNote: tx.list_id && title !== name ? name : null, items: its, total: tx.declared_total ?? sumMoney(its.map((i) => i.amount ?? 0)), missing: its.filter((i) => i.amount == null).length };
      })
      .sort((a, b) => (b.tx.completed_at ?? b.tx.started_at).localeCompare(a.tx.completed_at ?? a.tx.started_at));
    return { trips, openTrips };
  });

  if (!data) return <Spinner />;
  const open = data.trips.find((t) => t.tx.id === openId) ?? null;
  const byMonth = new Map<string, { trips: Trip[]; openTrips: OpenTrip[] }>();
  const monthOf = (m: string) => byMonth.get(m) ?? byMonth.set(m, { trips: [], openTrips: [] }).get(m)!;
  for (const t of data.openTrips) monthOf(localDateOf(t.date).slice(0, 7)).openTrips.push(t);
  for (const t of data.trips) monthOf(localDateOf(t.tx.completed_at ?? t.tx.started_at).slice(0, 7)).trips.push(t);

  return (
    <>
      <PageHeader back={{ href: "/cumparaturi/?toate=1", label: tr("Înapoi la liste", "Back to lists") }} title={tr("Istoric", "History")} />
      <ShoppingNavigation active="istoric" />

      {byMonth.size === 0 ? (
        <EmptyState icon={<ReceiptIcon size={32} />} title={tr("Încă nu ai cumpărături finalizate", "No completed shopping trips yet")}>
          {tr("Când termini cumpărăturile dintr-o listă și apeși „Am plătit”, ele apar aici, cu sumele plătite.", "When you finish a shopping list and tap “I paid”, trips appear here with the amounts paid.")}
        </EmptyState>
      ) : (
        [...byMonth.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([month, { trips, openTrips }]) => (
          <section key={month} className="mb-6">
            {/* Registrul lunii: totalul cu cifre aliniate și cumpărăturile într-o listă unitară. */}
            <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
              <h2 className="text-section-title font-semibold capitalize tracking-tight text-on-surface">{formatMonth(`${month}-01`)}</h2>
              <span className="text-[15px] font-medium">{formatRon(sumMoney([...openTrips, ...trips].map((t) => t.total)))}</span>
            </div>
            <ul className="app-card divide-y divide-dashed divide-line overflow-hidden">
              {openTrips.map((t) => (
                <li key={t.listId}>
                  {/* Prețurile se schimbă pe listă, până la „Gata”. */}
                  <Link href={`/cumparaturi/lista/?id=${t.listId}`} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 ease-out hover:bg-surface-2 active:bg-surface-2">
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[15px] font-medium leading-snug">{t.title}</span>
                      <span className="block text-xs leading-snug text-ink-2">
                        {capitalizeFirst(formatLongDate(localDateOf(t.date)))} · <span className="whitespace-nowrap">{locale === "en" ? `${t.count} ${t.count === 1 ? "item" : "items"}` : count(t.count, "produs", "produse")}</span>
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[15px] font-medium">{formatRon(t.total)}</span>
                      {t.missing > 0 && <span className="block text-xs font-medium uppercase tracking-wider text-accent">{t.missing} {tr("fără preț", "no price")}</span>}
                    </span>
                  </Link>
                </li>
              ))}
              {trips.map((t) => (
                <li key={t.tx.id}>
                  <button type="button" onClick={() => setOpenId(t.tx.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 ease-out hover:bg-surface-2 active:bg-surface-2">
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[15px] font-medium leading-snug">{t.title}</span>
                      <span className="block text-xs leading-snug text-ink-2">
                        {capitalizeFirst(formatLongDate(localDateOf(t.tx.completed_at ?? t.tx.started_at)))} · <span className="whitespace-nowrap">{locale === "en" ? `${t.items.length} ${t.items.length === 1 ? "item" : "items"}` : count(t.items.length, "produs", "produse")}</span>
                        {t.listNote && ` · ${t.listNote}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[15px] font-medium">{formatRon(t.total)}</span>
                      {t.missing > 0 && <span className="block text-xs font-medium uppercase tracking-wider text-accent">{t.missing} {tr("fără preț", "no price")}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <Sheet
        open={Boolean(open)}
        onClose={() => {
          setOpenId(null);
          setDrafts({});
        }}
        title={open?.title ?? ""}
        footer={
          <Button variant="danger" onClick={() => setConfirmDelete(true)} icon={<Trash2 size={18} />}>
            {tr("Șterge din istoric", "Delete from history")}
          </Button>
        }
      >
        {open && (
          <div className="flex flex-col gap-1">
            <p className="mb-2 text-sm text-ink-2">
              {capitalizeFirst(formatLongDate(localDateOf(open.tx.completed_at ?? open.tx.started_at)))}
              {open.listNote && ` · ${open.listNote}`}. {open.tx.declared_total != null
                ? tr("Totalul declarat rămâne suma plătită. Prețurile individuale completează istoricul de prețuri.", "The declared total remains the amount paid. Individual prices update price history.")
                : tr("Completează prețurile lipsă: intră în buget și în istoricul de prețuri.", "Fill in missing prices: they count toward the budget and price history.")}
            </p>
            <ul className="divide-y divide-line">
              {open.items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    {/* Numele de pe bon sus, produsul din catalog dedesubt (.tasks/016). */}
                    <p className="text-[15px]">{i.receipt_name || i.name}</p>
                    <p className="text-xs text-ink-2">
                      {i.receipt_name && `${i.name} · `}
                      <span>{formatQuantity(i.quantity, i.unit)}</span>
                    </p>
                  </div>
                  {/* Input are w-full: lățimea fixă stă pe container, ca numele să aibă loc. */}
                  <div className="w-28 shrink-0">
                    <Input
                      inputMode="decimal"
                      aria-label={tr(`Suma pentru ${i.receipt_name || i.name}`, `Amount for ${i.receipt_name || i.name}`)}
                      className="text-right"
                      placeholder={unit}
                      value={drafts[i.id] ?? (i.amount == null ? "" : i.amount.toFixed(2).replace(".", ","))}
                      onChange={(e) => setDrafts((d) => ({ ...d, [i.id]: e.target.value }))}
                      onBlur={async (e) => {
                        const raw = e.target.value.trim();
                        const amount = raw ? parseMoney(raw) : null;
                        if (raw && amount == null) return;
                        if (amount !== i.amount) await run((ctx) => setTransactionItemAmount(ctx, i.id, amount));
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex justify-between border-t border-line pt-3 font-semibold">
              <span>Total</span>
              <span>{formatRon(open.total)}</span>
            </p>
          </div>
        )}
      </Sheet>

      <ConfirmSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={tr("Ștergi cumpărătura din istoric?", "Delete trip from history?")}
        message={tr("Suma ei dispare din buget și din rapoarte, pentru toți membrii gospodăriei.", "Its total will be removed from the budget and reports for all household members.")}
        confirmLabel={tr("Șterge", "Delete")}
        onConfirm={async () => {
          const id = openId!;
          setOpenId(null);
          await run((ctx) => deleteTransaction(ctx, id), tr("Am șters cumpărătura din istoric.", "Trip deleted from history."));
        }}
      />
    </>
  );
}

export default function Page() {
  return (
    <AppShell>
      <HistoryScreen />
    </AppShell>
  );
}
