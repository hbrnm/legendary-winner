"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, Trash2, Upload } from "@/components/ui/icons";
import { AppShell } from "@/components/app/shell";
import { useApp } from "@/components/app/app-provider";
import { useAction, useData } from "@/components/app/hooks";
import { useLanguage } from "@/components/app/language-provider";
import { AddMark, Button, IconButton } from "@/components/ui/button";
import { VariantPicker } from "@/components/shopping/variant-picker";
import { Badge, Card, EmptyState, PageHeader, Spinner } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import { Field, LabeledInput, LabeledSelect, Segmented, Toggle } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { ALLERGEN_LABELS } from "@/components/recipes/recipe-visual";
import { createCategory, createProduct, createRetailer, createVariant, deleteVariant, updateCategory, updateProduct, updateRetailer, deleteProduct } from "@/lib/services/catalog";
import { variantLabel, variantsOf } from "@/lib/domain/variants";
import { visible } from "@/lib/services/queries";
import { normalize } from "@/lib/domain/search";
import { parseProductImport, type ImportResult } from "@/lib/domain/csv-import";
import { UNIT_CODES, unitLabel } from "@/lib/domain/units";
import type { Allergen, Product, ProductCategory, Retailer, RetailerKind, UnitCode } from "@/lib/domain/types";

type Tab = "produse" | "categorii" | "retete" | "magazine" | "import";
const MONTHS = ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "nov", "dec"];

interface ProductDraft {
  id: string | null;
  name: string;
  category_id: string;
  subcategory: string;
  default_unit: UnitCode;
  ean: string;
  is_market_typical: boolean;
  is_traditional: boolean;
  season_months: number[];
  allergens: Allergen[];
  aliases: string;
}

