"use client";

import { Suspense, useMemo, useRef, useState, type Ref } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { RecipeNavigation } from "@/components/recipes/navigation";
import { ArrowRight, ChefHat, ChevronDown, Clock, Heart, Search, SlidersHorizontal, Users } from "@/components/ui/icons";
import { AppShell } from "@/components/app/shell";
import { useLanguage } from "@/components/app/language-provider";
import { useAction, useData } from "@/components/app/hooks";
import { Button } from "@/components/ui/button";
import { Chip, ChipGroup, EmptyState, PageHeader, Spinner } from "@/components/ui/misc";
import { AllergenStatusBadge } from "@/components/ui/allergen-badge";
import { evaluateRecipeAllergens } from "@/lib/domain/allergens";
import { RECIPE_CATEGORY_LABELS, RecipeMealBadge } from "@/components/recipes/recipe-visual";
import { RecipeImage } from "@/components/recipes/recipe-photo";
import { owned, priceIndex, visible } from "@/lib/services/queries";
import { normalize } from "@/lib/domain/search";
import { recipeCost, recipesUsingProducts, totalMinutes, whatCanICook, readyToCook } from "@/lib/domain/recipes";
import { productUnitsOf, toShoppingNeed } from "@/lib/domain/quantities";
import { Sheet } from "@/components/ui/sheet";
import { LabeledSelect } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { formatQuantity } from "@/lib/domain/units";
import { addRecipeToList, toggleFavorite } from "@/lib/services/kitchen";
import { createList } from "@/lib/services/shopping";
import { expiringSoon, expiryState, pantryStock } from "@/lib/domain/pantry";
import { toISODate } from "@/lib/domain/dates";
import { now } from "@/lib/clock";
import { costAmount, partialCostLabel } from "@/components/recipes/recipe-cost";
import type { Recipe } from "@/lib/domain/types";
import { COLLECTION_MEALS, filterRecipes, matchesCollectionMeal, proteinDesserts, sortRecipes, type RecipeSort, type RecipeStyle, type RecipeTimeFilter } from "@/lib/domain/recipe-filters";
import { isAvailableRecipe } from "@/data/recipes/visibility";

const STYLES: RecipeStyle[] = ["carne", "peste", "vegetariene", "de_post", "traditionale"];
const COLLECTION_CATEGORIES = [...COLLECTION_MEALS, { id: "desert", label: "Desert" }, { id: "alte", label: "Alte rețete" }] as const;
const CATEGORY_CARD_TONES: Record<string, string> = {
  mic_dejun: "bg-meal-morning text-meal-morning-ink",
  pranz: "bg-meal-noon text-meal-noon-ink",
  cina: "bg-meal-evening text-meal-evening-ink",
  gustare: "bg-meal-snack text-meal-snack-ink",
  desert: "bg-meal-snack text-meal-snack-ink",
  alte: "bg-surface-container text-ink",
};

