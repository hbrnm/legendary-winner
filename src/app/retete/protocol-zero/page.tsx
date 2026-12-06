"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/app/shell";
import { RecipeNavigation } from "@/components/recipes/navigation";
import { EmptyState, PageHeader, Spinner } from "@/components/ui/misc";
import collection from "@/data/recipes/protocol-zero.json";

type Recipe = (typeof collection.recipes)[number];
type MealFilter = "Toate" | "Dimineață" | "Prânz" | "Seară";
type SortMode = "name" | "protein" | "time" | "calories";

const recipes = collection.recipes as Recipe[];

function Macro({ label, value, unit = "g" }: { label: string; value: number | null; unit?: string }) {
  return (
    <div className="rounded-2xl bg-surface-container-low px-3 py-2">
      <p className="text-xs text-ink-2">{label}</p>
      <p className="mt-0.5 text-base font-semibold tabular-nums">{value ?? "—"}{value == null ? "" : unit}</p>
    </div>
  );
}

function RecipeDetail({ recipe }: { recipe: Recipe }) {
  return (
    <div>
      <PageHeader
        variant="compact"
        back={{ href: "/retete/protocol-zero/", label: "Înapoi la Protocol Zero" }}
        title={recipe.name}
        subtitle={`${recipe.meal} · ${recipe.family} · ${recipe.minutes} min`}
      />
      <p className="mb-4 text-sm text-ink-2">Valorile nutriționale și ingredientele sunt preluate din fișierul sursă și se referă la o porție.</p>
      <section aria-label="Valori nutriționale" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Macro label="Energie" value={recipe.kcal} unit=" kcal" />
        <Macro label="Proteine" value={recipe.protein_g} />
        <Macro label="Carbohidrați" value={recipe.carbs_g} />
        <Macro label="Grăsimi" value={recipe.fat_g} />
        <Macro label="Fibre" value={recipe.fiber_g} />
        <Macro label="Plante" value={recipe.plants} unit="" />
        <Macro label="Timp" value={recipe.minutes} unit=" min" />
        <div className="rounded-2xl bg-surface-container-low px-3 py-2">
          <p className="text-xs text-ink-2">Meal prep</p>
          <p className="mt-0.5 text-base font-semibold">{recipe.meal_prep ? "Da" : "Nu"}</p>
        </div>
      </section>

      <section className="mt-5 rounded-3xl border border-outline-variant bg-surface p-4">
        <h2 className="text-base font-semibold">Ingrediente · 1 porție</h2>
        <p className="mt-2 whitespace-pre-line text-sm leading-6 text-ink-2">{recipe.ingredients}</p>
      </section>

      <Link href={"/retete/reteta/?id=" + encodeURIComponent(recipe.catalog_recipe_id)} className="mt-3 flex min-h-12 items-center justify-center rounded-full bg-primary px-5 py-3 text-center text-sm font-semibold text-on-primary transition-colors hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        Verifică ingredientele în cămară
      </Link>
      <p className="mt-2 text-center text-xs text-ink-3">Vezi stocul disponibil, ingredientele lipsă și adaugă ce lipsește pe lista de cumpărături.</p>

      <section className="mt-3 rounded-3xl border border-outline-variant bg-surface p-4">
        <h2 className="text-base font-semibold">Mod de preparare</h2>
        <p className="mt-2 text-sm leading-6 text-ink-2">{recipe.preparation}</p>
        <p className="mt-3 text-xs text-ink-3">Metodă: {recipe.method}</p>
      </section>

      {recipe.protocol_note && (
        <aside className="mt-3 rounded-3xl bg-surface-container-low p-4">
          <h2 className="text-sm font-semibold">Notă din fișierul Protocol Zero</h2>
          <p className="mt-1 text-sm leading-6 text-ink-2">{recipe.protocol_note}</p>
          <p className="mt-2 text-xs text-ink-3">Notă informativă preluată din sursă, nu recomandare medicală.</p>
        </aside>
      )}
    </div>
  );
}

