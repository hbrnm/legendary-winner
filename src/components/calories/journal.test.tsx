// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCatalog } from "@/data/catalog";
import { LanguageProvider } from "@/components/app/language-provider";
import { buildCalorieSearchCatalog } from "@/data/calorie-search";
import type { CalorieEntry, CaloriePreferences } from "@/lib/domain/calories";
import { HomeCalories, AddRecipeCalories } from "./journal";

function renderWithLanguage(ui: Parameters<typeof render>[0]) {
  return render(ui, { wrapper: LanguageProvider });
}

const state = vi.hoisted(() => ({
  active: null as CaloriePreferences | null,
  mode: "cloud" as "demo" | "cloud",
  hasDb: false,
  entries: [] as CalorieEntry[],
  lookup: vi.fn(),
  putPref: vi.fn(async (pref: CaloriePreferences) => { state.active = pref; }),
  addEntry: vi.fn(async (entry: CalorieEntry) => { state.entries.push(entry); }),
  updateEntry: vi.fn(async (id: string, patch: Partial<CalorieEntry>) => {
    state.entries = state.entries.map((e) => (e.id === id ? { ...e, ...patch } : e));
    return 1;
  }),
  deleteEntry: vi.fn(async (id: string) => { state.entries = state.entries.filter((e) => e.id !== id); }),
}));

const sampleCatalog = buildCatalog();
const searchCatalog = buildCalorieSearchCatalog({
  products: sampleCatalog.products,
  aliases: sampleCatalog.product_aliases,
  categories: sampleCatalog.product_categories,
  recipes: sampleCatalog.recipes,
  ingredients: sampleCatalog.recipe_ingredients,
  labels: [],
});

vi.mock("@/components/app/app-provider", () => ({
  useApp: () => ({
    mode: state.mode,
    ctx: state.hasDb ? { userId: "u1", householdId: "h1", db: {} } : { userId: "u1" },
  }),
}));
vi.mock("@/components/ui/toast", () => ({ useToast: () => vi.fn() }));
vi.mock("@/lib/clock", () => ({ now: () => new Date("2026-03-08T09:00:00+02:00") }));
vi.mock("@/lib/supabase/client", () => ({ callLookupNutrition: state.lookup }));
vi.mock("@/components/app/hooks", () => ({
  useData: () => (state.hasDb ? searchCatalog : undefined),
}));
vi.mock("dexie-react-hooks", () => ({
  useLiveQuery: (fn: () => unknown) => fn(),
}));
vi.mock("@/lib/db/calorie-database", () => ({
  calorieDatabase: () => ({
    preferences: {
      get: () => state.active ?? undefined,
      put: state.putPref,
    },
    entries: {
      where: () => ({
        equals: ([, date]: [string, string]) => ({
          toArray: () => state.entries.filter((e) => e.date === date),
        }),
        between: () => ({
          toArray: () => state.entries,
        }),
      }),
      add: state.addEntry,
      update: state.updateEntry,
      delete: state.deleteEntry,
    },
  }),
}));

