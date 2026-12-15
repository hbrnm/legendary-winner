"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { FmdShoppingSheet } from "@/components/protocol-zero/fmd-sheet";
import { isoWeekKey, protocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import { detectPlantsInNames } from "@/lib/protocol-zero/data";
import { RecipeNavigation } from "@/components/recipes/navigation";
import { useRouter } from "next/navigation";
import { BasketIcon, ChevronLeft, ChevronRight, Copy, Heart, Search, Trash2 } from "@/components/ui/icons";
import { AppShell } from "@/components/app/shell";
import { useApp } from "@/components/app/app-provider";
import { useAction, useData } from "@/components/app/hooks";
import { useLanguage } from "@/components/app/language-provider";
import { AIProposalCard } from "@/components/ui/ai-proposal-card";
import { AddButton, Button, IconButton } from "@/components/ui/button";
import { Card, PageHeader, Spinner } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import { LabeledInput, LabeledSelect, Toggle } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { SLOT_LABELS } from "@/components/recipes/recipe-visual";
import { isAvailableRecipe } from "@/data/recipes/visibility";
import { RecipeImage } from "@/components/recipes/recipe-photo";
import { costAmount, partialCostLabel } from "@/components/recipes/recipe-cost";
import { owned, priceIndex, visible } from "@/lib/services/queries";
import { addMeal, applyGeneratedMenu, copyWeek, duplicateMeal, generateListFromPlan, moveMeal, removeMeal, updateMealServings } from "@/lib/services/kitchen";
import { generateWeeklyMenuProposal, type GeneratedMenuItem } from "@/lib/domain/menu-generator";
import { createAiProposal, type AiProposal } from "@/lib/domain/ai-governance";
import { evaluateRecipeAllergens } from "@/lib/domain/allergens";
import { cookingPriorities, livePantry } from "@/lib/domain/pantry";
import { callGenerateMenu } from "@/lib/supabase/client";
import { createList } from "@/lib/services/shopping";
import { addDays, formatLongDate, formatShortDate, formatWeekdayShort, startOfWeek, toISODate } from "@/lib/domain/dates";
import { recipeCost, recipeNeeds, STAPLE_PRODUCT_IDS, totalMinutes } from "@/lib/domain/recipes";
import { aggregateNeeds, productUnitsOf, subtractStock } from "@/lib/domain/quantities";
import { pantryStock } from "@/lib/domain/pantry";
import { normalize } from "@/lib/domain/search";
import { sumMoney } from "@/lib/domain/money";
import { now } from "@/lib/clock";
import type { MealPlanItem, MealSlot } from "@/lib/domain/types";

const SLOTS: MealSlot[] = ["mic_dejun", "pranz", "cina", "gustare"];

function PlanScreen() {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const slotLabel = (slot: MealSlot) => {
    if (locale !== "en") return SLOT_LABELS[slot];
    switch (slot) {
      case "mic_dejun": return "Breakfast";
      case "pranz": return "Lunch";
      case "cina": return "Dinner";
      case "gustare": return "Snack";
    }
  };
  const { ctx, mode } = useApp();
  const router = useRouter();
  const toast = useToast();
  const { run, busy } = useAction();
  const today = toISODate(now());
  const [week, setWeek] = useState(startOfWeek(today));
  const [picker, setPicker] = useState<{ date: string; slot: MealSlot } | null>(null);
  const [pickQuery, setPickQuery] = useState("");
  const [editing, setEditing] = useState<MealPlanItem | null>(null);
  const [moveDate, setMoveDate] = useState("");
  const [moveSlot, setMoveSlot] = useState<MealSlot>("cina");
  const [generating, setGenerating] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [aiMenu, setAiMenu] = useState<AiProposal<GeneratedMenuItem[]> | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [fmdOpen, setFmdOpen] = useState(false);
  const [genList, setGenList] = useState("");
  const [genPantry, setGenPantry] = useState(true);
  const [genFromToday, setGenFromToday] = useState(true);
  const [activeDay, setActiveDay] = useState<string>(today);

  const days = useMemo(() => Array.from({ length: 7 }, (_, k) => addDays(week, k)), [week]);
  const weekKey = isoWeekKey(week);
  const p0Pref = useLiveQuery(
    () => (ctx ? protocolZeroDatabase().preferences.get(ctx.userId) : undefined),
    [ctx?.userId],
  );
  const p0Plants = useLiveQuery(
    () => (ctx && p0Pref?.enabled ? protocolZeroDatabase().weeklyPlants.get(`${ctx.userId}:${weekKey}`) : undefined),
    [ctx?.userId, p0Pref?.enabled, weekKey],
  );

  const data = useData(
    async (ctx) => {
      const [meals, recipes, ingredients, prices, lists, favorites, pantry, products, familyProfiles] = await Promise.all([
        owned(ctx.db, "meal_plan_items", ctx.householdId),
        visible(ctx.db, "recipes", ctx.householdId),
        visible(ctx.db, "recipe_ingredients", ctx.householdId),
        priceIndex(ctx.db, ctx.householdId),
        owned(ctx.db, "shopping_lists", ctx.householdId),
        owned(ctx.db, "favorite_recipes", ctx.householdId),
        owned(ctx.db, "pantry_items", ctx.householdId),
        visible(ctx.db, "products", ctx.householdId),
        owned(ctx.db, "family_profiles", ctx.householdId),
      ]);
      const availableRecipes = recipes.filter((recipe) => isAvailableRecipe(recipe, !ctx.sync));
      const recipeMap = new Map(availableRecipes.map((r) => [r.id, r]));
      // În Local, mesele vechi care indică rețete din catalogul online rămân în DB,
      // dar nu sunt afișate și nu intră în calculele planului.
      const weekMeals = meals.filter((m) => m.date >= week && m.date <= addDays(week, 6) && recipeMap.has(m.recipe_id));
      const stock = pantryStock(pantry);
      const unitsMap = productUnitsOf(products);
      const ingByRecipe = new Map<string, typeof ingredients>();
      for (const ing of ingredients) {
        if (ing.deleted_at) continue;
        let list = ingByRecipe.get(ing.recipe_id);
        if (!list) { list = []; ingByRecipe.set(ing.recipe_id, list); }
        list.push(ing);
      }
      const mealPantry = new Map<string, { have: number; total: number }>();
      for (const m of weekMeals) {
        const r = recipeMap.get(m.recipe_id);
        if (!r) continue;
        const needs = aggregateNeeds(recipeNeeds(r, ingByRecipe.get(r.id) ?? [], m.servings)).filter((n) => !STAPLE_PRODUCT_IDS.has(n.product_id));
        if (needs.length === 0) continue;
        const { remaining } = subtractStock(needs, stock, unitsMap);
        mealPantry.set(m.id, { have: needs.length - remaining.length, total: needs.length });
      }
      const costs = weekMeals.map((m) => {
        const r = recipeMap.get(m.recipe_id);
        return r ? recipeCost(r, ingByRecipe.get(r.id) ?? [], m.servings, prices) : null;
      });
      const favs = new Set(favorites.map((f) => f.recipe_id));
      return {
        meals: weekMeals,
        recipeMap,
        mealPantry,
        recipes: availableRecipes.sort((a, b) => Number(favs.has(b.id)) - Number(favs.has(a.id)) || a.name.localeCompare(b.name, "ro")),
        favs,
        weekCost: sumMoney(costs.map((c) => c?.total ?? 0)),
        weekPriced: costs.reduce((n, c) => n + (c?.priced_count ?? 0), 0),
        weekCostable: costs.reduce((n, c) => n + (c?.costable_count ?? 0), 0),
        lists: lists.filter((l) => !l.archived_at),
        ingredients,
        prices,
        pantry,
        productMap: new Map(products.map((p) => [p.id, p])),
        familyProfiles,
      };
    },
    [week],
  );

  const pickResults = useMemo(() => {
    if (!data) return [];
    const words = normalize(pickQuery).split(" ").filter(Boolean);
    return data.recipes.filter((r) => words.every((w) => normalize(r.name).includes(w))).slice(0, 40);
  }, [data, pickQuery]);

  if (!data) return <Spinner />;

  async function generate() {
    const res = await run(async (ctx) => {
      const listId = genList || (await createList(ctx, { name: tr(`Săptămâna ${formatShortDate(week)}`, `Week ${formatShortDate(week)}`) }));
      const r = await generateListFromPlan(ctx, { from: genFromToday && today > week ? today : week, to: addDays(week, 6), listId, subtractPantry: genPantry });
      return { ...r, listId };
    });
    if (res) {
      setGenerating(false);
      toast(
        tr(
          `Lista e gata: ${res.added} produse noi${res.updated ? `, ${res.updated} cantități mărite` : ""}${res.covered ? `, ${res.covered} le ai deja în cămară` : ""}.`,
          `List ready: ${res.added} new items${res.updated ? `, ${res.updated} quantities increased` : ""}${res.covered ? `, ${res.covered} already in pantry` : ""}.`,
        ),
      );
      router.push(`/cumparaturi/lista/?id=${res.listId}`);
    }
  }

  return (
    <>
      <PageHeader
        title={tr("Planul meselor", "Meal plan")}
        subtitle={
          <span>
            {tr("Săptămâna", "Week")} <span className="text-sm">{formatShortDate(week)} – {formatShortDate(addDays(week, 6))}</span>
            {/* Aceeași regulă ca la rețete: suma doar peste 80% din ingrediente cu preț (decizia proprietarului, 18 oct. 2026). */}
            {data.weekPriced > 0 &&
              (costAmount(data.weekCost, data.weekPriced, data.weekCostable) ? (
                <>
                  {" "}
                  · {tr("cost estimat", "est. cost")} <span className="text-sm">{costAmount(data.weekCost, data.weekPriced, data.weekCostable)}</span>
                </>
              ) : (
                ` · ${partialCostLabel(data.weekPriced, data.weekCostable, locale)}`
              ))}
          </span>
        }
      />
      <RecipeNavigation active="plan" />

      <div className="mb-4 flex items-center gap-2">
        <IconButton label={tr("Săptămâna trecută", "Previous week")} onClick={() => setWeek(addDays(week, -7))} className="border border-outline-variant bg-surface-container-low shadow-card transition-transform hover:bg-surface-container active:scale-[0.94]">
          <ChevronLeft size={20} />
        </IconButton>
        <Button variant="secondary" size="sm" onClick={() => setWeek(startOfWeek(today))} disabled={week === startOfWeek(today)} className="transition-transform active:scale-[0.98]">
          {tr("Săptămâna asta", "This week")}
        </Button>
        <IconButton label={tr("Săptămâna viitoare", "Next week")} onClick={() => setWeek(addDays(week, 7))} className="border border-outline-variant bg-surface-container-low shadow-card transition-transform hover:bg-surface-container active:scale-[0.94]">
          <ChevronRight size={20} />
        </IconButton>
        <div className="flex-1" />
        <IconButton
          label={tr("Copiază mesele în săptămâna următoare", "Copy meals to next week")}
          disabled={data.meals.length === 0}
          onClick={async () => {
            const n = await run((ctx) => copyWeek(ctx, week));
            if (n) {
              toast(tr(`Am copiat ${n} mese în săptămâna următoare.`, `Copied ${n} meals to next week.`));
              setWeek(addDays(week, 7));
            }
          }}
          className="border border-outline-variant bg-surface-container-low shadow-card transition-transform hover:bg-surface-container active:scale-[0.94]"
        >
          <Copy size={18} />
        </IconButton>
      </div>

      <div className="app-card mb-4 grid grid-cols-7 gap-1 p-1.5" role="group" aria-label={tr("Zilele săptămânii", "Days of the week")}>
        {days.map((d) => {
          const hasMeals = data.meals.some((m) => m.date === d);
          const selected = activeDay === d || (activeDay < week || activeDay > addDays(week, 6)) && d === week;
          return (
            <button
              key={d}
              type="button"
              onClick={() => {
                setActiveDay(d);
                document.getElementById(`plan-day-${d}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
              }}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-brand ${selected ? "bg-primary text-on-primary" : "text-ink hover:bg-surface-2"}`}
            >
              <span className="text-xs font-medium capitalize opacity-80">{formatWeekdayShort(d).replace(".", "")}</span>
              <span className="text-sm font-bold tabular-nums">{Number(d.slice(8, 10))}</span>
              <span className={`size-1.5 rounded-full ${hasMeals ? (selected ? "bg-on-primary" : "bg-brand") : "bg-transparent"}`} aria-hidden />
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Button block size="md" icon={<BasketIcon size={18} />} disabled={data.meals.length === 0} onClick={() => setGenerating(true)} className="px-5 transition-transform active:scale-[0.99] sm:px-8">
          {tr("Generează lista de cumpărături", "Generate shopping list")}
        </Button>
        <Button block size="md" variant="secondary" onClick={() => setMenuOpen(true)} className="transition-transform active:scale-[0.99]">
          {tr("Propune meniu 7 zile", "Suggest 7-day menu")}
        </Button>
      </div>

      {p0Pref?.enabled && (() => {
        const mealNames = data.meals.map((m) => data.recipeMap.get(m.recipe_id)?.name ?? "");
        const ingNames = data.meals.flatMap((m) =>
          data.ingredients
            .filter((i) => !i.deleted_at && i.recipe_id === m.recipe_id)
            .map((i) => data.productMap.get(i.product_id)?.name ?? ""),
        );
        const plantTotal = new Set([...(p0Plants?.plant_ids ?? []), ...detectPlantsInNames([...mealNames, ...ingNames])]).size;
        return (
          <Card className="mt-3 flex flex-wrap items-center justify-between gap-2 bg-info-soft! p-3.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Protocol 0 · {plantTotal}/30 {tr("plante săptămâna asta", "plants this week")}</p>
              <Link href="/sanatate/" className="text-xs font-medium text-brand hover:underline">
                {tr("Deschide 30 plante & rutină →", "Open 30 plants & routine →")}
              </Link>
            </div>
            <Button size="sm" variant="outlined" onClick={() => setFmdOpen(true)}>
              {tr("Listă FMD", "FMD list")}
            </Button>
          </Card>
        );
      })()}

      <div className="mt-6 grid gap-4 min-[900px]:grid-cols-2">
        {days.map((d) => (
          <Card id={`plan-day-${d}`} key={d} as="section" aria-label={formatLongDate(d)} className={`p-4 sm:p-5 scroll-mt-20 ${d === today ? "ring-2 ring-brand ring-offset-2 ring-offset-bg" : d === activeDay ? "ring-2 ring-secondary/45" : ""}`}>
            <h2 className="mb-2.5 flex items-baseline gap-2 px-1">
              <span className="text-section-title font-semibold capitalize text-on-surface">{formatWeekdayShort(d)}</span>
              <span className="text-xs text-ink-2 tabular">{formatShortDate(d)}</span>
              {d === today && <span className="text-xs font-semibold uppercase tracking-wider text-brand">{tr("azi", "today")}</span>}
            </h2>
            <div className="grid grid-cols-1 gap-2 min-[520px]:grid-cols-2">
              {SLOTS.map((slot) => {
                const meals = data.meals.filter((m) => m.date === d && m.slot === slot);
                return (
                  <div key={slot} className="flex min-h-16 flex-col gap-1.5 rounded-2xl bg-surface-container/70 p-2.5 sm:p-3">
                    <div className="flex items-center justify-between pl-1">
                      <span className="text-xs font-medium text-ink-2">{slotLabel(slot)}</span>
                      <AddButton
                        aria-label={tr(`Adaugă la ${slotLabel(slot)}, ${formatShortDate(d)}`, `Add to ${slotLabel(slot)}, ${formatShortDate(d)}`)}
                        onClick={() => {
                          setPicker({ date: d, slot });
                          setPickQuery("");
                        }}
                        className="-mr-1 -my-1"
                      />
                    </div>
                    {meals.map((m) => {
                      const r = data.recipeMap.get(m.recipe_id);
                      const coverage = data.mealPantry.get(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setEditing(m);
                            setMoveDate(m.date);
                            setMoveSlot(m.slot);
                          }}
                          className="flex min-h-12 flex-col items-stretch gap-1.5 rounded-xl bg-surface-container-low px-3 py-2 text-left text-sm leading-tight shadow-card transition-all duration-150 ease-out hover:bg-surface-2/50 active:scale-[0.98]"
                        >
                          <span className="flex items-start gap-1.5">
                            <span className="min-w-0 flex-1 font-sans text-sm font-semibold text-ink">{r?.name ?? tr("Rețetă ștearsă", "Deleted recipe")}</span>
                            <span className="shrink-0 text-xs text-ink-2 tabular">{m.servings} {tr("p.", "s.")}</span>
                          </span>
                          {(r || coverage) && (
                            <span className="flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
                              {r && <span className="tabular-nums">{totalMinutes(r)} min</span>}
                              {coverage && (
                                <span className={`rounded-full px-2 py-0.5 font-medium tabular-nums ${coverage.have === coverage.total ? "bg-info-soft text-info" : "bg-surface-2 text-ink-2"}`}>
                                  {coverage.have}/{coverage.total} {tr("în cămară", "in pantry")}
                                </span>
                              )}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </Card>
        ))}
      </div>

      <Sheet open={Boolean(picker)} onClose={() => setPicker(null)} title={picker ? `${slotLabel(picker.slot)}, ${formatShortDate(picker.date)}` : ""}>
        <div className="mb-3 flex items-center gap-2 rounded-full border border-transparent bg-surface-container-high px-4 transition-colors duration-150 ease-out focus-within:border-brand focus-within:bg-surface focus-within:ring-2 focus-within:ring-brand/25">
          <Search size={16} className="text-ink-3" aria-hidden="true" />
          <input value={pickQuery} onChange={(e) => setPickQuery(e.target.value)} placeholder={tr("Caută rețeta", "Search recipe")} aria-label={tr("Caută rețeta", "Search recipe")} className="h-12 min-w-0 flex-1 bg-transparent focus:outline-none" autoFocus />
        </div>
        <ul className="flex flex-col">
          {pickResults.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={async () => {
                  const p = picker!;
                  setPicker(null);
                  await run((ctx) => addMeal(ctx, { date: p.date, slot: p.slot, recipe_id: r.id, servings: r.servings }));
                }}
                className="flex min-h-14 w-full items-center gap-3 rounded-md px-2 text-left transition-colors duration-150 ease-out hover:bg-surface-2 active:bg-surface-2"
              >
                <RecipeImage recipe={r} size="sm" avatar />
                <span className="flex-1 text-base font-medium leading-snug">
                  {r.name}
                  {data.favs.has(r.id) && <Heart size={14} className="ml-1.5 inline fill-accent text-accent align-middle" aria-label={tr("Favorită", "Favorite")} />}
                </span>
                <span className="shrink-0 text-xs text-ink-2">
                  <span>{r.servings}</span> {r.servings === 1 ? tr("porție", "serving") : tr("porții", "servings")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      <Sheet open={Boolean(editing)} onClose={() => setEditing(null)} title={editing ? (data.recipeMap.get(editing.recipe_id)?.name ?? tr("Masă", "Meal")) : ""}>
        {editing && (
          <div className="flex flex-col gap-4">
            <LabeledInput
              label={tr("Porții", "Servings")}
              type="number"
              min={1}
              max={50}
              defaultValue={editing.servings}
              onBlur={(e) => {
                const v = Number(e.target.value);
                if (v >= 1 && v !== editing.servings) void run((ctx) => updateMealServings(ctx, editing.id, v));
              }}
            />
            <div className="grid grid-cols-2 gap-3">
              <LabeledInput label={tr("Ziua", "Day")} type="date" value={moveDate} onChange={(e) => setMoveDate(e.target.value)} />
              <LabeledSelect label={tr("Masa", "Meal")} value={moveSlot} onChange={(e) => setMoveSlot(e.target.value as MealSlot)}>
                {SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {slotLabel(s)}
                  </option>
                ))}
              </LabeledSelect>
            </div>
            <div className="grid grid-cols-1 gap-2 min-[520px]:grid-cols-2">
              <Button
                variant="secondary"
                onClick={async () => {
                  const ok = await run((ctx) => moveMeal(ctx, editing.id, moveDate, moveSlot), tr("Am mutat masa.", "Meal moved."));
                  if (!ok) return;
                  setEditing(null);
                  if (/^\d{4}-\d{2}-\d{2}$/.test(moveDate) && (moveDate < week || moveDate > addDays(week, 6))) {
                    setWeek(startOfWeek(moveDate));
                  }
                }}
              >
                {tr("Mută aici", "Move here")}
              </Button>
              <Button
                variant="secondary"
                onClick={async () => {
                  const ok = await run((ctx) => duplicateMeal(ctx, editing.id, moveDate, moveSlot), tr("Am copiat masa.", "Meal copied."));
                  if (ok) setEditing(null);
                }}
              >
                {tr("Copiază aici", "Copy here")}
              </Button>
            </div>
            <div className="flex gap-2">
              <Link href={`/retete/reteta/?id=${editing.recipe_id}`} className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-secondary-container font-medium text-on-secondary-container transition duration-150 ease-out hover:brightness-95">
                {tr("Vezi rețeta", "View recipe")}
              </Link>
              <Button
                variant="danger"
                icon={<Trash2 size={18} />}
                onClick={async () => {
                  const ok = await run((ctx) => removeMeal(ctx, editing.id));
                  if (ok) setEditing(null);
                }}
              >
                {tr("Scoate din plan", "Remove from plan")}
              </Button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={generating} onClose={() => setGenerating(false)} title={tr("Lista pentru săptămână", "Weekly shopping list")} footer={<Button block onClick={generate} disabled={busy}>{tr("Generează lista", "Generate list")}</Button>}>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink-2">{tr("Adunăm ingredientele tuturor meselor (cele comune se adună: 500 g + 300 g = 800 g) și le punem în listă fără dubluri.", "We combine ingredients from all meals (shared ones add up: 500 g + 300 g = 800 g) and add them without duplicates.")}</p>
          <LabeledSelect label={tr("În lista", "Into list")} value={genList} onChange={(e) => setGenList(e.target.value)}>
            <option value="">{tr("O listă nouă pentru săptămâna aceasta", "A new list for this week")}</option>
            {data.lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </LabeledSelect>
          <Toggle checked={genPantry} onChange={setGenPantry} label={tr("Scade ce am în cămară", "Subtract what I have in pantry")} description={tr("Nu cumperi ce ai deja acasă.", "Don't buy what you already have at home.")} />
          {today > week && today <= addDays(week, 6) && <Toggle checked={genFromToday} onChange={setGenFromToday} label={tr("Doar de azi încolo", "From today onward only")} description={tr(`De la ${formatShortDate(today)}, nu și zilele trecute.`, `From ${formatShortDate(today)}, excluding past days.`)} />}
          <p className="text-xs text-ink-2">{tr(`${data.meals.length} mese planificate în această săptămână.`, `${data.meals.length} meals planned this week.`)}</p>
        </div>
      </Sheet>

      <Sheet open={menuOpen} onClose={() => { setMenuOpen(false); setAiMenu(null); setAiError(null); }} title={tr("Propunere meniu 7 zile", "7-day menu proposal")}>
        {menuOpen && (() => {
          const localProposal = generateWeeklyMenuProposal({
            days,
            recipes: data.recipes,
            ingredients: data.ingredients ?? [],
            products: data.productMap ?? new Map(),
            pantry: data.pantry ?? [],
            familyProfiles: data.familyProfiles ?? [],
            prices: data.prices ?? new Map(),
            favorites: data.favs,
            existingMeals: data.meals,
            today,
          });
          const proposal = aiMenu ?? localProposal;

          async function refineWithAi() {
            if (mode !== "cloud" || !data) return;
            setAiBusy(true);
            setAiError(null);
            try {
              const profiles = data.familyProfiles ?? [];
              const products = data.productMap ?? new Map();
              const ingByRecipe = new Map<string, NonNullable<typeof data.ingredients>>();
              for (const ing of data.ingredients ?? []) {
                if (ing.deleted_at) continue;
                ingByRecipe.set(ing.recipe_id, [...(ingByRecipe.get(ing.recipe_id) ?? []), ing]);
              }
              const safeRecipes = data.recipes.filter((r) => {
                const evalRes = evaluateRecipeAllergens(ingByRecipe.get(r.id) ?? [], products, profiles);
                return evalRes.status !== "alergen";
              });
              const priorities = cookingPriorities(data.pantry ?? [], today);
              const servings = Math.max(1, profiles.length || 2);
              const res = await callGenerateMenu({
                days,
                slots: ["mic_dejun", "pranz", "cina"],
                safeRecipes: safeRecipes.map((r) => ({ id: r.id, name: r.name, categories: r.categories })),
                expiringProducts: [...priorities.values()].map((p) => p.label),
                pantryProducts: livePantry(data.pantry ?? []).map((p) => p.name),
                preferences: profiles.flatMap((p) => p.preferences),
                servings,
              });
              if (!res.ok) throw new Error(tr("Serviciul AI nu a putut genera meniul acum.", "The AI service could not generate the menu right now."));
              const raw = (await res.json()) as {
                summary: string;
                confidence: "ridicata" | "medie" | "scazuta";
                items: Array<{ date: string; slot: MealSlot; recipe_id: string; reason: string }>;
              };
              const safeMap = new Map(safeRecipes.map((r) => [r.id, r]));
              const mapped: GeneratedMenuItem[] = (raw.items ?? [])
                .filter((i) => safeMap.has(i.recipe_id))
                .map((i) => ({
                  date: i.date,
                  slot: i.slot,
                  recipe_id: i.recipe_id,
                  recipe_name: safeMap.get(i.recipe_id)!.name,
                  servings,
                  reason: i.reason || tr("Propunere AI", "AI suggestion"),
                  estimated_cost: null,
                  allergen_status: "compatibil",
                }));
              if (mapped.length === 0) throw new Error(tr("AI nu a returnat mese valide; păstrăm propunerea locală.", "AI did not return valid meals; keeping the local proposal."));
              setAiMenu(
                createAiProposal({
                  title: tr("Propunere meniu 7 zile (AI)", "7-day menu proposal (AI)"),
                  summary: raw.summary,
                  sources: [
                    tr(`${safeRecipes.length} rețete verificate fără alergeni ai familiei`, `${safeRecipes.length} recipes checked against family allergens`),
                    tr(`Cămară & expirări (${priorities.size} prioritare)`, `Pantry & expirations (${priorities.size} priority)`),
                  ],
                  confidence: raw.confidence,
                  uncertainty_note: tr("Propunere AI bazată exclusiv pe rețetele sigure; verifică ingredientele înainte de aplicare.", "AI proposal based exclusively on safe recipes; verify ingredients before applying."),
                  possible_errors: [tr("Ordinea meselor și porțiile pot fi ajustate după preferințele zilnice.", "Meal order and servings can be adjusted to daily preferences.")],
                  data: mapped,
                }),
              );
            } catch (e) {
              setAiError(e instanceof Error ? e.message : tr("Nu am putut folosi AI acum; rămâne propunerea locală.", "Could not use AI right now; keeping the local proposal."));
            } finally {
              setAiBusy(false);
            }
          }

          return (
            <div className="space-y-3">
              {mode === "cloud" && (
                <div className="flex items-center justify-between gap-2">
                  <Button variant="secondary" size="sm" disabled={aiBusy || busy} onClick={() => void refineWithAi()}>
                    {aiBusy ? tr("Generez cu AI…", "Generating with AI…") : aiMenu ? tr("Regenerează cu AI", "Regenerate with AI") : tr("Propune cu AI (Gemini)", "Suggest with AI (Gemini)")}
                  </Button>
                  {aiMenu && (
                    <Button variant="ghost" size="sm" onClick={() => setAiMenu(null)}>
                      {tr("Revino la local", "Back to local")}
                    </Button>
                  )}
                </div>
              )}
              {aiError && <p className="text-xs text-warn">{aiError}</p>}
              <AIProposalCard
                proposal={proposal}
                confirmLabel={tr(`Aplică ${proposal.data.length} mese în plan`, `Apply ${proposal.data.length} meals to plan`)}
                busy={busy}
                onCancel={() => { setMenuOpen(false); setAiMenu(null); setAiError(null); }}
                onConfirm={async () => {
                  if (proposal.data.length === 0) {
                    setMenuOpen(false);
                    return;
                  }
                  const added = await run((ctx) => applyGeneratedMenu(ctx, proposal.data));
                  if (added) {
                    setMenuOpen(false);
                    setAiMenu(null);
                    toast(tr(`Am adăugat ${added} mese în planul săptămânii.`, `Added ${added} meals to this week's plan.`));
                  }
                }}
              >
                {proposal.data.length > 0 && (
                  <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-xl bg-surface-2 px-3">
                    {proposal.data.map((m) => (
                      <li key={`${m.date}:${m.slot}`} className="py-2 text-xs">
                        <p className="font-semibold text-ink">
                          {formatWeekdayShort(m.date)} · {slotLabel(m.slot)}: {m.recipe_name}
                        </p>
                        <p className="text-ink-2">{m.reason}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </AIProposalCard>
            </div>
          );
        })()}
      </Sheet>
      <FmdShoppingSheet open={fmdOpen} onClose={() => setFmdOpen(false)} />
    </>
  );
}

export default function Page() {
  return (
    <AppShell>
      <PlanScreen />
    </AppShell>
  );
}
