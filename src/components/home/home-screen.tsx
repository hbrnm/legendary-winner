"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type Ref } from "react";
import { ArrowRight, BasketIcon, ChefHat, Clock, JarIcon, PurseIcon, WarmBowlIcon } from "@/components/ui/icons";
import { useApp } from "@/components/app/app-provider";
import { useLanguage } from "@/components/app/language-provider";
import { useAction, useData } from "@/components/app/hooks";
import { ProductSearch } from "@/components/shopping/product-search";
import { Spinner } from "@/components/ui/misc";
import { BentoGrid, StatTile } from "@/components/ui/bento";
import { Button } from "@/components/ui/button";
import { LabeledInput, LabeledSelect } from "@/components/ui/fields";
import { Sheet } from "@/components/ui/sheet";
import { RecipeImage } from "@/components/recipes/recipe-photo";
import { SLOT_LABELS, mealBadgeClasses } from "@/components/recipes/recipe-visual";
import { useActiveShoppingList } from "@/components/shopping/active-list-provider";
import { projectTransactions } from "@/components/budget/transactions";
import { listItems, owned, priceIndex, householdSpendRecords, visible } from "@/lib/services/queries";
import { addItem, createList } from "@/lib/services/shopping";
import { addMeal, cookRecipe } from "@/lib/services/kitchen";
import { budgetStatus } from "@/lib/domain/budget";
import { listTotals } from "@/lib/domain/shopping";
import { cookingPriorities, expiringSoon, expiryState, pantryStock } from "@/lib/domain/pantry";
import { readyToCook, recipesUsingProducts, totalMinutes } from "@/lib/domain/recipes";
import { productUnitsOf } from "@/lib/domain/quantities";
import { daysBetween } from "@/lib/domain/dates";
import { formatRon } from "@/lib/domain/money";
import { formatQuantity } from "@/lib/domain/units";
import { now } from "@/lib/clock";
import type { MealSlot, Recipe, UnitCode } from "@/lib/domain/types";
import { quickMealSuggestions, selectHomeMeal, SLOT_ORDER } from "./home-model";
import { useMealTime } from "./use-meal-time";
import { COOKING_STORAGE_PREFIX, cookingProgressKey, listCookingProgress, writeCookingProgress } from "@/lib/cooking-progress";
import { isAvailableRecipe } from "@/data/recipes/visibility";
export function HomeScreen({ captureRef }: { captureRef?: Ref<HTMLDivElement> } = {}) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const slotLabel = (s: MealSlot) => locale === "en" ? ({ mic_dejun: "Breakfast", pranz: "Lunch", cina: "Dinner", gustare: "Snack" } as const)[s] : SLOT_LABELS[s];
  const { run, busy } = useAction();
  const { ctx, displayName } = useApp();
  const { activeListId, selectList, ready } = useActiveShoppingList();
  const { today, meal: currentMeal } = useMealTime();
  const [mealAction, setMealAction] = useState<{ kind: "plan" | "cook"; recipe: Recipe } | null>(null);
  const [cookingRevision, setCookingRevision] = useState(0);
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key.startsWith(COOKING_STORAGE_PREFIX)) setCookingRevision(revision => revision + 1);
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const [slot, setSlot] = useState<MealSlot>("pranz");
  const [servings, setServings] = useState(2);
  const submitting = useRef(false);
  const focusListAfterAdd = useRef(false);
  const focusList = useCallback((link: HTMLAnchorElement | null) => {
    if (link && focusListAfterAdd.current) {
      focusListAfterAdd.current = false;
      link.focus();
    }
  }, []);

  const data = useData(async (ctx) => {
    const [lists, prices, budgets, spend, categories, meals, recipes, pantry, txs, retailers] = await Promise.all([
      owned(ctx.db, "shopping_lists", ctx.householdId),
      priceIndex(ctx.db, ctx.householdId),
      owned(ctx.db, "budgets", ctx.householdId),
      householdSpendRecords(ctx.db, ctx.householdId),
      visible(ctx.db, "product_categories", ctx.householdId),
      owned(ctx.db, "meal_plan_items", ctx.householdId),
      visible(ctx.db, "recipes", ctx.householdId),
      owned(ctx.db, "pantry_items", ctx.householdId),
      owned(ctx.db, "shopping_transactions", ctx.householdId),
      visible(ctx.db, "retailers", ctx.householdId),
    ]);
    const active = await Promise.all(
      lists.filter((l) => !l.archived_at).map(async (list) => {
        const items = await listItems(ctx.db, list.id);
        const totals = listTotals(items, prices);
        const unchecked = items.filter((item) => !item.checked);
        return {
          list,
          remaining: totals.item_count - totals.checked_count,
          itemCount: totals.item_count,
          checkedCount: totals.checked_count,
          preview: unchecked.slice(0, 3).map((item) => ({
            id: item.id,
            name: item.name,
            qty: item.quantity != null && item.unit ? formatQuantity(item.quantity, item.unit) : null,
          })),
        };
      })
    );
    const preferred = active.find((entry) => entry.list.id === activeListId);
    const [first] = active.sort((a, b) => b.remaining - a.remaining || b.list.updated_at.localeCompare(a.list.updated_at));
    const next = preferred?.remaining ? preferred : first?.remaining ? first : preferred ?? first;
    const main =
      budgets.find((b) => b.active && b.period === "lunar" && b.scope.kind === "familie") ??
      budgets.find((b) => b.active && b.period === "lunar" && (b.scope.kind === "total" || b.scope.kind === "alimente"));
    const availableRecipes = recipes.filter((recipe) => isAvailableRecipe(recipe, !ctx.sync));
    const recipesById = new Map(availableRecipes.map((r) => [r.id, r]));
    let cooking = null;
    for (const { recipeId, progress } of listCookingProgress(ctx.householdId, ctx.userId)) {
      const recipe = recipesById.get(recipeId);
      if (!recipe) continue;
      const steps = (await ctx.db.recipe_steps.where("recipe_id").equals(recipeId).toArray())
        .filter(step => !step.deleted_at).sort((a, b) => a.position - b.position);
      if (!steps.length) continue;
      cooking = { recipe, step: steps.findIndex(step => step.id === progress.stepId) + 1, total: steps.length };
      break;
    }
    const stock = pantryStock(pantry.filter(item => expiryState(item, today) !== "expirat"));
    const urgentAll = expiringSoon(pantry.filter((p) => p.quantity > 0), today, 3);
    let urgentRecipes: { id: string; name: string; count: number }[] = [];
    let readyRecipe: Recipe | undefined;
    let readyReason: string | undefined;
    if ((!cooking && stock.length > 0) || urgentAll.length > 0) {
      const [ingredients, products] = await Promise.all([
        visible(ctx.db, "recipe_ingredients", ctx.householdId),
        visible(ctx.db, "products", ctx.householdId),
      ]);
      if (urgentAll.length > 0) {
        const urgentProductIds = new Set(urgentAll.map((item) => item.product_id).filter((pid): pid is string => Boolean(pid)));
        urgentRecipes = recipesUsingProducts(availableRecipes, ingredients, urgentProductIds)
          .slice(0, 2)
          .map(({ recipe, uses }) => ({ id: recipe.id, name: recipe.name, count: uses.length }));
      }
      if (!cooking && stock.length > 0) {
        const readyIds = readyToCook(availableRecipes, ingredients, stock, productUnitsOf(products));
        if (readyIds.size > 0) {
          const steps = await ctx.db.recipe_steps.where("recipe_id").anyOf([...readyIds]).toArray();
          const guidedIds = new Set(steps.filter(step => !step.deleted_at).map(step => step.recipe_id));
          const priorities = cookingPriorities(pantry, today);
          const byRecipe = new Map<string, { rank: number; label: string }>();
          for (const ingredient of ingredients) {
            if (!guidedIds.has(ingredient.recipe_id) || ingredient.optional || !(ingredient.quantity && ingredient.unit)) continue;
            const priority = priorities.get(ingredient.product_id);
            if (priority && priority.rank < (byRecipe.get(ingredient.recipe_id)?.rank ?? Infinity)) {
              byRecipe.set(ingredient.recipe_id, priority);
            }
          }
          [readyRecipe] = availableRecipes.filter(recipe => guidedIds.has(recipe.id)).sort((a, b) => {
            const rankA = byRecipe.get(a.id)?.rank ?? priorities.size;
            const rankB = byRecipe.get(b.id)?.rank ?? priorities.size;
            return rankA - rankB || totalMinutes(a) - totalMinutes(b) || a.name.localeCompare(b.name, "ro") || a.id.localeCompare(b.id);
          });
          readyReason = readyRecipe && byRecipe.get(readyRecipe.id)?.label;
        }
      }
    }
    const recent = projectTransactions(spend, txs).filter((t) => !t.pending)[0];

    return {
      householdId: ctx.householdId,
      next,
      cooking,
      readyRecipe,
      readyReason,
      budget: main ? budgetStatus(main, spend, new Map(categories.map((c) => [c.id, c])), today) : null,
      meals: meals
        .filter((m) => m.date === today && recipesById.has(m.recipe_id))
        .map((meal) => ({ meal, recipe: recipesById.get(meal.recipe_id)! })),
      suggestions: quickMealSuggestions(availableRecipes, today, currentMeal),
      stockCount: pantry.filter((p) => p.quantity > 0).length,
      expiringCount: urgentAll.length,
      urgentPreview: urgentAll.slice(0, 2).map((item) => ({
        id: item.id,
        name: item.name,
        days: item.expires_on ? daysBetween(today, item.expires_on) : 0,
      })),
      urgentRecipes,
      recent: recent
        ? { ...recent, title: recent.retailerId ? retailers.find((r) => r.id === recent.retailerId)?.name ?? recent.title : recent.title }
        : null,
    };
  }, [today, currentMeal, activeListId, cookingRevision]);

  if (!data || !ready || data.householdId !== ctx?.householdId) return <Spinner />;
  const selectedMeal = selectHomeMeal(data.meals, data.suggestions, currentMeal);

  async function quickAdd(productId: string | null, text: string, quantity: number | null, unit: string | null) {
    if (submitting.current) return;
    submitting.current = true;
    focusListAfterAdd.current = true;
    try {
      const id = await run(async (ctx) => {
        const id = data!.next?.list.id ?? (await createList(ctx, { name: tr("Cumpărături", "Shopping") }));
        await addItem(ctx, id, { product_id: productId, name: productId ? undefined : text, quantity, unit: unit as UnitCode | null });
        return id;
      }, tr("Am adăugat produsul pe listă.", "Added item to list."));
      if (id) selectList(id);
      else focusListAfterAdd.current = false;
    } finally {
      submitting.current = false;
    }
  }

  function openMeal(kind: "plan" | "cook", recipe: Recipe, plannedServings?: number) {
    setMealAction({ kind, recipe });
    setServings(plannedServings ?? recipe.servings);
    setSlot(currentMeal);
  }

  async function confirmMeal() {
    if (!mealAction || submitting.current || !Number.isInteger(servings) || servings < 1 || servings > 50) return;
    submitting.current = true;
    try {
      const action = mealAction;
      const ok = await run(
        async (ctx) => {
          if (action.kind === "cook") return cookRecipe(ctx, action.recipe.id, servings);
          await ctx.db.transaction("rw", [ctx.db.meal_plan_items, ctx.db.outbox], async () => {
            const existing = await owned(ctx.db, "meal_plan_items", ctx.householdId);
            if (!existing.some((m) => m.date === today && m.slot === slot && m.recipe_id === action.recipe.id)) {
              await addMeal(ctx, { date: today, slot, recipe_id: action.recipe.id, servings });
            }
          });
          return { updated: 0, shortfall: [] };
        },
        (res) =>
          action.kind === "plan"
            ? tr("Am planificat masa pentru azi.", "Planned meal for today.")
            : res.shortfall.length
              ? tr("Am actualizat cămara. Unele ingrediente nu aveau stoc suficient sau cantități compatibile.", "Pantry updated. Some ingredients didn't have enough stock or compatible units.")
              : tr("Am scăzut ingredientele din cămară.", "Deducted ingredients from pantry.")
      );
      if (ok) {
        if (action.kind === "cook" && ctx) {
          writeCookingProgress(cookingProgressKey(ctx.householdId, ctx.userId, action.recipe.id), null);
          setCookingRevision(revision => revision + 1);
        }
        setMealAction(null);
      }
    } finally {
      submitting.current = false;
    }
  }

  const currentDate = now();
  const hour = currentDate.getHours();
  const greeting = hour >= 5 && hour < 12 ? tr("Bună dimineața", "Good morning") : hour >= 12 && hour < 18 ? tr("Bună ziua", "Good afternoon") : tr("Bună seara", "Good evening");
  const firstName = displayName?.trim().split(/\s+/)[0] || null;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="kitchen-display min-w-0 flex-1 break-words text-on-surface">
          {greeting}
          {firstName && <>, {firstName}</>}
        </h1>
        <div ref={captureRef} className="shrink-0" />
      </header>

      {data.cooking ? (
        <Link
          href={"/retete/reteta/?id=" + encodeURIComponent(data.cooking.recipe.id) + "&gatit=reia"}
          className="flex min-h-16 items-center gap-3 rounded-[20px] bg-primary px-5 py-3.5 text-on-primary transition-colors hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <ChefHat size={22} className="shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold">{tr("Reia gătitul", "Resume cooking")} · {data.cooking.recipe.name}</span>
            <span className="block text-sm opacity-90">{data.cooking.step ? tr(`Pasul ${data.cooking.step} din ${data.cooking.total}`, `Step ${data.cooking.step} of ${data.cooking.total}`) : tr("Ingrediente", "Ingredients")}</span>
          </span>
          <ArrowRight size={18} className="shrink-0" aria-hidden />
        </Link>
      ) : data.urgentPreview.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] bg-surface-2 px-4 py-3 text-sm text-ink-2">
          <Link href="/camara/" className="flex min-w-0 flex-1 items-center gap-2.5 font-medium hover:underline focus-visible:outline-2 focus-visible:outline-brand">
            <Clock size={17} className="shrink-0" aria-hidden />
            <span className="min-w-0 truncate">
              {tr("Expiră curând:", "Expiring soon:")} {data.urgentPreview.map((item) => item.name).join(", ")}
            </span>
          </Link>
          {data.urgentRecipes[0] && (
            <Link
              href={"/retete/reteta/?id=" + encodeURIComponent(data.urgentRecipes[0].id)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-brand-soft px-3 text-xs font-semibold text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand"
            >
              <ChefHat size={13} aria-hidden />
              {tr("Gătește cu ele", "Cook with them")}
            </Link>
          )}
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-5 min-[900px]:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0 space-y-3">
          <section aria-labelledby="today-meal-title">
            <div className={`group/meal overflow-hidden text-ink ${data.cooking ? "bento-card" : "bento-card-hero"}`} data-testid="home-meal">
              <div className="flex items-center justify-between gap-2 px-5 pt-4 sm:px-6 sm:pt-5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-2">
                  <span className="size-1.5 rounded-full bg-brand" aria-hidden />
                  {tr("Planul de azi", "Today's plan")}
                </span>
                <Link href="/plan/" className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-xs font-semibold text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand">
                  {tr("Planul săptămânii", "Weekly plan")} <ArrowRight size={14} aria-hidden />
                </Link>
              </div>
              {selectedMeal ? (
                <>
                  <div className={`kitchen-meal-photo mt-3 w-full empty:hidden ${data.cooking ? "kitchen-meal-photo-compact" : ""}`}>
                    <RecipeImage recipe={selectedMeal.recipe} size="lg" priority />
                  </div>
                  <div className="flex items-center justify-between gap-4 px-5 pb-5 pt-2 sm:px-6 sm:pb-6">
                    <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
                      <h2 id="today-meal-title" className="text-section-title font-bold text-ink">{tr("Azi la masă", "Today's meal")}</h2>
                      <Link href={"/retete/reteta/?id=" + selectedMeal.recipe.id} className="w-full rounded-md focus-visible:outline-2 focus-visible:outline-brand hover:text-brand">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${mealBadgeClasses(selectedMeal.slot)}`}>
                          {slotLabel(selectedMeal.slot)} · {selectedMeal.servings} {selectedMeal.servings === 1 ? tr("porție", "serving") : tr("porții", "servings")}
                        </span>
                        <span className="kitchen-meal-title mt-2 block break-words">{selectedMeal.recipe.name}</span>
                        <span className="mt-2 flex items-center gap-1.5 text-sm text-ink-2">
                          <Clock size={14} aria-hidden /> {totalMinutes(selectedMeal.recipe)} min
                        </span>
                      </Link>
                      <Button
                        size="sm"
                        variant={data.cooking ? "secondary" : "primary"}
                        onClick={() => openMeal(selectedMeal.planned ? "cook" : "plan", selectedMeal.recipe, selectedMeal.servings)}
                      >
                        {selectedMeal.planned ? tr("Am gătit", "Cooked") : tr("Adaugă în plan", "Add to plan")}
                      </Button>
                    </div>
                    <span aria-hidden="true" className="hidden size-20 shrink-0 items-center justify-center rounded-full bg-surface text-brand shadow-card min-[400px]:flex group-has-[.kitchen-meal-photo_img]/meal:hidden">
                      <WarmBowlIcon size={34} />
                    </span>
                  </div>
                  {(() => {
                    const others = data.meals.filter((m) => m.recipe && m.meal.slot !== selectedMeal.slot).slice(0, 2);
                    if (!others.length) return null;
                    return (
                      <ul className="space-y-1.5 border-t border-meal-hero-border px-5 py-3 sm:px-6">
                        {others.map(({ meal, recipe }) => (
                          <li key={meal.id}>
                            <Link href={"/retete/reteta/?id=" + recipe!.id} className="flex items-baseline gap-2.5 text-sm hover:text-brand focus-visible:outline-2 focus-visible:outline-brand">
                              <span className="shrink-0 text-xs font-semibold text-ink-2">{slotLabel(meal.slot)}</span>
                              <span className="min-w-0 truncate font-medium text-ink">{recipe!.name}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    );
                  })()}
                </>
              ) : (
                <div className="px-5 pb-5 pt-2 sm:px-6 sm:pb-6">
                  <h2 id="today-meal-title" className="text-section-title font-bold text-ink">{tr("Azi la masă", "Today's meal")}</h2>
                  <p className="mt-2 text-base text-ink-2">{tr("Nu ai nicio masă planificată pentru restul zilei.", "No meals planned for the rest of the day.")}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link href="/plan/" className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-on-primary transition-colors hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                      {tr("Planifică o masă", "Plan a meal")}
                    </Link>
                    <Link href="/retete/" className="inline-flex min-h-11 items-center rounded-full bg-surface px-4 text-sm font-medium text-ink shadow-card hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                      {tr("Vezi rețetele", "Browse recipes")}
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </section>

          {data.readyRecipe && (
            <Link
              href={"/retete/reteta/?id=" + encodeURIComponent(data.readyRecipe.id) + "&gatit=incepe"}
              className="flex min-h-12 items-center gap-3 rounded-2xl border border-line/80 bg-info-soft px-4 py-2.5 text-on-surface transition-colors hover:brightness-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              aria-label={tr(`Gata de gătit. Începe să gătești ${data.readyRecipe.name}, ${totalMinutes(data.readyRecipe)} minute`, `Ready to cook. Start cooking ${data.readyRecipe.name}, ${totalMinutes(data.readyRecipe)} minutes`) + (data.readyReason ? ". " + data.readyReason : "")}
            >
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-info shadow-card" aria-hidden>
                <ChefHat size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-ink-2">{tr("Gata de gătit", "Ready to cook")} · {totalMinutes(data.readyRecipe)} min</span>
                <span className="block break-words text-sm font-semibold">{data.readyRecipe.name}</span>
                {data.readyReason && <span className="block break-words text-sm text-ink-2">{data.readyReason}</span>}
              </span>
              <ArrowRight size={16} className="shrink-0 text-ink-2" aria-hidden />
            </Link>
          )}
        </div>

        <section aria-labelledby="active-list-title" data-testid="home-shopping-pantry">
          <div className="mb-2 flex min-h-10 flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 id="active-list-title" className="text-section-title font-semibold text-ink">{tr("Lista ta activă", "Your active list")}</h2>
            {data.next && data.next.remaining > 0 ? (
              <Link
                ref={focusList}
                href={"/cumparaturi/lista/?id=" + data.next.list.id}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-1 text-sm font-semibold text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand"
              >
                <span>{tr("Deschide lista", "Open list")}</span>
                <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs tabular-nums text-brand">{data.next.remaining} {tr("de luat", "to buy")}</span>
                <ArrowRight size={15} aria-hidden />
              </Link>
            ) : data.next ? (
              <Link href={"/cumparaturi/lista/?id=" + data.next.list.id} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand">
                {tr("Vezi lista", "View list")} <ArrowRight size={15} aria-hidden />
              </Link>
            ) : null}
          </div>
          <div className="app-card overflow-hidden">
            {data.next && data.next.remaining > 0 ? (
              <>
                <Link
                  href={"/cumparaturi/lista/?id=" + data.next.list.id}
                  className="flex items-center gap-3 bg-meal-evening px-4 py-3 text-meal-evening-ink hover:brightness-[0.98] focus-visible:outline-2 focus-visible:outline-brand"
                >
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-secondary shadow-card" aria-hidden>
                    <BasketIcon size={17} />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{data.next.list.name}</span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums opacity-85">
                    {data.next.checkedCount} {tr("din", "of")} {data.next.itemCount}
                  </span>
                </Link>
                <div className="p-4 pt-3 space-y-2.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                    <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${(data.next.checkedCount / Math.max(1, data.next.itemCount)) * 100}%` }} />
                  </div>
                  {data.next.preview.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5" aria-label={tr("Produse de cumpărat", "Items to buy")}>
                      {data.next.preview.map((item) => (
                        <li key={item.id} className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-xs text-ink">
                          <span className="truncate font-medium">{item.name}</span>
                          {item.qty && <span className="shrink-0 text-ink-2 tabular-nums">· {item.qty}</span>}
                        </li>
                      ))}
                      {data.next.remaining > data.next.preview.length && (
                        <li className="inline-flex items-center rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-2 tabular-nums">
                          +{data.next.remaining - data.next.preview.length}
                        </li>
                      )}
                    </ul>
                  )}
                </div>
                <div className="border-t border-line/70 px-4 pb-4 pt-3">
                  <p className="mb-1.5 text-xs font-medium text-ink-2">{tr("Adaugă rapid pe listă", "Quick add to list")}</p>
                  <ProductSearch
                    placeholder={tr("De ex. 2 kg roșii", "e.g. 2 kg tomatoes")}
                    onPick={({ product, parsed }) => void quickAdd(product?.id ?? null, parsed.text, parsed.quantity, parsed.unit)}
                  />
                </div>
              </>
            ) : (
              <div className="p-4">
                <p className="mb-2 text-sm font-semibold text-ink">{tr("Adaugă pe listă", "Add to list")}</p>
                <ProductSearch
                  placeholder={tr("De ex. 2 kg roșii", "e.g. 2 kg tomatoes")}
                  onPick={({ product, parsed }) => void quickAdd(product?.id ?? null, parsed.text, parsed.quantity, parsed.unit)}
                />
              </div>
            )}
          </div>
        </section>
      </div>

      <BentoGrid cols={2} desktopCols={2}>
        <div data-testid="home-budget">
          <StatTile
            label={data.budget?.over ? tr("Peste buget", "Over budget") : tr("Buget rămas", "Remaining budget")}
            value={data.budget ? formatRon(Math.abs(data.budget.remaining)) : tr("Nesetat", "Not set")}
            hint={data.budget ? `${tr("din", "of")} ${formatRon(data.budget.budget.amount)}` : tr("Setează plafonul", "Set limit")}
            icon={<PurseIcon size={17} />}
            tone={data.budget?.over ? "accent" : "info"}
            href="/buget/"
          />
        </div>
        <StatTile
          label={tr("În cămară", "In pantry")}
          value={`${data.stockCount}`}
          hint={
            data.expiringCount > 0
              ? `${data.expiringCount} ${tr("expiră curând", "expiring soon")}`
              : data.stockCount === 0
                ? tr("Adaugă ce ai acasă", "Add what you have")
                : tr("Stoc actualizat", "Stock up to date")
          }
          icon={<JarIcon size={17} />}
          tone={data.expiringCount > 0 ? "warn" : "neutral"}
          href="/camara/"
        />
      </BentoGrid>

      {/* Sheet acțiune masă */}
      <Sheet
        open={mealAction !== null}
        onClose={() => {
          if (!busy) setMealAction(null);
        }}
        title={mealAction?.kind === "cook" ? tr("Am gătit", "Cooked") : tr("Alege masa de azi", "Choose today's meal")}
        footer={
          <Button
            block
            disabled={busy || !Number.isInteger(servings) || servings < 1 || servings > 50}
            onClick={confirmMeal}
          >
            {mealAction?.kind === "cook" ? tr("Scade ingredientele", "Deduct ingredients") : tr("Programează azi", "Plan today")}
          </Button>
        }
      >
        <p className="mb-4 font-medium">{mealAction?.recipe.name}</p>
        <div className="space-y-4">
          {mealAction?.kind === "plan" && (
            <LabeledSelect label={tr("Masa", "Meal")} value={slot} onChange={(e) => setSlot(e.target.value as MealSlot)}>
              {SLOT_ORDER.map((value) => (
                <option key={value} value={value}>
                  {slotLabel(value)}
                </option>
              ))}
            </LabeledSelect>
          )}
          <LabeledInput
            label={tr("Porții", "Servings")}
            type="number"
            min={1}
            max={50}
            value={Number.isNaN(servings) ? "" : servings}
            onChange={(e) => setServings(e.target.valueAsNumber)}
          />
          {mealAction?.kind === "cook" && (
            <p className="text-sm text-ink-2">
              {tr("Scădem ingredientele disponibile din cămară pentru aceste porții. Confirmă o singură dată pentru fiecare preparare.", "We'll deduct available ingredients from your pantry for these servings. Confirm once per cook.")}
            </p>
          )}
        </div>
      </Sheet>
    </div>
  );
}
