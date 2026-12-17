"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/components/app/language-provider";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { AppShell } from "@/components/app/shell";
import { useApp } from "@/components/app/app-provider";
import { useData } from "@/components/app/hooks";
import { calorieDatabase } from "@/lib/db/calorie-database";
import { owned, visible } from "@/lib/services/queries";
import { Button } from "@/components/ui/button";
import { Card, Chip, ChipGroup, EmptyState, PageHeader } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { Download, Heart } from "@/components/ui/icons";
import { FmdShoppingSheet } from "@/components/protocol-zero/fmd-sheet";
import { LabsAndSupplementsTab } from "@/components/protocol-zero/labs-supplements-tab";
import { TrainingTab } from "@/components/protocol-zero/training-tab";
import { WalkTimerCard } from "@/components/protocol-zero/walk-timer-card";
import { HomeCalories } from "@/components/calories/journal";
import { isoWeekKey, protocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import {
  FMD_DAYS,
  GLYCEMIC_LEVERS,
  PLANT_CATEGORY_LABELS,
  PLANT_FOODS,
  calculateDailyConsistency,
  detectPlantsInNames,
  generateProtocolIcs,
  type DailyHabitLog,
  type PlantCategory,
} from "@/lib/protocol-zero/data";
import { now } from "@/lib/clock";
import { addDays, startOfWeek, toISODate } from "@/lib/domain/dates";

type Tab = "azi" | "plante" | "fmd" | "antrenament" | "analize";

const HABITS: Array<{ key: keyof Pick<DailyHabitLog, "morningLight" | "screensOff" | "postMealWalk" | "nsdr">; label: string; hint: string }> = [
  { key: "morningLight", label: "Lumină naturală dimineața (10–15 min)", hint: "Afară, nu prin geam, pentru ritmul circadian." },
  { key: "postMealWalk", label: "Mișcare 10 min după masă", hint: "Mers lejer sau genuflexiuni în primele 30 min." },
  { key: "nsdr", label: "NSDR / Respirație lentă 4–6", hint: "10–15 min relaxare profundă pentru tonusul vagal." },
  { key: "screensOff", label: "Fără ecrane cu 2h înainte de somn", hint: "Lumină caldă pentru secreția naturală de melatonină." },
];

const CATEGORIES = Object.keys(PLANT_CATEGORY_LABELS) as PlantCategory[];

export default function SanatatePage() {
  const { ctx, mode } = useApp();
  const router = useRouter();
  useEffect(() => {
    if (mode === "demo") router.replace("/");
  }, [mode, router]);
  const { locale } = useLanguage();
  if (mode === "demo") return <AppShell><div /></AppShell>;
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const toast = useToast();
  const habitCopy: Record<string, { label: string; hint: string }> = {
    morningLight: { label: tr("Lumină naturală dimineața (10–15 min)", "Morning natural light (10–15 min)"), hint: tr("Afară, nu prin geam, pentru ritmul circadian.", "Get outdoors rather than sitting behind a window to support your circadian rhythm.") },
    postMealWalk: { label: tr("Mișcare 10 min după masă", "10-minute post-meal movement"), hint: tr("Mers lejer sau genuflexiuni în primele 30 min.", "Easy walking or gentle squats within the first 30 minutes.") },
    nsdr: { label: tr("NSDR / Respirație lentă 4–6", "NSDR / Slow 4–6 breathing"), hint: tr("10–15 min relaxare profundă pentru tonusul vagal.", "10–15 minutes of deep relaxation to support vagal tone.") },
    screensOff: { label: tr("Fără ecrane cu 2h înainte de somn", "No screens 2 hours before bed"), hint: tr("Lumină caldă pentru secreția naturală de melatonină.", "Use warm lighting to support natural melatonin secretion.") },
  };
  const plantCategoryEn: Record<string, string> = { vegetables: "Vegetables", fruits: "Fruit & olives", greens_herbs: "Greens & herbs", nuts_seeds: "Nuts & seeds", legumes_grains: "Legumes & whole grains", spices_aromatics: "Spices & aromatics" };
  const plantNameEn: Record<string, string> = { broccoli: "Broccoli", cauliflower: "Cauliflower", zucchini: "Zucchini", carrot: "Carrot", bell_pepper: "Bell pepper", tomato: "Tomatoes", cucumber: "Cucumber", mushrooms: "Mushrooms", sweet_potato: "Sweet potato", cabbage: "Cabbage", avocado: "Avocado", blueberries: "Blueberries", apple: "Apple", banana: "Banana", lemon: "Lemon", olives: "Olives / EVOO", berries_mix: "Raspberries / strawberries", kiwi: "Kiwi / orange", spinach: "Spinach", arugula: "Arugula", parsley: "Parsley", dill: "Dill", basil: "Basil", lettuce: "Lettuce", leek: "Leek / spring onion", walnuts: "Walnuts", almonds: "Almonds", flaxseeds: "Flaxseeds", chia: "Chia seeds", pumpkin_seeds: "Pumpkin seeds", sunflower_seeds: "Sunflower seeds", sesame_tahini: "Sesame / tahini", hazelnuts: "Hazelnuts / cashews", oats: "Whole oats", rye: "Rye (sourdough bread)", lentils: "Lentils", chickpeas: "Chickpeas / hummus", beans: "Beans", peas: "Peas", quinoa_buckwheat: "Buckwheat / quinoa", psyllium_husk: "Psyllium husk", garlic: "Garlic", onion: "Onion", turmeric: "Turmeric", ginger: "Ginger", oregano_thyme: "Oregano / thyme", cinnamon: "Cinnamon", cocoa_coffee: "Raw cocoa / coffee" };
  const leverCopy: Record<string, { title: string; detail: string; caution?: string }> = {
    food_order: { title: "Food order: Fibre → Protein & fats → Carbohydrates", detail: "Start with salad or vegetables, continue with protein and healthy fats, and eat carbohydrates (rice, potatoes, sourdough bread) last." },
    post_meal_walk: { title: "10-minute walk after meals", detail: "10 minutes of easy walking (or 20–30 gentle squats) within 30 minutes after a meal helps muscles take up glucose without overloading the pancreas." },
    savory_breakfast: { title: "A savoury, protein-rich breakfast", detail: "Avoiding sugary foods and pastries at your first meal may reduce glucose swings and sweet cravings throughout the day." },
    carb_pairing: { title: "Avoid eating carbohydrates on their own", detail: "Pair fruit, oats or wholegrain bread with Greek yogurt, nuts, chia/flax seeds or eggs to slow absorption." },
    apple_cider_vinegar: { title: "Diluted apple cider vinegar before starch (optional)", detail: "One tablespoon diluted in a large glass of water 10–15 minutes before a meal may moderate the glycemic response.", caution: "Always dilute well; avoid completely if you have gastritis, an ulcer or gastroesophageal reflux." },
  };
  const fmdDayCopy: Record<number, { title: string; detail: string }> = {
    1: { title: "Day 1 — Metabolic transition", detail: "~22 g protein · vegetables, avocado, nuts and cream soup" },
    2: { title: "Day 2 — Lipid switch", detail: "Vegetable soup, olives, 25 g nuts and roasted vegetables" },
    3: { title: "Day 3 — Mild ketosis", detail: "Cream soup, leafy greens and measured plant fats" },
    4: { title: "Day 4 — Peak autophagy", detail: "Avoid intense exercise; hydrate and choose teas and light soups" },
    5: { title: "Day 5 — End of cycle", detail: "Keep activity gentle and prepare for a gradual return to normal eating" },
    6: { title: "Day 6 — Gentle refeed", detail: "Soups, cooked vegetables and light fruit; avoid fried foods and sugar" },
  };
  const today = toISODate(now());
  const week = isoWeekKey(today);
  const [tab, setTab] = useState<Tab>("azi");
  const [fmdSheetOpen, setFmdSheetOpen] = useState(false);

  const db = protocolZeroDatabase();
  const pref = useLiveQuery(() => (ctx ? db.preferences.get(ctx.userId) : undefined), [ctx?.userId], null);
  const logs = useLiveQuery(
    () => (ctx ? db.dailyLogs.where("[user_id+date]").between([ctx.userId, ""], [ctx.userId, "\uffff"]).toArray() : []),
    [ctx?.userId],
    [],
  );
  const weeklyPlants = useLiveQuery(
    () => (ctx ? db.weeklyPlants.get(`${ctx.userId}:${week}`) : undefined),
    [ctx?.userId, week],
  );
  const fmdState = useLiveQuery(() => (ctx ? db.fmdCycles.get(ctx.userId) : undefined), [ctx?.userId]);
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const planPlantNames = useData(async (c) => {
    const [meals, recipes, ingredients, products] = await Promise.all([
      owned(c.db, "meal_plan_items", c.householdId),
      visible(c.db, "recipes", c.householdId),
      visible(c.db, "recipe_ingredients", c.householdId),
      visible(c.db, "products", c.householdId),
    ]);
    const weekMeals = meals.filter((m) => m.date >= weekStart && m.date <= weekEnd);
    const recipeMap = new Map(recipes.map((r) => [r.id, r]));
    const productMap = new Map(products.map((p) => [p.id, p]));
    const names: string[] = [];
    for (const m of weekMeals) {
      const r = recipeMap.get(m.recipe_id);
      if (r) names.push(r.name);
      for (const ing of ingredients) {
        if (!ing.deleted_at && ing.recipe_id === m.recipe_id) {
          const p = productMap.get(ing.product_id);
          if (p) names.push(p.name);
        }
      }
    }
    return names;
  }, [weekStart, weekEnd]);
  const calorieEntries = useLiveQuery(
    () => (ctx ? calorieDatabase().entries.where("[user_id+date]").between([ctx.userId, weekStart], [ctx.userId, weekEnd]).toArray() : []),
    [ctx?.userId, weekStart, weekEnd],
    [],
  );
  const autoPlantIds = useMemo(() => {
    const calNames = calorieEntries.flatMap((e) => [e.recipe?.name ?? "", e.food?.name ?? "", e.label ?? ""]);
    return new Set(detectPlantsInNames([...(planPlantNames ?? []), ...calNames]));
  }, [planPlantNames, calorieEntries]);

  if (!ctx) return <AppShell><div /></AppShell>;
  const userId = ctx.userId;

  async function patchToday(patch: Partial<DailyHabitLog>) {
    const id = `${userId}:${today}`;
    const existing = logs.find((l) => l.date === today);
    await db.dailyLogs.put({
      id,
      user_id: userId,
      date: today,
      morningLight: existing?.morningLight ?? false,
      screensOff: existing?.screensOff ?? false,
      postMealWalk: existing?.postMealWalk ?? false,
      nsdr: existing?.nsdr ?? false,
      sleepHours: existing?.sleepHours ?? null,
      ...patch,
      updated_at: now().toISOString(),
    });
  }

  async function togglePlant(plantId: string) {
    const id = `${userId}:${week}`;
    const current = new Set(weeklyPlants?.plant_ids ?? []);
    if (current.has(plantId)) current.delete(plantId);
    else current.add(plantId);
    await db.weeklyPlants.put({
      id,
      user_id: userId,
      iso_week: week,
      plant_ids: [...current],
      updated_at: now().toISOString(),
    });
  }

  async function toggleFmdDay(day: number) {
    const current = new Set(fmdState?.completed_days ?? []);
    if (current.has(day)) current.delete(day);
    else current.add(day);
    await db.fmdCycles.put({
      user_id: userId,
      started_on: fmdState?.started_on ?? today,
      completed_days: [...current].sort((a, b) => a - b),
      updated_at: now().toISOString(),
    });
  }

  function downloadIcs() {
    const content = generateProtocolIcs(today);
    const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "protocol-0-alarme.ics";
    link.click();
    URL.revokeObjectURL(url);
    toast(tr("Am descărcat alarmele pentru calendar (.ics).", "Calendar reminders downloaded (.ics)."));
  }

  const todayLog = logs.find((l) => l.date === today);
  const summary = calculateDailyConsistency(logs, today);
  const manualPlants = new Set(weeklyPlants?.plant_ids ?? []);
  const selectedPlants = new Set([...manualPlants, ...autoPlantIds]);
  const completedFmd = new Set(fmdState?.completed_days ?? []);

  return (
    <AppShell>
      <PageHeader
        title="Protocol 0"
        subtitle={tr("Strict local pe acest telefon · informații educaționale", "Stored locally on this phone · educational information")}
        back={{ href: "/gospodarie/", label: tr("Setări", "Settings") }}
      />

      {!pref?.enabled ? (
        <>
          <EmptyState
            icon={<Heart size={32} />}
            title={tr("Modul Protocol 0 este oprit", "Protocol 0 is turned off")}
            action={
              <Link href="/gospodarie/#module-settings" className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand px-5 text-sm font-semibold text-on-brand hover:bg-brand-strong">
                {tr("Activează din Setări", "Enable in Settings")}
              </Link>
            }
          >
            {tr("Activează Protocol 0 din Setări pentru a folosi rutina zilnică, cele 30 de plante, antrenamentele și analizele.", "Enable Protocol 0 in Settings to use daily habits, the 30-plant tracker, workouts and lab records.")}
          </EmptyState>
          <HomeCalories today={today} />
        </>
      ) : (
        <div className="space-y-4">
          <ChipGroup role="tablist" aria-label={tr("Secțiuni Protocol 0", "Protocol 0 sections")}>
            <Chip active={tab === "azi"} onClick={() => setTab("azi")}>{tr("Azi", "Today")} ({summary.completedToday}/4)</Chip>
            <Chip active={tab === "plante"} onClick={() => setTab("plante")}>{tr("30 Plante", "30 plants")} ({selectedPlants.size}/30)</Chip>
            <Chip active={tab === "fmd"} onClick={() => setTab("fmd")}>{tr("FMD", "FMD")} ({completedFmd.size}/6)</Chip>
            <Chip active={tab === "antrenament"} onClick={() => setTab("antrenament")}>{tr("Antrenament", "Training")}</Chip>
            <Chip active={tab === "analize"} onClick={() => setTab("analize")}>{tr("Analize & Suplimente", "Labs & Supplements")}</Chip>
          </ChipGroup>

          {tab === "azi" && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                <Card className="p-3 text-center">
                  <p className="text-xl font-bold text-brand tabular-nums">{summary.consecutiveDays}</p>
                  <p className="text-xs text-ink-2">{tr("Zile la rând", "Consecutive days")}</p>
                </Card>
                <Card className="p-3 text-center">
                  <p className="text-xl font-bold text-ink tabular-nums">{summary.activeLast7Days}/7</p>
                  <p className="text-xs text-ink-2">{tr("Active (7 zile)", "Active (7 days)")}</p>
                </Card>
                <Card className="p-3 text-center">
                  <p className="text-xl font-bold text-ink tabular-nums">{summary.avgSleepLast7Days ?? "—"}h</p>
                  <p className="text-xs text-ink-2">{tr("Somn mediu", "Average sleep")}</p>
                </Card>
              </div>

              <HomeCalories key={ctx?.userId} today={today} />
              <WalkTimerCard />

              <Card className="divide-y divide-line/70">
                {HABITS.map((h) => {
                  const checked = Boolean(todayLog?.[h.key]);
                  return (
                    <label key={h.key} className="flex cursor-pointer items-start gap-3 p-4">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => void patchToday({ [h.key]: e.target.checked })}
                        className="mt-0.5 h-5 w-5 shrink-0"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-ink">{habitCopy[h.key].label}</span>
                        <span className="block text-xs text-ink-2">{habitCopy[h.key].hint}</span>
                      </span>
                    </label>
                  );
                })}
                <div className="flex items-center justify-between gap-3 p-4">
                  <label htmlFor="p0-sleep" className="text-sm font-semibold text-ink">{tr("Ore de somn azi", "Sleep hours today")}</label>
                  <input
                    id="p0-sleep"
                    type="number"
                    min={0}
                    max={16}
                    step={0.5}
                    value={todayLog?.sleepHours ?? ""}
                    placeholder="7.5"
                    onChange={(e) => {
                      const val = e.target.value === "" ? null : Number(e.target.value);
                      void patchToday({ sleepHours: val != null && Number.isFinite(val) ? val : null });
                    }}
                    className="h-11 w-24 rounded-xl border border-outline-variant bg-surface-container-high px-3 text-right text-base text-ink tabular-nums"
                  />
                </div>
              </Card>

              <Button variant="secondary" block icon={<Download size={18} />} onClick={downloadIcs}>
                {tr("Descarcă alarme zilnice pentru calendar (.ics)", "Download daily calendar reminders (.ics)")}
              </Button>
            </div>
          )}

          {tab === "plante" && (
            <div className="space-y-4">
              <Card className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-ink">{tr("Diversitate săptămânală", "Weekly diversity")}: {selectedPlants.size} / 30 {tr("plante", "plants")}</h2>
                    <p className="text-xs text-ink-2">
                      {tr("Săptămâna", "Week")} {week} · {autoPlantIds.size > 0 ? `${autoPlantIds.size} detectate din plan și jurnal · ` : ""}{tr("Bifează și manual ce ai mâncat.", "You can also manually check off what you ate.")}
                    </p>
                  </div>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${Math.min(100, (selectedPlants.size / 30) * 100)}%` }} />
                </div>
              </Card>

              {CATEGORIES.map((cat) => (
                <Card key={cat} className="p-4">
                  <h3 className="mb-2.5 text-sm font-semibold text-ink">{locale === "en" ? plantCategoryEn[cat] : PLANT_CATEGORY_LABELS[cat]}</h3>
                  <ChipGroup>
                    {PLANT_FOODS.filter((p) => p.category === cat).map((plant) => (
                      <Chip key={plant.id} active={selectedPlants.has(plant.id)} onClick={() => void togglePlant(plant.id)}>
                        {locale === "en" ? plantNameEn[plant.id] ?? plant.name : plant.name}
                      </Chip>
                    ))}
                  </ChipGroup>
                </Card>
              ))}

              <Card className="space-y-3 p-4">
                <h2 className="text-base font-semibold text-ink">{tr("5 pârghii pentru control glicemic", "5 levers for glycemic control")}</h2>
                {GLYCEMIC_LEVERS.map((lever) => (
                  <div key={lever.id} className="border-t border-line/70 pt-2.5 first:border-t-0 first:pt-0">
                    <p className="text-sm font-semibold text-ink">{lever.order}. {locale === "en" ? leverCopy[lever.id]?.title ?? lever.title : lever.title}</p>
                    <p className="mt-0.5 text-xs text-ink-2">{locale === "en" ? leverCopy[lever.id]?.detail ?? lever.detail : lever.detail}</p>
                    {lever.caution && <p className="mt-1 text-xs font-medium text-warn">{locale === "en" ? leverCopy[lever.id]?.caution ?? lever.caution : lever.caution}</p>}
                  </div>
                ))}
              </Card>
            </div>
          )}

          {tab === "fmd" && (
            <div className="space-y-4">
              <Card className="p-4">
                <h2 className="text-base font-semibold text-ink">{tr("Ciclu FMD (5–6 zile)", "FMD cycle (5–6 days)")}</h2>
                <p className="mt-1 text-xs text-ink-2">
                  {tr("Protocol vegetal cu restricție dozată. Verifică întâi contraindicațiile înainte de a genera lista de cumpărături.", "A plant-based, calorie-restricted protocol. Check contraindications before generating the shopping list.")}
                </p>
                <div className="mt-3">
                  <Button block onClick={() => setFmdSheetOpen(true)}>
                    {tr("Verificare siguranță & Listă cumpărături FMD", "FMD safety check & shopping list")}
                  </Button>
                </div>
              </Card>

              <Card className="divide-y divide-line/70">
                {FMD_DAYS.map((d) => (
                  <label key={d.day} className="flex cursor-pointer items-start gap-3 p-4">
                    <input
                      type="checkbox"
                      checked={completedFmd.has(d.day)}
                      onChange={() => void toggleFmdDay(d.day)}
                      className="mt-0.5 h-5 w-5 shrink-0"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-ink">{locale === "en" ? fmdDayCopy[d.day]?.title ?? d.title : d.title}</span>
                        <span className="text-xs font-medium text-brand">{d.kcal}</span>
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-2">{locale === "en" ? fmdDayCopy[d.day]?.detail ?? d.detail : d.detail}</span>
                    </span>
                  </label>
                ))}
              </Card>
            </div>
          )}

          {tab === "antrenament" && <TrainingTab userId={userId} today={today} />}
          {tab === "analize" && <LabsAndSupplementsTab userId={userId} today={today} />}
        </div>
      )}

      <FmdShoppingSheet open={fmdSheetOpen} onClose={() => setFmdSheetOpen(false)} />
    </AppShell>
  );
}