beforeEach(() => {
  window.localStorage.setItem("camara-language-v1", "ro");
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; };
  state.active = null;
  state.mode = "cloud";
  state.hasDb = false;
  state.entries = [];
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("jurnalul de calorii de pe Acasă", () => {
  it("trimite către setări când jurnalul este dezactivat, apoi afișează jurnalul activ și macronutrienții", async () => {
    renderWithLanguage(<HomeCalories today="2026-03-08" />);
    expect(screen.getByRole("link", { name: /Jurnal calorii/ }).getAttribute("href")).toBe("/gospodarie#module-settings");
    cleanup();

    const recipeBtn = renderWithLanguage(<AddRecipeCalories recipe={{ name: "Omletă", per_serving: { kcal: 300, protein_g: 20, carbs_g: 2, fat_g: 22 }, source: "declared", incomplete: false }} />);
    fireEvent.click(screen.getByRole("button", { name: "Adaugă în jurnal" }));
    fireEvent.click(screen.getByRole("button", { name: "Activează jurnalul" }));
    await waitFor(() => expect(state.putPref).toHaveBeenCalledWith({ user_id: "u1" }));
    recipeBtn.unmount();

    const { rerender } = renderWithLanguage(<HomeCalories today="2026-03-08" />);
    fireEvent.click(screen.getByRole("button", { name: /Calorii azi/ }));

    state.entries = [
      {
        id: "r1",
        user_id: "u1",
        date: "2026-03-08",
        meal: "mic_dejun",
        recipe: { name: "Omletă", per_serving: { kcal: 300, protein_g: 20, carbs_g: 2, fat_g: 22 }, source: "declared", incomplete: false },
        servings: 1,
        manual_kcal: null,
      },
    ];
    rerender(<HomeCalories today="2026-03-08" />);
    expect(screen.getByText(/1 porție · 300 kcal/)).toBeTruthy();
    expect(screen.getByText("P 20 g · C 2 g · G 22 g")).toBeTruthy();
    expect(screen.getByText("Proteine 20 g · Carbohidrați 2 g · Grăsimi 22 g")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Adaugă la Mic dejun" }));
    fireEvent.click(screen.getByRole("radio", { name: "Scrie manual" }));
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-03-09" } });
    fireEvent.change(screen.getByLabelText("Calorii (kcal)"), { target: { value: "120" } });
    fireEvent.submit(screen.getByRole("button", { name: "Salvează intrarea" }).closest("form")!);
    expect(screen.getByRole("alert").textContent).toContain("Verifică data");
    expect(state.addEntry).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-03-08" } });
    fireEvent.change(screen.getByLabelText("Denumire (opțional)"), { target: { value: "Cafea" } });
    fireEvent.change(screen.getByLabelText("Calorii (kcal)"), { target: { value: "120,5" } });
    fireEvent.submit(screen.getByRole("button", { name: "Salvează intrarea" }).closest("form")!);
    await waitFor(() => expect(state.addEntry).toHaveBeenCalledWith(expect.objectContaining({
      manual_kcal: 120.5,
      label: "Cafea",
      meal: "mic_dejun",
      date: "2026-03-08",
    })));
    await waitFor(() => expect(screen.getByText("1 intrare adăugată")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Gata" }));
    expect(screen.getByRole("button", { name: "Adaugă la Mic dejun" })).toBeTruthy();
  }, 15_000);

  it("caută un produs din catalog după nume, un produs Open Food Facts după cod de bare și salvează obiectivul zilnic", async () => {
    state.active = { user_id: "u1" };
    state.hasDb = true;
    state.lookup.mockResolvedValue(Response.json({
      product: {
        code: "5949084024838",
        name: "Fulgi de ovăz",
        brand: "Auchan",
        quantity: "500 g",
        nutrition: { basis: "g", values: { kcal: 324, protein_g: 10, carbs_g: 65.2, fat_g: 1.3 } },
      },
    }));

    const { rerender } = renderWithLanguage(<HomeCalories today="2026-03-08" />);
    fireEvent.click(screen.getByRole("button", { name: /Calorii azi/ }));
    expect(screen.getByText("Nicio intrare azi")).toBeTruthy();
    expect(screen.getByText(/Deschide jurnalul/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Calorii azi/ }));

    fireEvent.click(screen.getByRole("button", { name: "Setează obiectiv" }));
    fireEvent.change(screen.getByLabelText("Calorii (kcal / zi)"), { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText("Proteine (g / zi, opțional)"), { target: { value: "120" } });
    fireEvent.submit(screen.getByRole("button", { name: "Salvează obiectivul" }).closest("form")!);
    await waitFor(() => expect(state.putPref).toHaveBeenCalledWith({
      user_id: "u1",
      goal: { kcal: 2000, protein_g: 120, carbs_g: null, fat_g: null },
    }));

    fireEvent.click(screen.getByRole("button", { name: "Adaugă la Mic dejun" }));
    fireEvent.change(screen.getByLabelText("Caută un aliment sau o rețetă"), { target: { value: "oua" } });
    fireEvent.click(screen.getByRole("button", { name: /^Ouă de găină/ }));
    fireEvent.click(screen.getByRole("button", { name: /^2$/ }));
    fireEvent.change(screen.getByLabelText("Masă"), { target: { value: "pranz" } });
    expect(screen.getByText("140 kcal")).toBeTruthy();
    fireEvent.submit(screen.getByRole("button", { name: "Salvează intrarea" }).closest("form")!);
    await waitFor(() => expect(state.addEntry).toHaveBeenCalledWith(expect.objectContaining({
      meal: "pranz",
      food: expect.objectContaining({ name: "Ouă de găină", quantity: 2, unit: "buc" }),
    })));
    await waitFor(() => expect(screen.getByText("1 intrare adăugată")).toBeTruthy());

    rerender(<HomeCalories today="2026-03-08" />);
    expect(screen.getByText("Adăugate recent")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Adaugă rapid Ouă de găină" }));
    await waitFor(() => expect(state.addEntry).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText("2 intrări adăugate")).toBeTruthy());

    fireEvent.change(screen.getByLabelText("Caută un aliment sau o rețetă"), { target: { value: "Ouă" } });
    fireEvent.click(screen.getByRole("button", { name: "Scanează codul de bare" }));
    expect(screen.queryByLabelText("Caută un aliment sau o rețetă")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Înapoi la căutare" }));
    expect((screen.getByLabelText("Caută un aliment sau o rețetă") as HTMLInputElement).value).toBe("Ouă");
    fireEvent.click(screen.getByRole("button", { name: "Scanează codul de bare" }));
    expect(screen.queryByLabelText("Cod de bare")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Introdu codul manual" }));
    fireEvent.change(screen.getByLabelText("Cod de bare"), { target: { value: "5949084024838" } });
    fireEvent.click(screen.getByRole("button", { name: "Caută produsul" }));
    const pick = await screen.findByRole("button", { name: "Alege produsul" });
    fireEvent.click(pick);
    fireEvent.change(screen.getByLabelText("Cantitate"), { target: { value: "50" } });
    expect(screen.getByText("162 kcal")).toBeTruthy();
    fireEvent.submit(screen.getByRole("button", { name: "Salvează intrarea" }).closest("form")!);
    await waitFor(() => expect(state.addEntry).toHaveBeenLastCalledWith(expect.objectContaining({
      food: expect.objectContaining({
        name: "Fulgi de ovăz · Auchan",
        quantity: 50,
        unit: "g",
        open_food_facts_code: "5949084024838",
      }),
    })));
    await waitFor(() => expect(screen.getByText("3 intrări adăugate")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Gata" }));
    rerender(<HomeCalories today="2026-03-08" />);
    expect(screen.getByText(/Rămase: 1[.,]558 kcal/)).toBeTruthy();
  }, 15_000);

  it("permite înrolarea ghidată la activare și calculează obiectivul zilnic în funcție de scop", async () => {
    renderWithLanguage(<AddRecipeCalories recipe={{ name: "Omletă", per_serving: { kcal: 300, protein_g: 20, carbs_g: 2, fat_g: 22 }, source: "declared", incomplete: false }} />);
    fireEvent.click(screen.getByRole("button", { name: "Adaugă în jurnal" }));
    fireEvent.click(screen.getByRole("button", { name: "Configurează obiectivul zilnic" }));

    fireEvent.click(screen.getByRole("radio", { name: "Menținere" }));
    fireEvent.click(screen.getByRole("radio", { name: "Masculin" }));
    fireEvent.change(screen.getByLabelText("Vârstă (ani)"), { target: { value: "32" } });
    fireEvent.change(screen.getByLabelText("Greutate (kg)"), { target: { value: "78" } });
    fireEvent.change(screen.getByLabelText("Înălțime (cm)"), { target: { value: "178" } });
    fireEvent.change(screen.getByLabelText("Nivel de activitate"), { target: { value: "moderate" } });

    expect(screen.getByText(/Estimare zilnică: ~2[.,]700 kcal \/ zi/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Activează și salvează obiectivul" }));

    await waitFor(() => expect(state.putPref).toHaveBeenCalledWith({
      user_id: "u1",
      goal: { kcal: 2700, protein_g: 110, carbs_g: 395, fat_g: 75 },
      profile: {
        goal_type: "mentinere",
        sex: "m",
        age: 32,
        weight_kg: 78,
        height_cm: 178,
        activity: "moderate",
      },
    }));
  }, 15_000);
  it("păstrează formularul în română cât timp traducerea completă nu este activată", () => {
    window.localStorage.setItem("camara-language-v1", "en");
    renderWithLanguage(<AddRecipeCalories recipe={{ name: "Omletă", per_serving: { kcal: 300, protein_g: 20, carbs_g: 2, fat_g: 22 }, source: "declared", incomplete: false }} />);
    fireEvent.click(screen.getByRole("button", { name: "Adaugă în jurnal" }));
    fireEvent.click(screen.getByRole("button", { name: "Configurează obiectivul zilnic" }));
    expect(screen.getByLabelText("Vârstă (ani)")).toBeTruthy();
    expect(screen.getByLabelText("Greutate (kg)")).toBeTruthy();
    expect(screen.getByLabelText("Înălțime (cm)")).toBeTruthy();
    expect(screen.getByLabelText("Nivel de activitate")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Masculin" })).toBeTruthy();
  });

});
