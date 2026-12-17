"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import Dexie from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { useApp } from "@/components/app/app-provider";
import { useLanguage } from "@/components/app/language-provider";
import { useData } from "@/components/app/hooks";
import { Button } from "@/components/ui/button";
import { LabeledInput, LabeledSelect, Segmented } from "@/components/ui/fields";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { defaultFoodFromItem, loadCalorieSearchCatalog, searchCalorieCatalog } from "@/data/calorie-search";
import { calorieDatabase } from "@/lib/db/calorie-database";
import { protocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import { WalkTimerCard } from "@/components/protocol-zero/walk-timer-card";
import { isGtin } from "@/lib/domain/barcode";
import {
  ACTIVITY_LEVEL_OPTIONS,
  GOAL_TYPE_OPTIONS,
  MEAL_SLOTS,
  calculateDailyCalorieGoal,
  dailyTotals,
  defaultMealForDate,
  energySummary,
  entryEnergy,
  entryNutrition,
  foodNutrition,
  foodUnitsFor,
  formatFoodQuantity,
  formatMacros,
  goalProgress,
  kcalFormat,
  macroFormat,
  recentFoodChoices,
  type CalorieActivityLevel,
  type CalorieEntry,
  type CalorieGoal,
  type CalorieGoalType,
  type CalorieProfile,
  type CalorieSex,
  type CalorieSnapshot,
  type FoodCalorieSnapshot,
  type FoodUnit,
} from "@/lib/domain/calories";
import { toISODate } from "@/lib/domain/dates";
import type { MealSlot } from "@/lib/domain/types";
import { now } from "@/lib/clock";
import { BarcodeLookup } from "./barcode-lookup";
import { MealPhotoEstimator } from "./meal-photo-estimator";

function unitLabel(unit: FoodUnit, locale: "ro" | "en") {
  const labels: Record<FoodUnit, { ro: string; en: string }> = {
    g: { ro: "grame (g)", en: "grams (g)" },
    ml: { ro: "mililitri (ml)", en: "millilitres (ml)" },
    buc: { ro: "bucăți (buc)", en: "pieces (pcs)" },
  };
  return labels[unit][locale];
}

function formatDailyMacrosForLocale(values: { protein_g: number; carbs_g: number; fat_g: number }, locale: "ro" | "en") {
  const format = (value: number) => macroFormat.format(value);
  return locale === "en"
    ? `Protein ${format(values.protein_g)} g · Carbs ${format(values.carbs_g)} g · Fat ${format(values.fat_g)} g`
    : `Proteine ${format(values.protein_g)} g · Carbohidrați ${format(values.carbs_g)} g · Grăsimi ${format(values.fat_g)} g`;
}

function mealLabel(slot: MealSlot, locale: "ro" | "en") {
  const labels: Record<MealSlot, { ro: string; en: string }> = {
    mic_dejun: { ro: "Mic dejun", en: "Breakfast" },
    pranz: { ro: "Prânz", en: "Lunch" },
    cina: { ro: "Cină", en: "Dinner" },
    gustare: { ro: "Gustări", en: "Snacks" },
  };
  return labels[slot][locale];
}

function useTr() {
  const { locale } = useLanguage();
  return (ro: string, en: string) => locale === "en" ? en : ro;
}

function todayDate() {
  return toISODate(now());
}

function ProgressBar({ pct, over, value, max, label }: { pct: number; over: boolean; value: number; max: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
    >
      <div className={`h-full rounded-full ${over ? "bg-accent" : "bg-brand"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function MealSelect({ value, onChange }: { value: MealSlot; onChange: (meal: MealSlot) => void }) {
  const tr = useTr();
  const { locale } = useLanguage();
  return (
    <LabeledSelect label={tr("Masă", "Meal")} value={value} onChange={(e) => onChange(e.target.value as MealSlot)}>
      {MEAL_SLOTS.map((m) => (
        <option key={m.slot} value={m.slot}>{mealLabel(m.slot, locale)}</option>
      ))}
    </LabeledSelect>
  );
}

function parseProfileNumber(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === "") return Number.NaN;
  return Number(trimmed.replace(",", "."));
}

function GoalCalculatorForm({
  initialProfile,
  submitLabel,
  cancelLabel,
  onSubmit,
  onCancel,
}: {
  initialProfile?: CalorieProfile | null;
  submitLabel: string;
  cancelLabel: string;
  onSubmit: (goal: CalorieGoal, profile: CalorieProfile) => Promise<void>;
  onCancel: () => void;
}) {
  const tr = useTr();
  const { locale } = useLanguage();
  const [goalType, setGoalType] = useState<CalorieGoalType>(initialProfile?.goal_type ?? "slabit");
  const [sex, setSex] = useState<CalorieSex>(initialProfile?.sex ?? "f");
  const [age, setAge] = useState(initialProfile ? String(initialProfile.age) : "30");
  const [weight, setWeight] = useState(initialProfile ? String(initialProfile.weight_kg) : "70");
  const [height, setHeight] = useState(initialProfile ? String(initialProfile.height_cm) : "170");
  const [activity, setActivity] = useState<CalorieActivityLevel>(initialProfile?.activity ?? "light");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const draftProfile: CalorieProfile = {
    goal_type: goalType,
    sex,
    age: parseProfileNumber(age),
    weight_kg: parseProfileNumber(weight),
    height_cm: parseProfileNumber(height),
    activity,
  };
  const estimate = calculateDailyCalorieGoal(draftProfile);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!estimate) {
      setError(tr("Completează vârsta (14–100 ani), greutatea (30–300 kg) și înălțimea (120–240 cm) cu valori valide.", "Enter valid values for age (14–100 years), weight (30–300 kg), and height (120–240 cm)."));
      return;
    }
    setError("");
    setBusy(true);
    try {
      await onSubmit(estimate.goal, draftProfile);
    } catch {
      setError("Obiectivul nu a putut fi salvat pe dispozitiv.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Segmented
        label={tr("Scop", "Goal")}
        value={goalType}
        onChange={setGoalType}
        options={GOAL_TYPE_OPTIONS.map((g) => ({
          value: g.value,
          label: tr(g.value === "slabit" ? "Slăbire" : g.value === "mentinere" ? "Menținere" : "Creștere în greutate", g.value === "slabit" ? "Weight loss" : g.value === "mentinere" ? "Maintenance" : "Weight gain"),
        }))}
      />
      <Segmented
        label={tr("Sex biologic", "Sex")}
        value={sex}
        onChange={setSex}
        options={[
          { value: "f" as const, label: tr("Feminin", "Female") },
          { value: "m" as const, label: tr("Masculin", "Male") },
        ]}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <LabeledInput label={tr("Vârstă (ani)", "Age (years)")} inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} />
        <LabeledInput label={tr("Greutate (kg)", "Weight (kg)")} inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
        <LabeledInput label={tr("Înălțime (cm)", "Height (cm)")} inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value)} />
      </div>
      <LabeledSelect label={tr("Nivel de activitate", "Activity level")} value={activity} onChange={(e) => setActivity(e.target.value as CalorieActivityLevel)}>
        {ACTIVITY_LEVEL_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>{tr(opt.value === "sedentary" ? "Sedentar (birou, puțină mișcare)" : opt.value === "light" ? "Ușor activ (1–3 zile / săpt.)" : opt.value === "moderate" ? "Moderat activ (3–5 zile / săpt.)" : opt.value === "active" ? "Activ (6–7 zile / săpt.)" : "Foarte activ (sport intens / muncă fizică)", opt.value === "sedentary" ? "Sedentary (desk job, little movement)" : opt.value === "light" ? "Lightly active (1–3 days/week)" : opt.value === "moderate" ? "Moderately active (3–5 days/week)" : opt.value === "active" ? "Active (6–7 days/week)" : "Very active (intense exercise / physical work)")}</option>
        ))}
      </LabeledSelect>
      {estimate && estimate.goal.kcal != null && (
        <div className="space-y-1 rounded-2xl bg-surface-container-low p-3" aria-live="polite">
          <p className="text-sm font-semibold text-ink tabular">
            {tr("Estimare zilnică", "Daily estimate")}: ~{kcalFormat.format(estimate.goal.kcal)} kcal / {tr("zi", "day")}
          </p>
          {estimate.goal.protein_g != null && estimate.goal.carbs_g != null && estimate.goal.fat_g != null && (
            <p className="text-xs text-ink-2 tabular">
              {formatDailyMacrosForLocale({
                protein_g: estimate.goal.protein_g,
                carbs_g: estimate.goal.carbs_g,
                fat_g: estimate.goal.fat_g,
              }, locale)}
            </p>
          )}
          <p className="text-xs text-ink-2">
            {tr("Estimare orientativă (Mifflin-St Jeor). O poți ajusta oricând din „Obiectiv zilnic”.", "Guideline estimate (Mifflin–St Jeor). You can adjust it anytime under “Daily goal”.")}
          </p>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
      <Button block type="submit" disabled={busy}>{submitLabel}</Button>
      <Button type="button" variant="ghost" block onClick={onCancel}>{cancelLabel}</Button>
    </form>
  );
}

function Activation({
  onActivate,
}: {
  onActivate: (pref?: { goal?: CalorieGoal | null; profile?: CalorieProfile | null }) => Promise<void>;
}) {
  const tr = useTr();
  const [onboarding, setOnboarding] = useState(false);

  if (onboarding) {
    return (
      <GoalCalculatorForm
        submitLabel={tr("Activează și salvează obiectivul", "Enable and save goal")}
        cancelLabel={tr("Înapoi", "Back")}
        onCancel={() => setOnboarding(false)}
        onSubmit={(goal, profile) => onActivate({ goal, profile })}
      />
    );
  }

  return (
    <div className="space-y-4">
      <p>{tr("Jurnalul este personal. Intrările se păstrează în acest browser, pe acest dispozitiv, și sunt disponibile offline. Dacă ștergi datele aplicației din browser, jurnalul se pierde.", "Your journal is private. Entries are stored in this browser on this device and are available offline. If you clear the app data in your browser, the journal will be lost.")}</p>
      <div className="space-y-2">
        <Button block onClick={() => setOnboarding(true)}>{tr("Configurează obiectivul zilnic", "Set daily goal")}</Button>
        <Button block variant="secondary" onClick={() => void onActivate()}>{tr("Activează jurnalul", "Enable journal")}</Button>
      </div>
    </div>
  );
}

function parseOptionalGoalNumber(raw: string, allowZero: boolean): number | null | "invalid" {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed.replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n <= 0)) return "invalid";
  return n;
}

function GoalForm({ goal, profile, onSave, onCancel }: {
  goal?: CalorieGoal | null;
  profile?: CalorieProfile | null;
  onSave: (goal: CalorieGoal | null, profile?: CalorieProfile | null) => Promise<void>;
  onCancel: () => void;
}) {
  const tr = useTr();
  const [calculating, setCalculating] = useState(false);
  const [kcal, setKcal] = useState(goal?.kcal == null ? "" : String(goal.kcal));
  const [protein, setProtein] = useState(goal?.protein_g == null ? "" : String(goal.protein_g));
  const [carbs, setCarbs] = useState(goal?.carbs_g == null ? "" : String(goal.carbs_g));
  const [fat, setFat] = useState(goal?.fat_g == null ? "" : String(goal.fat_g));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (calculating) {
    return (
      <GoalCalculatorForm
        initialProfile={profile}
        submitLabel={tr("Aplică obiectivul calculat", "Apply calculated goal")}
        cancelLabel={tr("Înapoi la editare manuală", "Back to manual editing")}
        onCancel={() => setCalculating(false)}
        onSubmit={(nextGoal, nextProfile) => onSave(nextGoal, nextProfile)}
      />
    );
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const k = parseOptionalGoalNumber(kcal, false);
    const p = parseOptionalGoalNumber(protein, true);
    const c = parseOptionalGoalNumber(carbs, true);
    const f = parseOptionalGoalNumber(fat, true);
    if (k === "invalid" || p === "invalid" || c === "invalid" || f === "invalid") {
      setError(tr("Introdu valori numerice valide (mai mari decât 0 pentru calorii).", "Enter valid numbers (calories must be greater than 0)."));
      return;
    }
    setError("");
    setBusy(true);
    try {
      const next = k == null && p == null && c == null && f == null
        ? null
        : { kcal: k, protein_g: p, carbs_g: c, fat_g: f };
      await onSave(next, profile ?? null);
    } catch {
      setError("Obiectivul nu a putut fi salvat pe dispozitiv.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <Button type="button" variant="tonal" block onClick={() => setCalculating(true)}>
        {tr("Calculează după scop", "Calculate from goal")}
      </Button>
      <LabeledInput label={tr("Calorii (kcal / zi)", "Calories (kcal / day)")} inputMode="decimal" placeholder={tr("ex. 2000", "e.g. 2000")} value={kcal} onChange={(e) => setKcal(e.target.value)} />
      <LabeledInput label={tr("Proteine (g / zi, opțional)", "Protein (g / day, optional)")} inputMode="decimal" placeholder={tr("ex. 120", "e.g. 120")} value={protein} onChange={(e) => setProtein(e.target.value)} />
      <LabeledInput label={tr("Carbohidrați (g / zi, opțional)", "Carbohydrates (g / day, optional)")} inputMode="decimal" placeholder={tr("ex. 220", "e.g. 220")} value={carbs} onChange={(e) => setCarbs(e.target.value)} />
      <LabeledInput label={tr("Grăsimi (g / zi, opțional)", "Fat (g / day, optional)")} inputMode="decimal" placeholder={tr("ex. 70", "e.g. 70")} value={fat} onChange={(e) => setFat(e.target.value)} />
      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
      <Button block type="submit" disabled={busy}>{tr("Salvează obiectivul", "Save goal")}</Button>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>{tr("Renunță", "Cancel")}</Button>
        {goal && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await onSave(null, profile ?? null);
              } catch {
                setError(tr("Nu am putut șterge obiectivul. Încearcă din nou.", "Could not delete the goal. Please try again."));
              } finally {
                setBusy(false);
              }
            }}
          >
            {tr("Șterge obiectivul", "Delete goal")}
          </Button>
        )}
      </div>
    </form>
  );
}

function EntryForm({ entry, onSave }: { entry: CalorieEntry; onSave: (entry: CalorieEntry) => Promise<void> }) {
  const tr = useTr();
  const { locale } = useLanguage();
  const [date, setDate] = useState(entry.date);
  const [meal, setMeal] = useState<MealSlot>(entry.meal ?? defaultMealForDate(now()));
  const [label, setLabel] = useState(entry.label ?? "");
  const [servings, setServings] = useState(String(entry.servings));
  const [energy, setEnergy] = useState(entry.manual_kcal == null ? "" : String(entry.manual_kcal));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const manual = energy.trim() === "" ? null : Number(energy.replace(",", "."));
  const portions = Number(servings.replace(",", "."));
  const next: CalorieEntry = {
    ...entry,
    date,
    meal,
    logged_at: entry.logged_at ?? now().toISOString(),
    label: entry.recipe ? undefined : label.trim() || null,
    servings: portions,
    manual_kcal: manual,
  };
  const preview = entryEnergy(next);
  const previewMacros = entryNutrition(next);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!date || date > todayDate() || (entry.recipe && (!Number.isFinite(portions) || portions <= 0))
        || (manual != null && (!Number.isFinite(manual) || manual < 0)) || (!entry.recipe && manual == null)
        || (preview != null && !Number.isFinite(preview))) {
      setError(tr("Verifică data, numărul de porții și caloriile.", "Check the date, number of servings, and calories."));
      return;
    }
    setError("");
    setBusy(true);
    try {
      await onSave(next);
    } catch {
      setError(tr("Intrarea nu a putut fi salvată pe dispozitiv.", "The entry could not be saved on this device."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      {entry.recipe && <p className="font-semibold">{entry.recipe.name}</p>}
      <div className="grid grid-cols-2 gap-3">
        <LabeledInput label={tr("Data", "Date")} type="date" max={todayDate()} required value={date} onChange={(e) => setDate(e.target.value)} />
        <MealSelect value={meal} onChange={setMeal} />
      </div>
      {!entry.recipe && (
        <LabeledInput label={tr("Denumire (opțional)", "Name (optional)")} placeholder={tr("ex. Cafea cu lapte", "e.g. Coffee with milk")} maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} />
      )}
      {entry.recipe && (
        <>
          <div className="grid grid-cols-4 gap-1" aria-label={tr("Porții rapide", "Quick servings")} role="group">
            {([[0.5, "½"], [1, "1"], [1.5, "1½"], [2, "2"]] as const).map(([value, text]) => (
              <Button key={value} type="button" variant={portions === value ? "tonal" : "outlined"} aria-pressed={portions === value} onClick={() => setServings(String(value))}>{text}</Button>
            ))}
          </div>
          <LabeledInput label={tr("Număr de porții", "Number of servings")} inputMode="decimal" required value={servings} onChange={(e) => setServings(e.target.value)} />
        </>
      )}
      {(!entry.recipe?.per_serving || entry.manual_kcal != null) && (
        <LabeledInput label={entry.recipe ? tr("Calorii pentru intrare (opțional)", "Entry calories (optional)") : tr("Calorii (kcal)", "Calories (kcal)")} inputMode="decimal" required={!entry.recipe} value={energy} onChange={(e) => setEnergy(e.target.value)} />
      )}
      {entry.recipe && (
        <div aria-live="polite" className="space-y-0.5 text-sm text-ink-2">
          <p>{preview == null || !Number.isFinite(preview) ? tr("Calorii necunoscute", "Calories unavailable") : energySummary([next])}</p>
          {previewMacros && <p className="tabular">{formatMacros(previewMacros)}</p>}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
      <Button block type="submit" disabled={busy}>{tr("Salvează intrarea", "Save entry")}</Button>
    </form>
  );
}

function FoodEntryForm({ entry, food, onSave }: { entry: CalorieEntry; food: FoodCalorieSnapshot; onSave: (entry: CalorieEntry) => Promise<void> }) {
  const tr = useTr();
  const { locale } = useLanguage();
  const [date, setDate] = useState(entry.date);
  const [meal, setMeal] = useState<MealSlot>(entry.meal ?? defaultMealForDate(now()));
  const [quantity, setQuantity] = useState(String(food.quantity));
  const [unit, setUnit] = useState<FoodUnit>(food.unit);
  const [energy, setEnergy] = useState(entry.manual_kcal == null ? "" : String(entry.manual_kcal));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const units = foodUnitsFor(food);
  const unitOptions = units.includes(unit) ? units : [unit, ...units];
  const parsedQty = Number(quantity.replace(",", "."));
  const manual = energy.trim() === "" ? null : Number(energy.replace(",", "."));
  const nextFood: FoodCalorieSnapshot = { ...food, quantity: parsedQty, unit };
  const next: CalorieEntry = {
    ...entry,
    date,
    meal,
    logged_at: entry.logged_at ?? now().toISOString(),
    recipe: null,
    food: nextFood,
    manual_kcal: manual,
  };
  const preview = entryEnergy(next);
  const previewMacros = foodNutrition(nextFood);
  const quickAmounts = unit === "buc"
    ? ([[0.5, "½"], [1, "1"], [1.5, "1½"], [2, "2"]] as const)
    : ([[50, "50"], [100, "100"], [150, "150"], [200, "200"]] as const);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!date || date > todayDate() || !Number.isFinite(parsedQty) || parsedQty <= 0
        || (manual != null && (!Number.isFinite(manual) || manual < 0))
        || (preview != null && !Number.isFinite(preview))) {
      setError(tr("Verifică data, cantitatea și caloriile.", "Check the date, quantity, and calories."));
      return;
    }
    setError("");
    setBusy(true);
    try {
      await onSave(next);
    } catch {
      setError(tr("Intrarea nu a putut fi salvată pe dispozitiv.", "The entry could not be saved on this device."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="space-y-1">
        <p className="font-semibold">{food.name}</p>
        {food.open_food_facts_code && (
          <a className="text-xs text-brand underline" href={`https://world.openfoodfacts.org/product/${food.open_food_facts_code}`} target="_blank" rel="noreferrer">
            {tr("Sursă Open Food Facts", "Open Food Facts source")} · ODbL
          </a>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <LabeledInput label={tr("Data", "Date")} type="date" max={todayDate()} required value={date} onChange={(e) => setDate(e.target.value)} />
        <MealSelect value={meal} onChange={setMeal} />
      </div>
      <div className="grid grid-cols-4 gap-1" aria-label={tr("Cantități rapide", "Quick quantities")} role="group">
        {quickAmounts.map(([value, text]) => (
          <Button key={value} type="button" variant={parsedQty === value ? "tonal" : "outlined"} aria-pressed={parsedQty === value} onClick={() => setQuantity(String(value))}>{text}</Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <LabeledInput label={tr("Cantitate", "Quantity")} inputMode="decimal" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        <LabeledSelect label={tr("Unitate", "Unit")} value={unit} onChange={(e) => setUnit(e.target.value as FoodUnit)}>
          {unitOptions.map((u) => (
            <option key={u} value={u}>{unitLabel(u, locale)}</option>
          ))}
        </LabeledSelect>
      </div>
      {(!food.per_100 || entry.manual_kcal != null) && (
        <>
          {!food.per_100 && (
            <p className="text-sm text-ink-2">{tr("Nu avem valorile pentru acest produs. Introdu caloriile sau valorile de pe etichetă.", "Nutrition data is unavailable for this product. Enter the calories or values from the label.")}</p>
          )}
          <LabeledInput label={tr("Calorii pentru intrare (opțional)", "Entry calories (optional)")} inputMode="decimal" value={energy} onChange={(e) => setEnergy(e.target.value)} />
        </>
      )}
      <div aria-live="polite" className="space-y-0.5 text-sm text-ink-2">
        <p>{preview == null || !Number.isFinite(preview) ? "Calorii necunoscute" : energySummary([next])}</p>
        {manual == null && previewMacros && <p className="tabular">{formatMacros(previewMacros)}</p>}
      </div>
      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
      <Button block type="submit" disabled={busy}>{tr("Salvează intrarea", "Save entry")}</Button>
    </form>
  );
}

function AddFoodPicker({ userId, date, initialMeal, recentEntries, onSave, onDone }: {
  userId: string;
  date: string;
  initialMeal: MealSlot;
  recentEntries: readonly CalorieEntry[];
  onSave: (entry: CalorieEntry, options?: { keepOpen?: boolean }) => Promise<void>;
  onDone: () => void;
}) {
  const tr = useTr();
  const { locale } = useLanguage();
  const { mode } = useApp();
  const [meal, setMeal] = useState<MealSlot>(initialMeal);
  const [addedCount, setAddedCount] = useState(0);
  const [quickBusyId, setQuickBusyId] = useState<string | null>(null);
  const [addMode, setAddMode] = useState<"search" | "manual">("search");
  const [query, setQuery] = useState("");
  const [scanOpen, setScanOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [picked, setPicked] = useState<CalorieEntry | null>(null);

  const catalog = useData(
    async (c) => (c.db && c.householdId ? loadCalorieSearchCatalog(c) : undefined),
    [],
  );

  async function handlePickerSave(entry: CalorieEntry) {
    await onSave(entry, { keepOpen: true });
    setMeal(entry.meal ?? meal);
    setAddedCount((count) => count + 1);
    setPicked(null);
    setQuery("");
  }

  async function handleQuickAdd(rowId: string, entry: CalorieEntry) {
    if (quickBusyId) return;
    setQuickBusyId(rowId);
    try {
      await handlePickerSave({ ...entry, logged_at: now().toISOString() });
    } finally {
      setQuickBusyId(null);
    }
  }

  if (picked) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" onClick={() => setPicked(null)}>{tr("Alege alt aliment", "Choose another food")}</Button>
          <Button type="button" variant="tonal" size="auto" onClick={onDone}>{tr("Gata", "Done")}</Button>
        </div>
        {picked.food ? (
          <FoodEntryForm key={picked.id} entry={picked} food={picked.food} onSave={handlePickerSave} />
        ) : (
          <EntryForm key={picked.id} entry={picked} onSave={handlePickerSave} />
        )}
      </div>
    );
  }

  const hits = query.trim() && catalog ? searchCalorieCatalog(catalog, query, 12) : [];
  const recents = recentFoodChoices(recentEntries, 8);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-ink-2" aria-live="polite">
          {addedCount > 0
            ? `${addedCount} ${addedCount === 1 ? tr("intrare adăugată", "entry added") : tr("intrări adăugate", "entries added")}`
            : tr("Alege alimente pentru masă", "Choose foods for this meal")}
        </p>
        <Button type="button" variant="tonal" size="auto" onClick={onDone}>{tr("Gata", "Done")}</Button>
      </div>
      {!scanOpen && (
        <>
          <Segmented
            label={tr("Masă țintă", "Target meal")}
            value={meal}
            onChange={(nextMeal) => setMeal(nextMeal)}
            options={MEAL_SLOTS.map((m) => ({ value: m.slot, label: mealLabel(m.slot, locale) }))}
          />
          <Segmented
            label={tr("Mod de adăugare", "Add method")}
            value={addMode}
            onChange={(nextMode) => setAddMode(nextMode)}
            options={[
              { value: "search", label: tr("Caută", "Search") },
              { value: "manual", label: tr("Scrie manual", "Enter manually") },
            ]}
          />
        </>
      )}
      {addMode === "manual" ? (
        <EntryForm
          key={`manual-${date}-${meal}-${addedCount}`}
          entry={{ id: crypto.randomUUID(), user_id: userId, date, meal, recipe: null, food: null, label: null, servings: 1, manual_kcal: null }}
          onSave={handlePickerSave}
        />
      ) : (
        <div className="space-y-3">
          {photoOpen ? (
            <MealPhotoEstimator
              cloudAvailable={mode === "cloud"}
              onCancel={() => setPhotoOpen(false)}
              onConfirm={(kcal, label) => {
                setPhotoOpen(false);
                void handlePickerSave({
                  id: crypto.randomUUID(),
                  user_id: userId,
                  date,
                  meal,
                  recipe: null,
                  food: null,
                  label,
                  servings: 1,
                  manual_kcal: kcal,
                });
              }}
            />
          ) : scanOpen ? (
            <div className="rounded-xl border border-line p-3">
              <Button type="button" size="auto" variant="ghost" onClick={() => setScanOpen(false)}>{tr("Înapoi la căutare", "Back to search")}</Button>
              <BarcodeLookup
                startWithCamera
                initialCode={isGtin(query.trim()) ? query.trim() : ""}
                cloudAvailable={mode === "cloud"}
                findLocal={(gtin) => catalog?.findByGtin(gtin)?.suggestion ?? null}
                requireNutritionForAccept={false}
                acceptLabel="Alege produsul"
                onAccept={(suggestion) => {
                  const local = catalog?.findByGtin(suggestion.code);
                  const basis = suggestion.nutrition?.basis ?? local?.food.basis ?? "g";
                  const food: FoodCalorieSnapshot = {
                    name: [suggestion.name, suggestion.brand].filter(Boolean).join(" · ") || local?.food.name || suggestion.code,
                    per_100: suggestion.nutrition?.values ?? local?.food.per_100 ?? null,
                    basis,
                    piece_grams: local?.food.piece_grams ?? null,
                    grams_per_ml: local?.food.grams_per_ml ?? null,
                    quantity: local?.food.quantity ?? 100,
                    unit: local?.food.unit ?? basis,
                    source: suggestion.nutrition ? "Open Food Facts" : local?.food.source,
                    open_food_facts_code: suggestion.code,
                    product_id: local?.food.product_id,
                  };
                  setScanOpen(false);
                  setPicked({ id: crypto.randomUUID(), user_id: userId, date, meal, recipe: null, food, servings: 1, manual_kcal: null });
                }}
              />
            </div>
          ) : <>
            <div className="sticky top-0 z-10 bg-surface-container-low pb-2 pt-1">
              <LabeledInput
                label={tr("Caută un aliment sau o rețetă", "Search for a food or recipe")}
                type="search"
                placeholder={tr("ex. lapte, ouă, omletă", "e.g. milk, eggs, omelette")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-11!"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="auto" variant="outlined" onClick={() => setScanOpen(true)}>{tr("Scanează codul de bare", "Scan barcode")}</Button>
              <Button type="button" size="auto" variant="outlined" onClick={() => setPhotoOpen(true)}>{tr("Foto masă (AI)", "Meal photo (AI)")}</Button>
            </div>
            {query.trim() === "" ? (
            recents.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-ink-2">{tr("Adăugate recent", "Recently added")}</p>
                <ul aria-label={tr("Adăugate recent", "Recently added")} className="divide-y divide-line">
                  {recents.map((item) => {
                    const name = item.recipe?.name ?? item.food?.name ?? item.label ?? "";
                    const detail = item.food
                      ? formatFoodQuantity(item.food)
                      : item.recipe
                        ? `${kcalFormat.format(item.servings)} ${item.servings === 1 ? tr("porție", "serving") : tr("porții", "servings")}`
                        : null;
                    const nextEntry: CalorieEntry = {
                      ...item,
                      id: crypto.randomUUID(),
                      user_id: userId,
                      date,
                      meal,
                      logged_at: null,
                    };
                    return (
                      <li key={item.id} className="flex items-center gap-2">
                        <button
                          type="button"
                          className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 py-2.5 text-left hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
                          onClick={() => setPicked(nextEntry)}
                        >
                          <span className="min-w-0">
                            <span className="block break-words font-medium">{name}</span>
                            {detail && <span className="block text-xs text-ink-2">{detail}</span>}
                          </span>
                          <span className="shrink-0 text-sm text-ink-2 tabular">{energySummary([item])}</span>
                        </button>
                        <Button
                          type="button"
                          variant="tonal"
                          size="auto"
                          disabled={quickBusyId !== null}
                          aria-label={tr(`Adaugă rapid ${name}`, `Quick-add ${name}`)}
                          onClick={() => void handleQuickAdd(item.id, nextEntry)}
                        >
                          +
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-ink-2">{tr("Scrie numele unui aliment din catalog sau al unei rețete, ori scanează codul de bare.", "Search for a catalog food or recipe, or scan a barcode.")}</p>
            )
          ) : hits.length === 0 ? (
            <p className="text-sm text-ink-2">{tr("Niciun rezultat în catalog. Poți căuta după codul de bare sau alege «Scrie manual».", "No catalog results. You can search by barcode or choose “Enter manually”.")}</p>
          ) : (
            <ul aria-label={tr("Rezultate alimente și rețete", "Food and recipe results")} className="divide-y divide-line">
              {hits.map((item) => {
                const badge = item.kind === "recipe"
                  ? item.snapshot.per_serving
                    ? `${kcalFormat.format(item.snapshot.per_serving.kcal)} kcal / ${tr("porție", "serving")}`
                    : "Calorii necunoscute"
                  : item.per_100
                    ? `${kcalFormat.format(item.per_100.kcal)} kcal / 100 ${item.basis}`
                    : tr("Fără valori", "No nutrition data");
                const subtitle = item.kind === "recipe" ? tr("Rețetă", "Recipe") : item.source ?? tr("Produs din catalog", "Catalog product");
                const nextEntry: CalorieEntry = item.kind === "recipe"
                  ? { id: crypto.randomUUID(), user_id: userId, date, meal, recipe: item.snapshot, servings: 1, manual_kcal: null }
                  : { id: crypto.randomUUID(), user_id: userId, date, meal, recipe: null, food: defaultFoodFromItem(item), servings: 1, manual_kcal: null };
                return (
                  <li key={item.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      className="flex min-h-12 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5 text-left hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
                      onClick={() => setPicked(nextEntry)}
                    >
                      <span className="min-w-0">
                        <span className="block break-words font-medium">{item.name}</span>
                        <span className="block text-xs text-ink-2">{subtitle}</span>
                      </span>
                      <span className="min-w-0 text-sm text-ink-2 tabular">{badge}</span>
                    </button>
                    <Button
                      type="button"
                      variant="tonal"
                      size="auto"
                      disabled={quickBusyId !== null}
                      aria-label={tr(`Adaugă rapid ${item.name}`, `Quick-add ${item.name}`)}
                      onClick={() => void handleQuickAdd(item.id, nextEntry)}
                    >
                      +
                    </Button>
                  </li>
                );
              })}
            </ul>
            )}
          </>}
        </div>
      )}
    </div>
  );
}

function EntryRow({ entry, onEdit, onDelete }: { entry: CalorieEntry; onEdit: () => void; onDelete: () => void }) {
  const tr = useTr();
  const itemMacros = entryNutrition(entry);
  const offCode = entry.food?.open_food_facts_code;
  return (
    <li className="space-y-1 py-3">
      <p className="break-words font-semibold">{entry.recipe?.name ?? entry.food?.name ?? (entry.label || "Calorii introduse manual")}</p>
      <p className="text-sm text-ink-2">
        {entry.recipe && `${kcalFormat.format(entry.servings)} ${entry.servings === 1 ? tr("porție", "serving") : tr("porții", "servings")} · `}
        {entry.food && `${formatFoodQuantity(entry.food)} · `}
        {energySummary([entry])}
        {entry.recipe && entry.manual_kcal == null && ` · ${entry.recipe.source === "declared" ? "Declarate" : "Estimate"}`}
        {entry.food && entry.manual_kcal == null && entry.food.source && !offCode && ` · ${entry.food.source}`}
      </p>
      {(itemMacros || (offCode && entry.manual_kcal == null)) && (
        <p className="text-xs text-ink-2 tabular">
          {itemMacros && formatMacros(itemMacros)}
          {itemMacros && offCode && entry.manual_kcal == null && " · "}
          {offCode && entry.manual_kcal == null && (
            <a className="underline" href={`https://world.openfoodfacts.org/product/${offCode}`} target="_blank" rel="noreferrer">Open Food Facts · ODbL</a>
          )}
        </p>
      )}
      <div className="flex gap-2">
        <Button variant="ghost" onClick={onEdit}>{tr("Editează", "Edit")}</Button>
        <Button variant="ghost" onClick={onDelete}>{tr("Șterge", "Delete")}</Button>
      </div>
    </li>
  );
}

async function activateJournalPreferences(
  db: ReturnType<typeof calorieDatabase>,
  userId: string,
  pref: { goal?: CalorieGoal | null; profile?: CalorieProfile | null } | undefined,
  toast: (message: string) => void,
) {
  try {
    await db.preferences.put({
      user_id: userId,
      ...(pref?.goal !== undefined ? { goal: pref.goal } : {}),
      ...(pref?.profile !== undefined ? { profile: pref.profile } : {}),
    });
  } catch {
    toast("Jurnalul nu a putut fi activat.");
  }
}

export function AddRecipeCalories({ recipe }: { recipe: CalorieSnapshot }) {
  const tr = useTr();
  const { ctx, mode } = useApp();
  const toast = useToast();
  const [entry, setEntry] = useState<CalorieEntry | null>(null);
  const active = useLiveQuery(() => ctx ? calorieDatabase().preferences.get(ctx.userId) : undefined, [ctx?.userId], null);
  if (!ctx || mode !== "cloud") return null;
  const { userId } = ctx;
  const db = calorieDatabase();
  return (
    <>
      <Button variant="outlined" onClick={() => setEntry({ id: crypto.randomUUID(), user_id: userId, date: todayDate(), meal: defaultMealForDate(now()), recipe, servings: 1, manual_kcal: null })}>{tr("Adaugă în jurnal", "Add to journal")}</Button>
      <Sheet open={entry != null} title={tr("Adaugă în jurnal", "Add to journal")} onClose={() => setEntry(null)}>
        {entry && (active ? (
          <EntryForm key={entry.id} entry={entry} onSave={async (value) => {
            await db.entries.add(value);
            setEntry(null);
            toast(tr("Intrare salvată în jurnal.", "Entry saved to journal."));
          }} />
        ) : <Activation onActivate={(pref) => activateJournalPreferences(db, userId, pref, toast)} />)}
      </Sheet>
    </>
  );
}

export function HomeCalories({ today }: { today: string }) {
  const tr = useTr();
  const { locale } = useLanguage();
  const { ctx } = useApp();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ entry: CalorieEntry; existing: boolean } | null>(null);
  const [deleting, setDeleting] = useState<CalorieEntry | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const date = selectedDate ?? today;

  const active = useLiveQuery(() => ctx ? calorieDatabase().preferences.get(ctx.userId) : undefined, [ctx?.userId], null);
  const p0Pref = useLiveQuery(() => ctx ? protocolZeroDatabase().preferences.get(ctx.userId) : undefined, [ctx?.userId], null);
  const todayRows = useLiveQuery(() => ctx ? calorieDatabase().entries.where("[user_id+date]").equals([ctx.userId, today]).toArray() : [], [ctx?.userId, today]);
  const otherRows = useLiveQuery(() => ctx && open && date !== today ? calorieDatabase().entries.where("[user_id+date]").equals([ctx.userId, date]).toArray() : [], [ctx?.userId, date, open, today]);
  const allEntries = useLiveQuery(
    () => {
      if (!ctx || !open || !active) return [];
      const dbRef = calorieDatabase();
      const idx = dbRef.entries.where("[user_id+date]");
      return typeof idx.between === "function"
        ? idx.between([ctx.userId, Dexie.minKey], [ctx.userId, Dexie.maxKey]).toArray()
        : idx.equals([ctx.userId, date]).toArray();
    },
    [ctx?.userId, open, Boolean(active), date],
    [],
  );

  const rows = date === today ? todayRows : otherRows;
  if (!ctx) return null;
  if (!active) {
    return (
      <Link
        href="/gospodarie/#module-settings"
        className="bento-card flex min-h-16 items-center justify-between gap-3 !rounded-[22px] px-4 py-3.5 text-ink transition-colors hover:border-brand/40 hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-brand"
      >
        <span>
          <span className="block font-semibold">{tr("Jurnal calorii", "Calorie journal")}</span>
          <span className="block text-xs text-ink-2">{tr("Modul dezactivat · activează-l din Setări", "Module disabled · enable it in Settings")}</span>
        </span>
        <span className="shrink-0 text-xs font-semibold text-brand">{tr("Setări", "Settings")} →</span>
      </Link>
    );
  }
  const { userId } = ctx;
  const db = calorieDatabase();
  const goal = active?.goal ?? null;
  const todayTotals = todayRows ? dailyTotals(todayRows) : null;
  const homeGoalProgress = goal?.kcal && todayTotals ? goalProgress(todayTotals.kcal ?? 0, goal.kcal) : null;
  const dayTotals = rows ? dailyTotals(rows) : null;
  const dayGoalProgress = goal?.kcal && dayTotals ? goalProgress(dayTotals.kcal ?? 0, goal.kcal) : null;

  async function saveEntry(entry: CalorieEntry, options?: { keepOpen?: boolean }) {
    if (editing?.existing) {
      const updated = await db.entries.update(entry.id, {
        date: entry.date,
        meal: entry.meal ?? null,
        logged_at: entry.logged_at ?? now().toISOString(),
        servings: entry.servings,
        manual_kcal: entry.manual_kcal,
        food: entry.food ?? null,
        label: entry.label ?? null,
      });
      if (updated === 0) throw new Error(tr("Intrarea a fost ștearsă.", "Entry was deleted."));
    } else {
      await db.entries.add(entry);
    }
    setSelectedDate(entry.date);
    if (options?.keepOpen) {
      toast(tr("Intrare adăugată în jurnal.", "Entry added to journal."));
    } else {
      setEditing(null);
    }
  }

  const macroTargets = [
    { label: tr("Proteine", "Protein"), consumed: dayTotals?.macros?.protein_g ?? 0, target: goal?.protein_g },
    { label: tr("Carbohidrați", "Carbs"), consumed: dayTotals?.macros?.carbs_g ?? 0, target: goal?.carbs_g },
    { label: tr("Grăsimi", "Fat"), consumed: dayTotals?.macros?.fat_g ?? 0, target: goal?.fat_g },
  ].flatMap((m) => (m.target != null ? [{ label: m.label, consumed: m.consumed, target: m.target }] : []));

  const mealGroups = rows
    ? MEAL_SLOTS.map((m) => ({ ...m, label: mealLabel(m.slot, locale), entries: rows.filter((r) => r.meal === m.slot) }))
    : [];
  const unassignedRows = rows ? rows.filter((r) => !r.meal) : [];

  return (
    <>
      <Button
        variant="ghost"
        size="auto"
        block
        aria-label={!active ? tr("Jurnal calorii", "Calorie journal") : undefined}
        className="bento-card !rounded-[22px] px-4 py-3.5 text-left font-normal text-ink hover:border-brand/40 hover:bg-surface-container-low"
        onClick={() => { setSelectedDate(null); setOpen(true); }}
      >
        {active ? (
          <span className="w-full space-y-2 text-left">
            <span className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="font-semibold text-ink">{tr("Calorii azi", "Calories today")}</span>
              <span className="text-right font-semibold text-ink tabular">
                {todayRows && (goal?.kcal ? `${energySummary(todayRows)} / ${kcalFormat.format(goal.kcal)} kcal` : energySummary(todayRows))}
              </span>
            </span>
            {homeGoalProgress && goal?.kcal && (
              <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden>
                <span className={`block h-full rounded-full ${homeGoalProgress.over ? "bg-accent" : "bg-secondary"}`} style={{ width: `${homeGoalProgress.pct}%` }} />
              </span>
            )}
            <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink-2">
              {todayRows?.length === 0 && <span>{tr("Nicio intrare azi", "No entries today")}</span>}
              <span className="ml-auto font-medium text-brand">{tr("Deschide jurnalul", "Open journal")} <span aria-hidden>→</span></span>
            </span>
          </span>
        ) : (
          <span className="flex w-full items-center justify-between gap-3 text-left">
            <span>
              <span className="block font-semibold text-ink">{tr("Jurnal calorii", "Calorie journal")}</span>
              <span className="block text-xs text-ink-2">{tr("Mesele și obiectivele tale zilnice", "Your meals and daily goals")}</span>
            </span>
            <span className="shrink-0 text-xs font-medium text-brand">{tr("Deschide", "Open")} <span aria-hidden>→</span></span>
          </span>
        )}
      </Button>
      <Sheet
        open={open}
        compact={editing != null && !editing.existing}
        title={deleting ? tr("Ștergi intrarea?", "Delete entry?") : goalOpen ? tr("Obiectiv zilnic", "Daily goal") : editing ? (editing.existing ? tr("Editează intrarea", "Edit entry") : tr("Adaugă mâncare", "Add food")) : tr("Jurnal calorii", "Calorie journal")}
        onClose={() => { setOpen(false); setEditing(null); setDeleting(null); setGoalOpen(false); }}
      >
        {open && (deleting ? (
          <div className="space-y-4">
            <p>{tr("Intrarea va fi eliminată din totalul zilei.", "This entry will be removed from the daily total.")}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setDeleting(null)}>{tr("Renunță", "Cancel")}</Button>
              <Button variant="danger" onClick={async () => {
                try {
                  await db.entries.delete(deleting.id);
                  setDeleting(null);
                } catch {
                  toast(tr("Intrarea nu a putut fi ștearsă.", "The entry could not be deleted."));
                }
              }}>{tr("Șterge", "Delete")}</Button>
            </div>
          </div>
        ) : goalOpen ? (
          <GoalForm
            goal={goal}
            profile={active?.profile ?? null}
            onCancel={() => setGoalOpen(false)}
            onSave={async (nextGoal, nextProfile) => {
              await db.preferences.put({
                user_id: userId,
                goal: nextGoal,
                ...(nextProfile ? { profile: nextProfile } : {}),
              });
              setGoalOpen(false);
              toast(nextGoal ? tr("Obiectivul zilnic a fost salvat.", "Daily goal saved.") : tr("Obiectivul zilnic a fost șters.", "Daily goal deleted."));
            }}
          />
        ) : editing ? (
          editing.existing ? (
            editing.entry.food ? (
              <FoodEntryForm key={editing.entry.id} entry={editing.entry} food={editing.entry.food} onSave={saveEntry} />
            ) : (
              <EntryForm key={editing.entry.id} entry={editing.entry} onSave={saveEntry} />
            )
          ) : (
            <AddFoodPicker
              userId={userId}
              date={editing.entry.date}
              initialMeal={editing.entry.meal ?? defaultMealForDate(now())}
              recentEntries={allEntries ?? []}
              onSave={saveEntry}
              onDone={() => setEditing(null)}
            />
          )
        ) : active ? (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full min-w-0 flex-1">
                <LabeledInput label={tr("Ziua jurnalului", "Journal date")} type="date" max={today} value={date} onChange={(e) => { if (e.target.value) setSelectedDate(e.target.value); }} className="w-full min-w-0" />
              </div>
              <Button type="button" variant="secondary" size="auto" className="shrink-0 self-start sm:self-auto" onClick={() => setGoalOpen(true)}>
                {goal?.kcal ? tr("Obiectiv zilnic", "Daily goal") : tr("Setează obiectiv", "Set goal")}
              </Button>
            </div>
            {rows && dayTotals && (
              <div className="space-y-2 rounded-2xl bg-surface-container-low p-3">
                <p className="text-lg font-semibold" aria-live="polite">{energySummary(rows)}</p>
                {dayGoalProgress && goal?.kcal && (
                  <div className="space-y-1">
                    <p className={`text-sm tabular ${dayGoalProgress.over ? "font-medium text-accent" : "text-ink-2"}`}>
                      {dayGoalProgress.over
                        ? `${tr("Depășit cu", "Over by")} ${kcalFormat.format(Math.abs(dayGoalProgress.remaining))} kcal`
                        : `${tr("Rămase", "Remaining")}: ${kcalFormat.format(dayGoalProgress.remaining)} kcal`}
                      {" "}{tr("din", "of")} {kcalFormat.format(goal.kcal)} kcal
                    </p>
                    <ProgressBar pct={dayGoalProgress.pct} over={dayGoalProgress.over} value={dayTotals.kcal ?? 0} max={goal.kcal} label={tr("Progres calorii zilnice", "Daily calorie progress")} />
                  </div>
                )}
                {dayTotals.macros && <p className="text-sm text-ink-2 tabular">{formatDailyMacrosForLocale(dayTotals.macros, locale)}</p>}
                {macroTargets.length > 0 && (
                  <div className="grid gap-2 pt-1 sm:grid-cols-3">
                    {macroTargets.map(({ label, consumed, target }) => {
                      const p = goalProgress(consumed, target);
                      return (
                        <div key={label} className="space-y-1">
                          <div className="flex justify-between text-xs text-ink-2 tabular">
                            <span>{label}</span>
                            <span>{macroFormat.format(consumed)} / {macroFormat.format(target)} g</span>
                          </div>
                          <ProgressBar pct={p.pct} over={p.over} value={consumed} max={target} label={tr(`Progres ${label.toLowerCase()}`, `${label} progress`)} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            {p0Pref?.enabled && (
              <div className="space-y-2">
                <p className="rounded-xl bg-brand-soft/60 px-3 py-2 text-xs font-medium text-ink">
                  {tr("Protocol 0: mănâncă în ordinea Fibre → Proteine/Grăsimi → Carbohidrați.", "Protocol 0: eat in this order: Fibre → Protein/Fat → Carbs.")}
                </p>
                <WalkTimerCard compact />
              </div>
            )}
            {rows?.length === 0 && <p className="text-sm text-ink-2">{tr("Nu ai intrări pentru ziua aleasă.", "No entries for the selected day.")}</p>}
            {mealGroups.map((group) => (
              <section key={group.slot} aria-label={group.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-1 pt-2">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <h3 className="text-sm font-semibold text-ink">{group.label}</h3>
                    {group.entries.length > 0 && (
                      <span className="text-xs text-ink-2 tabular">{energySummary(group.entries)}</span>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="auto"
                    aria-label={tr(`Adaugă la ${group.label}`, `Add to ${group.label}`)}
                    onClick={() => setEditing({
                      entry: { id: crypto.randomUUID(), user_id: userId, date, meal: group.slot, recipe: null, food: null, label: null, servings: 1, manual_kcal: null },
                      existing: false,
                    })}
                  >
                    + {tr("Adaugă", "Add")}
                  </Button>
                </div>
                {group.entries.length > 0 && (
                  <ul className="divide-y divide-line">
                    {group.entries.map((entry) => (
                      <EntryRow key={entry.id} entry={entry} onEdit={() => setEditing({ entry, existing: true })} onDelete={() => setDeleting(entry)} />
                    ))}
                  </ul>
                )}
              </section>
            ))}
            {unassignedRows.length > 0 && (
              <ul className="divide-y divide-line">
                {unassignedRows.map((entry) => (
                  <EntryRow key={entry.id} entry={entry} onEdit={() => setEditing({ entry, existing: true })} onDelete={() => setDeleting(entry)} />
                ))}
              </ul>
            )}
          </div>
        ) : <Activation onActivate={(pref) => activateJournalPreferences(db, userId, pref, toast)} />)}
      </Sheet>
    </>
  );
}