function RecipesScreen({ captureRef }: { captureRef: Ref<HTMLDivElement> }) {
  const router = useRouter();
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const categoryLabel = (category: string) => {
    const labels: Record<string, string> = {
      mic_dejun: "Breakfast", pranz: "Lunch", cina: "Dinner", gustari: "Snacks",
      carne: "Meat", peste: "Fish", vegetariene: "Vegetarian", de_post: "Fasting",
      traditionale: "Traditional", deserturi: "Desserts", meal_prep: "Meal prep",
    };
    return locale === "en" ? labels[category] ?? RECIPE_CATEGORY_LABELS[category as keyof typeof RECIPE_CATEGORY_LABELS] : RECIPE_CATEGORY_LABELS[category as keyof typeof RECIPE_CATEGORY_LABELS];
  };
  const params = useSearchParams();
  const { run, busy } = useAction();
  const toast = useToast();
  const submitting = useRef(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const [listId, setListId] = useState("");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [time, setTime] = useState<RecipeTimeFilter | null>(null);
  const [style, setStyle] = useState<RecipeStyle | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [readyOnly, setReadyOnly] = useState(false);
  const pantryParam = params.get("pantry") === "1";
  const protocolParam = params.get("protocol") === "1";
  const [pantryOnly, setPantryOnly] = useState(pantryParam);
  const [prevPantryParam, setPrevPantryParam] = useState(pantryParam);
  if (pantryParam !== prevPantryParam) {
    setPrevPantryParam(pantryParam);
    setPantryOnly(pantryParam);
  }
  const [protocolZeroOnly, setProtocolZeroOnly] = useState(protocolParam);
  const [prevProtocolParam, setPrevProtocolParam] = useState(protocolParam);
  if (protocolParam !== prevProtocolParam) {
    setPrevProtocolParam(protocolParam);
    setProtocolZeroOnly(protocolParam);
  }
  const [sort, setSort] = useState<RecipeSort>("name");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [chefOpen, setChefOpen] = useState(false);
  const activeFilters = Number(favoritesOnly) + Number(pantryOnly) + Number(readyOnly) + Number(protocolZeroOnly) + Number(!!time) + Number(!!style) + Number(sort !== "name");
  const hasFilters = Boolean(query.trim() || activeFilters);

  const data = useData(async (ctx) => {
    const [allRecipes, ingredients, products, favorites, prices, pantry, lists, familyProfiles] = await Promise.all([
      visible(ctx.db, "recipes", ctx.householdId),
      visible(ctx.db, "recipe_ingredients", ctx.householdId),
      visible(ctx.db, "products", ctx.householdId),
      owned(ctx.db, "favorite_recipes", ctx.householdId),
      priceIndex(ctx.db, ctx.householdId),
      owned(ctx.db, "pantry_items", ctx.householdId),
      owned(ctx.db, "shopping_lists", ctx.householdId),
      owned(ctx.db, "family_profiles", ctx.householdId),
    ]);
    const recipes = allRecipes.filter((recipe) => isAvailableRecipe(recipe, !ctx.sync));
    const productName = new Map(products.map((p) => [p.id, normalize(p.name)]));
    const productById = new Map(products.map((p) => [p.id, p]));
    const byRecipe = new Map<string, string[]>();
    const ingByRecipe = new Map<string, typeof ingredients>();
    for (const i of ingredients) {
      let pList = byRecipe.get(i.recipe_id);
      if (!pList) { pList = []; byRecipe.set(i.recipe_id, pList); }
      pList.push(i.product_id);
      let iList = ingByRecipe.get(i.recipe_id);
      if (!iList) { iList = []; ingByRecipe.set(i.recipe_id, iList); }
      iList.push(i);
    }
    const allergenEvals = new Map(
      recipes.map((r) => [r.id, evaluateRecipeAllergens(ingByRecipe.get(r.id) ?? [], productById, familyProfiles)]),
    );
    const searchText = new Map(recipes.map((r) => [r.id, normalize(`${r.name} ${r.description ?? ""} ${(byRecipe.get(r.id) ?? []).map((p) => productName.get(p) ?? "").join(" ")}`)]));
    const costs = new Map(
      recipes.map((r) => {
        const c = recipeCost(r, ingByRecipe.get(r.id) ?? [], r.servings, prices);
        return [r.id, c];
      }),
    );
    const today = toISODate(now());
    const activeStock = pantryStock(pantry.filter((p) => expiryState(p, today) !== "expirat"));
    const units = productUnitsOf(products);
    const ready = readyToCook(recipes, ingredients, activeStock, units);
    const allMatches = whatCanICook(recipes, ingredients, activeStock, 0.01, units);
    const matchByRecipe = new Map(allMatches.map((m) => [m.recipe.id, m]));
    const matchRatios = new Map(allMatches.map((m) => [m.recipe.id, m.ratio]));
    const urgentPantry = expiringSoon(pantry.filter((p) => p.quantity > 0), today, 3);
    const urgentIds = new Set(urgentPantry.map((p) => p.product_id).filter((pid): pid is string => Boolean(pid)));
    const urgentUses = new Map(recipesUsingProducts(recipes, ingredients, urgentIds).map((u) => [u.recipe.id, u.uses]));
    const chefSuggestions = [...recipes]
      .filter((r) => (urgentUses.get(r.id)?.length ?? 0) > 0 || (matchRatios.get(r.id) ?? 0) > 0)
      .sort((a, b) =>
        (urgentUses.get(b.id)?.length ?? 0) - (urgentUses.get(a.id)?.length ?? 0) ||
        (matchRatios.get(b.id) ?? 0) - (matchRatios.get(a.id) ?? 0) ||
        totalMinutes(a) - totalMinutes(b) ||
        a.name.localeCompare(b.name, "ro"),
      )
      .slice(0, 5)
      .map((recipe) => ({
        recipe,
        ratio: ready.has(recipe.id) ? 1 : (matchRatios.get(recipe.id) ?? 0),
        missingCount: matchByRecipe.get(recipe.id)?.missing.length ?? 0,
        usesUrgent: (urgentUses.get(recipe.id) ?? []).map((pid) => productById.get(pid)?.name ?? pid),
      }));
    return {
      recipes: recipes.sort((a, b) => a.name.localeCompare(b.name, "ro")),
      searchText,
      favorites: new Set(favorites.map((f) => f.recipe_id)),
      costs,
      ready,
      cook: allMatches.filter((m) => m.ratio >= 0.5),
      matchByRecipe,
      matchRatios,
      chefSuggestions,
      products: productById,
      allergenEvals,
      lists: lists.filter(list => !list.archived_at).sort((a, b) => a.sort_order - b.sort_order),
      pantryCount: pantry.filter((p) => p.quantity > 0).length,
    };
  });

  const filtered = useMemo(() => {
    if (!data) return [];
    const matched = filterRecipes(data.recipes, { query, time, style, favoritesOnly, pantryOnly, readyOnly, protocolZeroOnly }, {
      readyRecipeIds: data.ready,
      searchText: data.searchText,
      favorites: data.favorites,
      pantryRecipeIds: new Set(data.cook.map((m) => m.recipe.id)),
    });
    return sortRecipes(matched, sort, data.matchRatios);
  }, [data, query, time, style, favoritesOnly, pantryOnly, readyOnly, protocolZeroOnly, sort]);

  const near = useMemo(() => {
    if (!data || !readyOnly) return [];
    const candidates = filterRecipes(data.cook.map(match => match.recipe), { query, time, style, favoritesOnly }, {
      searchText: data.searchText,
      favorites: data.favorites,
      pantryRecipeIds: new Set(),
    });
    const ids = new Set(candidates.map(recipe => recipe.id));
    return data.cook.filter(match => match.missing.length > 0 && ids.has(match.recipe.id));
  }, [data, readyOnly, query, time, style, favoritesOnly]);

  if (!data) return <Spinner />;

  const preview = data.cook.find(match => match.recipe.id === previewId);
  const previewLines = preview?.missing.flatMap(need => {
    const product = data.products.get(need.product_id);
    if (!product) return [];
    return [{ name: product.name, ...toShoppingNeed(need, product.default_unit, product) }];
  }) ?? [];
  const targetList = data.lists?.find(list => list.id === listId) ?? data.lists?.[0];

  async function addMissing() {
    if (!preview || !previewLines.length || submitting.current) return;
    submitting.current = true;
    setPreviewError(false);
    try {
      const result = await run(async ctx => {
        const target = targetList?.id ?? await createList(ctx, { name: tr("Cumpărături", "Shopping") });
        const counts = await addRecipeToList(ctx, {
          recipeId: preview.recipe.id,
          servings: preview.recipe.servings,
          listId: target,
          onlyMissing: true,
          skipStaples: true,
          expectedNeeds: previewLines,
        });
        return { ...counts, target };
      });
      if (!result) {
        setPreviewError(true);
        return;
      }
      setPreviewId(null);
      toast(result.added || result.updated ? tr("Am adăugat ce lipsea.", "Added the missing items.") : tr("Ai deja ingredientele necesare.", "You already have the required ingredients."), {
        action: { label: tr("Vezi lista", "View list"), run: () => router.push("/cumparaturi/lista/?id=" + result.target) },
      });
    } finally {
      submitting.current = false;
    }
  }

  const grouped = !showAll && !hasFilters;
  const groups = grouped ? COLLECTION_CATEGORIES.map(({ id, label }) => ({
    id, label, recipes: id === "desert"
      ? proteinDesserts(filtered)
      : filtered.filter((recipe) => (id !== "alte" || !recipe.categories.includes("deserturi")) && matchesCollectionMeal(recipe, id)),
  })) : [];
  const hasOverlappingCategories = groups.reduce((total, group) => total + group.recipes.length, 0) > filtered.length;

  function clearFilters() {
    setQuery("");
    setTime(null);
    setStyle(null);
    setFavoritesOnly(false);
    setPantryOnly(false);
    setReadyOnly(false);
    setProtocolZeroOnly(false);
    setSort("name");
  }

  // Tonal recipe cards remain compact on phones and form a grid on larger screens.
  function renderRecipeRow({ r, extra, action }: { r: Recipe; extra?: React.ReactNode; action?: React.ReactNode }) {
    const c = data!.costs.get(r.id);
    const perServing = c ? costAmount(c.per_serving, c.priced_count, c.costable_count) : null;
    const isFav = data!.favorites.has(r.id);
    const mealCategory = r.categories.find((category) => ["mic_dejun", "pranz", "cina", "gustari"].includes(category));
    const familyCategory = r.categories.find((category) => ["carne", "peste", "vegetariene", "de_post", "traditionale"].includes(category));
    const mealLabel = mealCategory ? categoryLabel(mealCategory) : tr("Alte rețete", "Other recipes");
    const familyLabel = familyCategory ? categoryLabel(familyCategory) : (r.cuisine === "romaneasca" ? tr("Bucătărie românească", "Romanian cuisine") : tr("Bucătărie internațională", "International cuisine"));
    const minutes = totalMinutes(r);
    const match = data!.matchByRecipe?.get(r.id);
    const matchPercent = data!.ready.has(r.id) ? 100 : match ? Math.round(match.ratio * 100) : 0;
    return (
      <li key={r.id} className="min-w-0 overflow-hidden rounded-3xl border border-outline-variant bg-surface transition-colors hover:bg-surface-container-low">
        <div className="flex items-start gap-2">
          <Link href={`/retete/reteta/?id=${encodeURIComponent(r.id)}`} className="block min-w-0 flex-1 p-4 pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            <RecipeImage recipe={r} size="md" />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-brand">{mealLabel} · {familyLabel}</p>
                <h2 className="mt-1 font-semibold leading-snug text-ink">{r.name}</h2>
              </div>
              <span className="shrink-0 rounded-full bg-surface-container-low px-2.5 py-1 text-xs font-semibold tabular-nums">{minutes} min</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
              {r.nutrition && <span>{r.nutrition.kcal} kcal</span>}
              {r.nutrition && <span>{r.nutrition.protein_g} g {tr("proteine", "protein")}</span>}
              {r.nutrition?.fiber_g != null && <span>{r.nutrition.fiber_g} g {tr("fibre", "fiber")}</span>}
              {!r.nutrition && <span>{r.servings} {tr("porții", "servings")}</span>}
              {r.categories.includes("meal_prep") && <span className="font-medium text-brand">Meal prep</span>}
              {c && c.priced_count > 0 && <span>{perServing ? `${perServing}/${tr("porție", "serving")}` : partialCostLabel(c.priced_count, c.costable_count)}</span>}
              {r.household_id && <span className="font-medium text-brand">{tr("A gospodăriei", "Household")}</span>}
              {data?.allergenEvals?.get(r.id) && <AllergenStatusBadge evaluation={data.allergenEvals.get(r.id)!} />}
              {data!.pantryCount > 0 && matchPercent > 0 && (
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${matchPercent === 100 ? "bg-brand-soft text-brand" : "bg-surface-container-high text-ink-2"}`}>
                  {matchPercent}% {tr("în cămară", "in pantry")}
                </span>
              )}
            </div>
            {extra && <div className="mt-2 text-xs text-ink-2">{extra}</div>}
          </Link>
          <button
            type="button"
            aria-label={isFav ? `${tr("Scoate", "Remove")} ${r.name} ${tr("de la favorite", "from favorites")}` : `${tr("Adaugă", "Add")} ${r.name} ${tr("la favorite", "to favorites")}`}
            aria-pressed={isFav}
            onClick={() => void run((ctx) => toggleFavorite(ctx, r.id))}
            className="mr-2 mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-container hover:text-accent focus-visible:outline-2 focus-visible:outline-brand"
          >
            <Heart size={18} className={isFav ? "fill-accent text-accent" : ""} />
          </button>
        </div>
        {action && <div className="px-4 pb-4">{action}</div>}
      </li>
    );
  }

  function renderRecipes(recipes: Recipe[]) {
    return (
      <ul className="grid gap-3 min-[900px]:grid-cols-2">
        {recipes.map((recipe) => {
          const missing = pantryOnly ? data!.cook.find((match) => match.recipe.id === recipe.id)?.missing.length : undefined;
          return renderRecipeRow({ r: recipe, action: readyOnly && <Link href={"/retete/reteta/?id=" + encodeURIComponent(recipe.id) + "&gatit=incepe"} aria-label={tr("Începe să gătești ", "Start cooking ") + recipe.name} className="inline-flex min-h-12 items-center rounded-full bg-primary px-4 text-sm font-semibold text-on-primary">{tr("Începe să gătești", "Start cooking")}</Link>, extra: missing === undefined ? undefined : (
            <p className="mt-1 text-xs text-ink-2">{missing === 0 ? tr("Ai tot ce trebuie", "You have everything you need") : `${tr("Îți lipsesc", "Missing")} ${missing} ${tr("ingrediente", "ingredients")}`}</p>
          ) });
        })}
      </ul>
    );
  }

  return (
    <div className="kitchen-collection">
      <PageHeader
        title={tr("Rețete", "Recipes")}
        captureRef={captureRef}
        subtitle={`${filtered.length === data.recipes.length ? data.recipes.length : `${filtered.length} ${tr("din", "of")} ${data.recipes.length}`} ${tr("rețete", "recipes")}`}
      />
      <RecipeNavigation active={pantryOnly ? "camara" : "retete"} />

      <div className="mt-4 flex items-center gap-2 rounded-full bg-surface-container-high px-4 transition-colors duration-150 focus-within:bg-surface focus-within:ring-2 focus-within:ring-brand/25">
        <Search size={18} className="text-ink-3" aria-hidden />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("Caută rețete", "Search recipes")} aria-label={tr("Caută rețete", "Search recipes")} className="h-12 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-3 focus:outline-none" />
        <button type="button" aria-expanded={filtersOpen} aria-controls="recipe-filters" onClick={() => setFiltersOpen(!filtersOpen)} className={`-mr-2 inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-brand ${filtersOpen || activeFilters > 0 ? "bg-brand font-semibold text-brand-ink shadow-card" : "bg-surface-2/85 text-ink hover:bg-surface-container-high"}`}>
          <SlidersHorizontal size={16} /> {tr("Filtre", "Filters")}{activeFilters > 0 && ` (${activeFilters})`}
        </button>
      </div>
      {filtersOpen && (
        <div id="recipe-filters" className="mt-2 app-card p-3.5">
          <div className="flex flex-wrap gap-2">
            <Chip active={showAll && !hasFilters} onClick={() => {
              clearFilters();
              setShowAll(!showAll || hasFilters);
            }}>{showAll && !hasFilters ? tr("Pe categorii", "By category") : tr("Toate", "All")}</Chip>
            <Chip active={protocolZeroOnly} onClick={() => setProtocolZeroOnly(!protocolZeroOnly)}>Protocol 0</Chip>
            <Chip active={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)}><Heart size={14} /> {tr("Favorite", "Favorites")}</Chip>
            <Chip active={readyOnly} onClick={() => setReadyOnly(!readyOnly)}>{tr("Gata de gătit", "Ready to cook")}</Chip>
            <Chip active={pantryOnly} onClick={() => setPantryOnly(!pantryOnly)}>{tr("Ce pot găti", "What can I cook?")}</Chip>
            <Chip active={chefOpen} onClick={() => { setFiltersOpen(false); setChefOpen(true); }}><ChefHat size={14} /> {tr("Ce gătim?", "Pantry ideas")}</Chip>
          </div>
          <p className="mb-0.5 mt-2 text-xs font-medium text-ink-2">{tr("Timp", "Time")}</p>
          <ChipGroup>
            {([{ id: "30", label: tr("Sub 30 min", "Under 30 min") }, { id: "60", label: tr("Sub 60 min", "Under 60 min") }, { id: "meal_prep", label: tr("Din timp", "Meal prep") }] as const).map((t) => <Chip key={t.id} active={time === t.id} onClick={() => setTime(time === t.id ? null : t.id)}>{t.label}</Chip>)}
          </ChipGroup>
          <p className="mb-0.5 mt-2 text-xs font-medium text-ink-2">{tr("Stil", "Style")}</p>
          <ChipGroup>
            {STYLES.map((s) => <Chip key={s} active={style === s} onClick={() => setStyle(style === s ? null : s)}>{categoryLabel(s)}</Chip>)}
          </ChipGroup>
          <div className="mt-2">
            <LabeledSelect label={tr("Sortează", "Sort by")} value={sort} onChange={(e) => setSort(e.target.value as RecipeSort)}>
              <option value="name">{tr("Alfabetic", "Alphabetical")}</option>
              <option value="pantry">{tr("Potrivire cu cămara", "Pantry match")}</option>
              <option value="protein">{tr("Cele mai bogate în proteine", "Highest protein")}</option>
              <option value="time">{tr("Cele mai rapide", "Quickest")}</option>
              <option value="calories">{tr("Cele mai puține calorii", "Lowest calories")}</option>
            </LabeledSelect>
          </div>
        </div>
      )}
      {pantryOnly && <p className="mt-3 text-sm text-ink-2">{tr("Ai cel puțin jumătate din ingrediente în cămară. Sarea și piperul nu contează.", "You have at least half the ingredients in your pantry. Salt and pepper are not counted.")}</p>}
      <div role="status" className="sr-only">{filtered.length} {filtered.length === 1 ? tr("rețetă", "recipe") : tr("rețete", "recipes")}</div>
      {readyOnly && filtered.length > 0 && <h2 className="mt-5 text-section-title font-semibold">{tr("Ai toate ingredientele", "You have all the ingredients")}</h2>}
      {filtered.length === 0 ? (
        !hasFilters && data.recipes.length === 0 ? (
          <EmptyState
            icon={<ChefHat size={32} />}
            title={tr("Colecția ta de rețete e goală", "Your recipe collection is empty")}
            action={
              <div className="flex flex-col items-center gap-2 sm:flex-row">
                <Link
                  href="/retete/editare/"
                  className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-[15px] font-medium text-on-primary transition-colors hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  {tr("Adaugă o rețetă", "Add a recipe")}
                </Link>
                <Link
                  href="/retete/import/"
                  className="inline-flex h-12 items-center justify-center rounded-full bg-secondary-container px-5 text-[15px] font-medium text-on-secondary-container transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  {tr("Importă din link", "Import from link")}
                </Link>
              </div>
            }
          >
            {tr(
              "Scrie rețetele preferate ale familiei sau importă-le rapid dintr-un link. De aici le pui direct în planul săptămânii și pe lista de cumpărături.",
              "Add your family’s favorite recipes or import them from a link. From here you can plan meals and build your shopping list in one tap.",
            )}
          </EmptyState>
        ) : (
        <EmptyState title={(pantryOnly || readyOnly) && data.pantryCount === 0 ? tr("Cămara e goală", "Your pantry is empty") : favoritesOnly && data.favorites.size === 0 ? tr("Încă nu ai rețete favorite", "You have no favorite recipes yet") : readyOnly ? tr("Nicio rețetă completă", "No complete recipes") : tr("Nicio rețetă găsită", "No recipes found")} action={
          hasFilters ? <Button variant="secondary" onClick={clearFilters}>{tr("Șterge filtrele", "Clear filters")}</Button> : undefined
        }>
          {(pantryOnly || readyOnly) && data.pantryCount === 0 ? <Link href="/camara/" className="font-medium text-brand underline">{tr("Adaugă ce ai acasă", "Add what you have at home")}</Link> : favoritesOnly ? tr("Apasă inima de pe o rețetă ca s-o găsești repede aici.", "Tap the heart on a recipe to find it here quickly.") : tr("Încearcă alt cuvânt sau alt filtru.", "Try another search term or filter.")}
        </EmptyState>
        )
      ) : grouped ? (
        <>
          {(() => {
            const featured = data.recipes.find((r) => data.ready.has(r.id)) ?? data.recipes.find((r) => data.favorites.has(r.id)) ?? data.recipes[0];
            if (!featured) return null;
            return (
              <section aria-label={tr("Rețetă recomandată", "Recommended recipe")} className="mt-4 rounded-[24px] bg-meal-hero text-ink shadow-card">
                <Link href={`/retete/reteta/?id=${featured.id}`} className="block rounded-[24px] p-4 hover:bg-meal-hero-border/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-2">
                      <span className="size-1.5 rounded-full bg-brand" aria-hidden />
                      {data.ready.has(featured.id) ? tr("Gata de gătit din cămară", "Ready to cook from your pantry") : tr("Rețetă recomandată", "Recommended recipe")}
                    </span>
                    <h2 className="mt-1 break-words text-lg font-bold leading-snug">{featured.name}</h2>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
                      <span className="inline-flex items-center gap-1.5 tabular">
                        <Clock size={15} aria-hidden /> {totalMinutes(featured)} min
                      </span>
                      <span className="inline-flex items-center gap-1.5 tabular">
                        <Users size={15} aria-hidden /> {featured.servings} {featured.servings === 1 ? tr("porție", "serving") : tr("porții", "servings")}
                      </span>
                      <span className="ml-auto inline-flex items-center gap-1 font-semibold text-brand">
                        {tr("Vezi rețeta", "View recipe")} <ArrowRight size={16} aria-hidden />
                      </span>
                    </div>
                </Link>
              </section>
            );
          })()}
          <div className="mt-4 grid grid-cols-1 items-start gap-3 min-[350px]:grid-cols-2">
            {groups.map(({ id, label, recipes }) => (
              <details key={id} name="recipe-categories" className="app-card kitchen-category group/category min-w-0 overflow-hidden">
                <summary className={`relative flex min-h-24 cursor-pointer list-none flex-col items-start justify-between gap-2 rounded-[20px] p-4 pr-10 transition-colors focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden ${CATEGORY_CARD_TONES[id] ?? "bg-surface-container text-ink"}`}>
                  <div className="flex flex-col items-start gap-2.5 min-[480px]:flex-row min-[480px]:items-center">
                    <RecipeMealBadge meal={id === "desert" ? "alte" : id} size="sm" plain />
                    <div className="min-w-0">
                      <span className="kitchen-category-title block">{id === "desert" ? tr("Desert", "Desserts") : id === "alte" ? tr("Alte rețete", "Other recipes") : categoryLabel(id) || label}</span>
                      <span className="text-sm opacity-85">{recipes.length} {recipes.length === 1 ? tr("rețetă", "recipe") : tr("rețete", "recipes")}</span>
                    </div>
                  </div>
                  <ChevronDown size={18} aria-hidden className="absolute right-4 bottom-4 shrink-0 opacity-80 group-open/category:rotate-180" />
                </summary>
                <div className="rounded-b-[20px] border-t border-outline-variant bg-bg p-3">
                  {recipes.length ? renderRecipes(recipes) : <p className="px-2 text-sm text-ink-2">{tr("Încă nu sunt rețete pentru această masă.", "No recipes for this meal yet.")}</p>}
                </div>
              </details>
            ))}
          </div>
          {hasOverlappingCategories && <p className="mt-2 text-sm text-ink-2">{tr("Unele rețete apar la mai multe mese. Totalul numără fiecare rețetă o singură dată.", "Some recipes appear under multiple meals. The total counts each recipe only once.")}</p>}
        </>
      ) : (
        <div className="mt-3">{renderRecipes(readyOnly ? [...filtered].sort((a, b) => totalMinutes(a) - totalMinutes(b)) : filtered)}</div>
      )}
      {near.length > 0 && (
        <section aria-labelledby="near-ready-title" className="mt-6">
          <h2 id="near-ready-title" className="mb-3 text-section-title font-semibold">{tr("Îți mai lipsesc câteva ingrediente", "You are missing a few ingredients")}</h2>
          <ul className="grid gap-3 min-[900px]:grid-cols-2">
            {near.map(({ recipe, missing }) => renderRecipeRow({
              r: recipe,
              extra: (
                <p className="mt-2 text-sm text-on-surface-variant">
                  {tr("Lipsesc:", "Missing:")} {missing.map(ingredient => data.products.get(ingredient.product_id)?.name ?? ingredient.product_id).join(", ")}
                </p>
              ), action: (
                <Button variant="outlined" size="sm" className="max-w-full whitespace-normal" onClick={() => {
                  setPreviewError(false);
                  setPreviewId(recipe.id);
                  setListId("");
                }}>{tr("Adaugă ce lipsește pe listă", "Add missing items to list")}</Button>
              ),
            }))}
          </ul>
        </section>
      )}
      <Sheet open={Boolean(preview && previewLines.length)} onClose={() => setPreviewId(null)} title={tr("Ce lipsește", "What is missing")} footer={
        <Button block disabled={busy} onClick={addMissing}>{tr("Adaugă pe listă", "Add to list")}</Button>
      }>
        <p className="text-sm text-on-surface-variant">{preview?.recipe.name} · {preview?.recipe.servings} {preview?.recipe.servings === 1 ? tr("porție", "serving") : tr("porții", "servings")}</p>
        <ul className="mt-3 divide-y divide-outline-variant">
          {previewLines.map((line, index) => (
            <li key={line.product_id + ":" + index} className="flex items-baseline justify-between gap-4 py-3">
              <span>{line.name}{line.note && <small className="block text-on-surface-variant">{line.note}</small>}</span>
              <strong className="shrink-0">{line.quantity == null ? tr("după gust", "to taste") : formatQuantity(line.quantity, line.unit)}</strong>
            </li>
          ))}
        </ul>
        {previewError && <p role="alert" className="mb-3 text-sm text-error">{tr("Lista nu a fost actualizată. Verifică ingredientele și încearcă din nou.", "The list was not updated. Check the ingredients and try again.")}</p>}
        <LabeledSelect label={tr("În lista", "Shopping list")} className="mt-1" value={targetList?.id ?? ""} onChange={event => setListId(event.target.value)}>
          {!targetList && <option value="">{tr("O listă nouă „Cumpărături”", "A new “Shopping” list")}</option>}
          {data.lists?.map(list => <option key={list.id} value={list.id}>{list.name}</option>)}
        </LabeledSelect>
      </Sheet>
      <Sheet open={chefOpen} onClose={() => setChefOpen(false)} title={tr("Ce gătim din cămară", "What can we cook from the pantry?")}>
        {data.pantryCount === 0 ? (
          <div className="space-y-3 text-sm text-ink-2">
            <p>{tr("Cămara este goală. Adaugă ingredientele pe care le ai acasă ca să îți recomandăm rețete potrivite.", "Your pantry is empty. Add the ingredients you have at home so we can recommend suitable recipes.")}</p>
            <Link href="/camara/" className="inline-flex min-h-10 items-center font-semibold text-brand underline">
              {tr("Deschide Cămara →", "Open pantry →")}
            </Link>
          </div>
        ) : !(data.chefSuggestions?.length) ? (
          <p className="text-sm text-ink-2">{tr("Nu am găsit încă rețete care să folosească produsele din cămară.", "No recipes using your pantry items were found yet.")}</p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-ink-2">{tr("Rețete ordonate după ingredientele care expiră curând și ce ai deja în cămară.", "Recipes ranked by ingredients expiring soon and items you already have in your pantry.")}</p>
            <ul className="space-y-2.5">
              {(data.chefSuggestions ?? []).map(({ recipe, ratio, missingCount, usesUrgent }) => {
                const pct = Math.round(ratio * 100);
                const isReady = data.ready.has(recipe.id) || pct === 100;
                return (
                  <li key={recipe.id} className="rounded-2xl border border-outline-variant bg-surface p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/retete/reteta/?id=${encodeURIComponent(recipe.id)}`} className="font-semibold text-ink hover:text-brand">
                        {recipe.name}
                      </Link>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${isReady ? "bg-brand-soft text-brand" : "bg-surface-container-high text-ink-2"}`}>
                        {pct}% {tr("în cămară", "in pantry")}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-2">
                      {totalMinutes(recipe)} min · {recipe.servings} {recipe.servings === 1 ? "porție" : tr("porții", "servings")}
                      {missingCount > 0 ? ` · ${tr("lipsesc", "missing")} ${missingCount}` : ` · ${tr("ai tot ce trebuie", "you have everything")}`}
                    </p>
                    {usesUrgent.length > 0 && (
                      <p className="mt-1.5 text-xs font-medium text-warn">
                        {tr("Folosește ce expiră curând:", "Use items expiring soon:")} {usesUrgent.join(", ")}
                      </p>
                    )}
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Link
                        href={isReady ? `/retete/reteta/?id=${encodeURIComponent(recipe.id)}&gatit=incepe` : `/retete/reteta/?id=${encodeURIComponent(recipe.id)}`}
                        className="inline-flex min-h-9 items-center rounded-full bg-primary px-3.5 text-xs font-semibold text-on-primary"
                      >
                        {isReady ? tr("Începe să gătești", "Start cooking") : tr("Vezi rețeta", "View recipe")}
                      </Link>
                      {!isReady && missingCount > 0 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setChefOpen(false);
                            setPreviewError(false);
                            setPreviewId(recipe.id);
                            setListId("");
                          }}
                        >
                          {tr("Adaugă ce lipsește", "Add missing items")}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Sheet>
    </div>
  );
}

export default function Page() {
  const [captureTarget, setCaptureTarget] = useState<HTMLDivElement | null>(null);

  return (
    <AppShell captureTarget={captureTarget}>
      <Suspense fallback={<Spinner />}>
        <RecipesScreen captureRef={setCaptureTarget} />
      </Suspense>
    </AppShell>
  );
}