function AdminScreen() {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const { isAppAdmin, mode, variantsEnabled } = useApp();
  const { run, busy } = useAction();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("produse");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [cat, setCat] = useState<Partial<ProductCategory> | null>(null);
  const [ret, setRet] = useState<Partial<Retailer> | null>(null);
  const [importText, setImportText] = useState("");
  const [preview, setPreview] = useState<ImportResult | null>(null);

  const data = useData(async (ctx) => {
    const [products, categories, aliases, recipes, retailers, variants, brands] = await Promise.all([
      ctx.db.products.toArray(),
      visible(ctx.db, "product_categories", ctx.householdId),
      ctx.db.product_aliases.toArray(),
      ctx.db.recipes.toArray(),
      ctx.db.retailers.toArray(),
      ctx.db.product_variants.toArray(),
      ctx.db.brands.toArray(),
    ]);
    const global = <T extends { household_id: string | null; deleted_at: string | null }>(xs: T[]) => xs.filter((x) => x.household_id === null && !x.deleted_at);
    const aliasMap = new Map<string, string[]>();
    for (const a of global(aliases)) aliasMap.set(a.product_id, [...(aliasMap.get(a.product_id) ?? []), a.alias]);
    return {
      products: global(products).sort((a, b) => a.name.localeCompare(b.name, "ro")),
      categories: global(categories).sort((a, b) => a.sort_order - b.sort_order),
      aliasMap,
      recipes: global(recipes).sort((a, b) => a.name.localeCompare(b.name, "ro")),
      retailers: global(retailers).sort((a, b) => a.name.localeCompare(b.name, "ro")),
      variants: global(variants),
      brands: new Map(global(brands).map((b) => [b.id, b.name])),
    };
  });

  const products = useMemo(() => {
    if (!data) return [];
    const q = normalize(query);
    return data.products.filter((p) => !q || normalize(`${p.name} ${(data.aliasMap.get(p.id) ?? []).join(" ")}`).includes(q)).slice(0, 100);
  }, [data, query]);

  if (!isAppAdmin) return <EmptyState title={tr("Doar pentru administratori", "Admins only")}>{tr("Administrarea catalogului comun e disponibilă doar conturilor de administrator.", "Shared catalog management is only available to admin accounts.")}</EmptyState>;
  if (!data) return <Spinner />;
  const catName = new Map(data.categories.map((c) => [c.id, c.name]));

  function editProduct(p: Product | null) {
    setDraft(
      p
        ? {
            id: p.id,
            name: p.name,
            category_id: p.category_id,
            subcategory: p.subcategory ?? "",
            default_unit: p.default_unit,
            ean: p.ean ?? "",
            is_market_typical: p.is_market_typical,
            is_traditional: p.is_traditional,
            season_months: p.season_months,
            allergens: p.allergens,
            aliases: (data!.aliasMap.get(p.id) ?? []).join(", "),
          }
        : { id: null, name: "", category_id: data!.categories[0]?.id ?? "diverse", subcategory: "", default_unit: "buc", ean: "", is_market_typical: false, is_traditional: false, season_months: [], allergens: [], aliases: "" },
    );
  }

  async function saveProduct() {
    const d = draft!;
    const input = {
      name: d.name,
      category_id: d.category_id,
      subcategory: d.subcategory.trim() || null,
      default_unit: d.default_unit,
      ean: d.ean.trim() || null,
      is_market_typical: d.is_market_typical,
      is_traditional: d.is_traditional,
      season_months: d.season_months,
      allergens: d.allergens,
      aliases: d.aliases.split(",").map((a) => a.trim()).filter(Boolean),
    };
    const ok = await run(async (ctx) => {
      if (d.id) await updateProduct(ctx, d.id, input);
      else {
        const slug = normalize(d.name).replace(/ /g, "-").slice(0, 60);
        await createProduct(ctx, input, { global: true, id: slug || undefined });
      }
      return true;
    }, tr("Am salvat produsul.", "Product saved."));
    if (ok) setDraft(null);
  }

  async function runImport() {
    if (!preview) return;
    let n = 0;
    await run(async (ctx) => {
      for (const r of preview.rows) {
        const slug = normalize(r.name).replace(/ /g, "-").slice(0, 60);
        await createProduct(ctx, { name: r.name, category_id: r.category_id, default_unit: r.default_unit, ean: r.ean, is_market_typical: r.is_market_typical, aliases: r.aliases }, { global: true, id: slug });
        n++;
      }
    });
    toast(tr(`Am importat ${n} produse.`, `Imported ${n} products.`));
    setPreview(null);
    setImportText("");
  }

  return (
    <>
      <PageHeader title={tr("Administrare catalog", "Catalog admin")} subtitle={mode === "demo" ? tr("Mod demonstrativ: modificările rămân pe acest dispozitiv.", "Demo mode: changes stay on this device.") : tr("Modificările ajung la toți utilizatorii.", "Changes reach all users.")} />
      <div className="-mx-4 overflow-x-auto px-4">
        <div className="min-w-[32rem]">
          <Segmented<Tab>
            label={tr("Secțiune", "Section")}
            value={tab}
            onChange={setTab}
            options={[
              { value: "produse", label: tr(`Produse (${data.products.length})`, `Products (${data.products.length})`) },
              { value: "categorii", label: tr("Categorii", "Categories") },
              { value: "retete", label: tr("Rețete", "Recipes") },
              { value: "magazine", label: tr("Magazine", "Stores") },
              { value: "import", label: "Import" },
            ]}
          />
        </div>
      </div>

      {tab === "produse" && (
        <div className="mt-4">
          <div className="flex gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-surface-container-high px-4 transition-all duration-150 focus-within:bg-surface focus-within:ring-2 focus-within:ring-brand/25">
              <Search size={18} className="shrink-0 text-ink-3" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("Caută după nume sau sinonim", "Search by name or alias")} aria-label={tr("Caută produse", "Search products")} className="h-12 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-3 focus:outline-none" />
            </div>
            <Button icon={<AddMark size={18} />} onClick={() => editProduct(null)}>
              {tr("Produs", "Product")}
            </Button>
          </div>
          <ul className="app-card mt-3 divide-y divide-line overflow-hidden">
            {products.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => editProduct(p)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-ink">{p.name}</span>
                    <span className="block truncate text-xs text-ink-2">
                      {catName.get(p.category_id)} · {unitLabel(p.default_unit, 1)}
                      {(data.aliasMap.get(p.id) ?? []).length > 0 && ` · ${(data.aliasMap.get(p.id) ?? []).join(", ")}`}
                    </span>
                  </span>
                  {p.is_market_typical && <Badge tone="brand">{tr("piață", "market")}</Badge>}
                </button>
              </li>
            ))}
          </ul>
          {products.length === 100 && <p className="mt-2 text-xs text-ink-2">{tr("Se arată primele 100. Caută ca să restrângi.", "Showing first 100. Search to narrow down.")}</p>}
        </div>
      )}

      {tab === "categorii" && (
        <div className="mt-4">
          <Button icon={<AddMark size={18} />} onClick={() => setCat({ name: "", icon: "tag", is_food: true, sort_order: (data.categories.length + 1) * 10 })}>
            {tr("Categorie", "Category")}
          </Button>
          <ul className="app-card mt-3 divide-y divide-line overflow-hidden">
            {data.categories.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setCat(c)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2">
                  <span className="w-8 text-xs text-ink-2 tabular">{c.sort_order}</span>
                  <span className="flex-1 text-[15px] font-medium text-ink">{c.name}</span>
                  {!c.is_food && <Badge>{tr("nealimentar", "non-food")}</Badge>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "retete" && (
        <div className="mt-4">
          <Link href="/retete/editare/?global=1" className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-5 text-[15px] font-medium text-on-primary transition-colors hover:bg-brand-strong">
            <AddMark size={18} /> {tr("Rețetă în catalogul comun", "Recipe in shared catalog")}
          </Link>
          <ul className="app-card mt-3 divide-y divide-line overflow-hidden">
            {data.recipes.map((r) => (
              <li key={r.id}>
                <Link href={`/retete/editare/?id=${r.id}`} className="block px-4 py-3 text-[15px] font-medium text-ink transition-colors hover:bg-surface-2">
                  {r.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "magazine" && (
        <div className="mt-4">
          <Button icon={<AddMark size={18} />} onClick={() => setRet({ name: "", kind: "supermarket" })}>
            {tr("Magazin", "Store")}
          </Button>
          <ul className="app-card mt-3 divide-y divide-line overflow-hidden">
            {data.retailers.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setRet(r)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2">
                  <span className="flex-1 text-[15px] font-medium text-ink">{r.name}</span>
                  <Badge>{r.kind}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "import" && (
        <Card className="mt-4 flex flex-col gap-3 p-4">
          <p className="text-sm text-ink-2">
            {tr(
              "Import controlat de produse în catalogul comun, din CSV. Coloane: ",
              "Controlled CSV import of products into the shared catalog. Columns: ",
            )}
            <code>nume;categorie;unitate;sinonime;ean;piata</code>.{" "}
            {tr(
              "Sinonimele se separă cu „|”, piața e „da” sau „nu”. Vezi întâi previzualizarea; produsele existente nu se dublează. Prețurile nu se importă.",
              "Separate aliases with “|”, market is “da” or “nu”. Check the preview first; existing products are skipped. Prices are not imported.",
            )}
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            aria-label={tr("Alege fișierul CSV", "Choose CSV file")}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setImportText(await f.text());
            }}
            className="text-sm"
          />
          <Field label={tr("sau lipește conținutul", "or paste contents")}>
            <textarea value={importText} onChange={(e) => setImportText(e.target.value)} className="min-h-32 rounded-2xl border-0 bg-surface-container-high p-4 text-xs shadow-card focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand" />
          </Field>
          <Button variant="secondary" icon={<Upload size={18} />} disabled={!importText.trim()} onClick={() => setPreview(parseProductImport(importText, data.categories, data.products.map((p) => p.name)))}>
            {tr("Previzualizează", "Preview")}
          </Button>
          {preview && (
            <div className="flex flex-col gap-2 text-sm">
              <p>
                <strong>{preview.rows.length}</strong> {tr("produse noi", "new products")} · {preview.duplicates.length} {tr("existente (se sar)", "existing (skipped)")} · {preview.errors.length} {tr("rânduri cu erori", "error rows")}
              </p>
              {preview.errors.length > 0 && (
                <ul className="rounded-2xl bg-accent-soft p-3 text-accent">
                  {preview.errors.slice(0, 20).map((e) => (
                    <li key={e.line}>
                      {tr("Rândul", "Row")} {e.line}: {e.message}
                    </li>
                  ))}
                </ul>
              )}
              {preview.rows.length > 0 && (
                <Button onClick={runImport} disabled={busy}>
                  {tr(`Importă ${preview.rows.length} produse`, `Import ${preview.rows.length} products`)}
                </Button>
              )}
            </div>
          )}
        </Card>
      )}

      <Sheet open={draft !== null} onClose={() => setDraft(null)} title={draft?.id ? tr("Modifică produsul", "Edit product") : tr("Produs nou", "New product")} footer={
        <div className="flex gap-2">
          {draft?.id && (
            <Button
              variant="danger"
              onClick={async () => {
                await run((ctx) => deleteProduct(ctx, draft.id!), tr("Am scos produsul din catalog.", "Product removed from catalog."));
                setDraft(null);
              }}
            >
              {tr("Scoate", "Remove")}
            </Button>
          )}
          <Button block onClick={saveProduct} disabled={busy}>
            {tr("Salvează", "Save")}
          </Button>
        </div>
      }>
        {draft && (
          <div className="flex flex-col gap-4">
            <LabeledInput label={tr("Numele produsului", "Product name")} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={120} />
            <div className="grid grid-cols-2 gap-2">
              <LabeledSelect label={tr("Categorie", "Category")} value={draft.category_id} onChange={(e) => setDraft({ ...draft, category_id: e.target.value })}>
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </LabeledSelect>
              <LabeledSelect label={tr("Unitate", "Unit")} value={draft.default_unit} onChange={(e) => setDraft({ ...draft, default_unit: e.target.value as UnitCode })}>
                {UNIT_CODES.map((u) => (
                  <option key={u} value={u}>
                    {unitLabel(u, 2)}
                  </option>
                ))}
              </LabeledSelect>
            </div>
            <LabeledInput label={tr("Subcategorie", "Subcategory")} value={draft.subcategory} onChange={(e) => setDraft({ ...draft, subcategory: e.target.value })} maxLength={60} />
            <LabeledInput label={tr("Sinonime (separate prin virgulă)", "Aliases (comma-separated)")} value={draft.aliases} onChange={(e) => setDraft({ ...draft, aliases: e.target.value })} />
            <LabeledInput label={tr("Cod EAN/GTIN", "EAN/GTIN code")} inputMode="numeric" value={draft.ean} onChange={(e) => setDraft({ ...draft, ean: e.target.value })} />
            {variantsEnabled && draft.id && (
              <Field label={tr("Variante în catalogul comun", "Variants in shared catalog")}>
                <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line empty:hidden">
                  {variantsOf(data.variants, draft.id).map((v) => (
                    <li key={v.id} className="flex items-center gap-2 py-1 pl-3 pr-1 text-sm">
                      <span className="min-w-0 flex-1">{variantLabel(v, v.brand_id ? data.brands.get(v.brand_id) : null)}</span>
                      <IconButton label={tr("Scoate varianta", "Remove variant")} onClick={() => run((ctx) => deleteVariant(ctx, v.id))}>
                        <Trash2 size={16} />
                      </IconButton>
                    </li>
                  ))}
                </ul>
                <VariantPicker
                  createOnly
                  variants={[]}
                  brands={data.brands}
                  value={null}
                  onChange={() => {}}
                  onCreate={async (input) => (await run((ctx) => createVariant(ctx, { ...input, product_id: draft.id! }, { global: true }), tr("Am adăugat varianta.", "Variant added."))) ?? null}
                />
              </Field>
            )}
            <Toggle checked={draft.is_market_typical} onChange={(v) => setDraft({ ...draft, is_market_typical: v })} label={tr("Se cumpără des la piață", "Often bought at farmers' market")} />
            <Toggle checked={draft.is_traditional} onChange={(v) => setDraft({ ...draft, is_traditional: v })} label={tr("Produs tradițional", "Traditional product")} />
            <Field label={tr("Luni de sezon", "Seasonal months")}>
              <div className="flex flex-wrap gap-1.5">
                {MONTHS.map((m, k) => {
                  const on = draft.season_months.includes(k + 1);
                  return (
                    <button key={m} type="button" aria-pressed={on} onClick={() => setDraft({ ...draft, season_months: on ? draft.season_months.filter((x) => x !== k + 1) : [...draft.season_months, k + 1].sort((a, b) => a - b) })} className={`h-12 w-12 rounded-xl border text-sm ${on ? "border-brand bg-brand text-brand-ink" : "border-line"}`}>
                      {m}
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label={tr("Alergeni", "Allergens")}>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(ALLERGEN_LABELS) as Allergen[]).map((a) => {
                  const on = draft.allergens.includes(a);
                  return (
                    <button key={a} type="button" aria-pressed={on} onClick={() => setDraft({ ...draft, allergens: on ? draft.allergens.filter((x) => x !== a) : [...draft.allergens, a] })} className={`h-12 rounded-xl border px-2.5 text-sm ${on ? "border-warn bg-warn-soft text-warn" : "border-line"}`}>
                      {ALLERGEN_LABELS[a]}
                    </button>
                  );
                })}
              </div>
            </Field>
          </div>
        )}
      </Sheet>

      <Sheet open={cat !== null} onClose={() => setCat(null)} title={cat?.id ? tr("Modifică categoria", "Edit category") : tr("Categorie nouă", "New category")} footer={
        <Button
          block
          onClick={async () => {
            const c = cat!;
            const input = { name: c.name ?? "", icon: c.icon ?? "tag", is_food: c.is_food ?? true, sort_order: Number(c.sort_order) || 500 };
            const ok = await run(async (ctx) => {
              if (c.id) await updateCategory(ctx, c.id, input);
              else await createCategory(ctx, input, { global: true });
              return true;
            });
            if (ok) setCat(null);
          }}
        >
          {tr("Salvează", "Save")}
        </Button>
      }>
        {cat && (
          <div className="flex flex-col gap-4">
            <LabeledInput label={tr("Nume", "Name")} value={cat.name ?? ""} onChange={(e) => setCat({ ...cat, name: e.target.value })} maxLength={60} />
            <LabeledInput label={tr("Ordinea în listă (raionul)", "List order (aisle)")} inputMode="numeric" value={String(cat.sort_order ?? "")} onChange={(e) => setCat({ ...cat, sort_order: Number(e.target.value) })} />
            <Toggle checked={cat.is_food ?? true} onChange={(v) => setCat({ ...cat, is_food: v })} label={tr("Alimente", "Food")} description={tr("Dezactivează pentru curățenie, igienă etc. (contează la bugetul de alimente).", "Disable for cleaning, hygiene, etc. (counts toward food budget).")} />
          </div>
        )}
      </Sheet>

      <Sheet open={ret !== null} onClose={() => setRet(null)} title={ret?.id ? tr("Modifică magazinul", "Edit store") : tr("Magazin nou", "New store")} footer={
        <Button
          block
          onClick={async () => {
            const r = ret!;
            const input = { name: r.name ?? "", kind: (r.kind ?? "supermarket") as RetailerKind, details: null };
            const ok = await run(async (ctx) => {
              if (r.id) await updateRetailer(ctx, r.id, input);
              else await createRetailer(ctx, input, { global: true });
              return true;
            });
            if (ok) setRet(null);
          }}
        >
          {tr("Salvează", "Save")}
        </Button>
      }>
        {ret && (
          <div className="flex flex-col gap-4">
            <LabeledInput label={tr("Nume", "Name")} value={ret.name ?? ""} onChange={(e) => setRet({ ...ret, name: e.target.value })} maxLength={80} />
            <LabeledSelect label={tr("Tip", "Type")} value={ret.kind ?? "supermarket"} onChange={(e) => setRet({ ...ret, kind: e.target.value as RetailerKind })}>
              <option value="supermarket">Supermarket</option>
              <option value="hipermarket">{tr("Hipermarket", "Hypermarket")}</option>
              <option value="discount">Discount</option>
              <option value="proximitate">{tr("Magazin de proximitate", "Convenience store")}</option>
              <option value="cash_carry">Cash & carry</option>
              <option value="alta">{tr("Altul", "Other")}</option>
            </LabeledSelect>
          </div>
        )}
      </Sheet>
    </>
  );
}

export default function Page() {
  return (
    <AppShell wide>
      <AdminScreen />
    </AppShell>
  );
}