function ProtocolZeroScreen() {
  const params = useSearchParams();
  const selectedId = params.get("id");
  const selected = selectedId ? recipes.find((recipe) => recipe.id === selectedId) : undefined;
  const [query, setQuery] = useState("");
  const [meal, setMeal] = useState<MealFilter>("Toate");
  const [family, setFamily] = useState("Toate");
  const [sort, setSort] = useState<SortMode>("name");
  const families = useMemo(() => [...new Set(recipes.map((recipe) => recipe.family))].sort((a, b) => a.localeCompare(b, "ro")), []);
  const filtered = useMemo(() => {
    const words = query.trim().toLocaleLowerCase("ro").split(/\s+/).filter(Boolean);
    return recipes
      .filter((recipe) => meal === "Toate" || recipe.meal === meal)
      .filter((recipe) => family === "Toate" || recipe.family === family)
      .filter((recipe) => words.every((word) => `${recipe.name} ${recipe.ingredients} ${recipe.family}`.toLocaleLowerCase("ro").includes(word)))
      .sort((a, b) => sort === "protein" ? b.protein_g - a.protein_g : sort === "time" ? a.minutes - b.minutes : sort === "calories" ? a.kcal - b.kcal : a.name.localeCompare(b.name, "ro"));
  }, [query, meal, family, sort]);

  if (selectedId) {
    if (!selected) {
      return <EmptyState title="Rețeta nu a fost găsită" action={<Link className="font-medium text-brand underline" href="/retete/protocol-zero/">Înapoi la colecție</Link>}>Verifică rețeta selectată.</EmptyState>;
    }
    return <RecipeDetail recipe={selected} />;
  }

  return (
    <div className="kitchen-collection">
      <PageHeader title="Protocol Zero" subtitle="300 de rețete · ingrediente și valori per porție" />
      <RecipeNavigation active="protocol-zero" />

      <label className="mt-4 flex items-center gap-3 rounded-full bg-surface-container-high px-4 focus-within:bg-surface focus-within:ring-2 focus-within:ring-brand/25">
        <span className="sr-only">Caută în Protocol Zero</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Caută rețete sau ingrediente" className="h-12 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-3 focus:outline-none" />
      </label>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className="text-xs font-medium text-ink-2">
          Masă
          <select aria-label="Filtrează după masă" value={meal} onChange={(event) => setMeal(event.target.value as MealFilter)} className="mt-1 h-11 w-full rounded-xl border border-outline-variant bg-surface px-3 text-sm text-ink">
            {(["Toate", "Dimineață", "Prânz", "Seară"] as MealFilter[]).map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-ink-2">
          Familie culinară
          <select aria-label="Filtrează după familie culinară" value={family} onChange={(event) => setFamily(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-outline-variant bg-surface px-3 text-sm text-ink">
            <option value="Toate">Toate familiile</option>
            {families.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-ink-2">
          Sortează
          <select aria-label="Sortează rețetele" value={sort} onChange={(event) => setSort(event.target.value as SortMode)} className="mt-1 h-11 w-full rounded-xl border border-outline-variant bg-surface px-3 text-sm text-ink">
            <option value="name">Alfabetic</option>
            <option value="protein">Cele mai bogate în proteine</option>
            <option value="time">Cele mai rapide</option>
            <option value="calories">Cele mai puține calorii</option>
          </select>
        </label>
      </div>

      <p className="mt-4 text-sm text-ink-2" aria-live="polite">{filtered.length} din {recipes.length} rețete</p>
      {filtered.length === 0 ? (
        <EmptyState title="Nicio rețetă găsită">Încearcă alt termen sau schimbă filtrele.</EmptyState>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {filtered.map((recipe) => (
            <li key={recipe.id}>
              <Link href={`/retete/protocol-zero/?id=${encodeURIComponent(recipe.id)}`} className="block h-full rounded-3xl border border-outline-variant bg-surface p-4 transition-colors hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-brand">{recipe.meal} · {recipe.family}</p>
                    <h2 className="mt-1 font-semibold leading-snug text-ink">{recipe.name}</h2>
                  </div>
                  <span className="shrink-0 rounded-full bg-surface-container-low px-2.5 py-1 text-xs font-semibold tabular-nums">{recipe.minutes} min</span>
                </div>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
                  <span>{recipe.kcal} kcal</span>
                  <span>{recipe.protein_g} g proteine</span>
                  <span>{recipe.fiber_g} g fibre</span>
                  {recipe.meal_prep && <span className="font-medium text-brand">Meal prep</span>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <AppShell>
      <Suspense fallback={<Spinner />}>
        <ProtocolZeroScreen />
      </Suspense>
    </AppShell>
  );
}
