export type PlantCategory =
  | "vegetables"
  | "fruits"
  | "greens_herbs"
  | "nuts_seeds"
  | "legumes_grains"
  | "spices_aromatics";

export interface PlantFoodItem {
  id: string;
  category: PlantCategory;
  name: string;
  keywords: readonly string[];
}

export const PLANT_CATEGORY_LABELS: Record<PlantCategory, string> = {
  vegetables: "Legume",
  fruits: "Fructe & măsline",
  greens_herbs: "Verdețuri & ierburi",
  nuts_seeds: "Nuci & semințe",
  legumes_grains: "Leguminoase & integrale",
  spices_aromatics: "Condimente & aromatice",
};

export const PLANT_FOODS: readonly PlantFoodItem[] = [
  { id: "broccoli", category: "vegetables", name: "Broccoli", keywords: ["broccoli"] },
  { id: "cauliflower", category: "vegetables", name: "Conopidă", keywords: ["conopida"] },
  { id: "zucchini", category: "vegetables", name: "Dovlecel", keywords: ["dovlecel", "dovlecei"] },
  { id: "carrot", category: "vegetables", name: "Morcov", keywords: ["morcov", "morcovi"] },
  { id: "bell_pepper", category: "vegetables", name: "Ardei gras", keywords: ["ardei"] },
  { id: "tomato", category: "vegetables", name: "Roșii", keywords: ["rosii", "rosie", "passata"] },
  { id: "cucumber", category: "vegetables", name: "Castravete", keywords: ["castravete", "castraveti"] },
  { id: "mushrooms", category: "vegetables", name: "Ciuperci", keywords: ["ciuperci", "ciuperca"] },
  { id: "sweet_potato", category: "vegetables", name: "Cartof dulce", keywords: ["cartof dulce", "cartofi dulci"] },
  { id: "cabbage", category: "vegetables", name: "Varză", keywords: ["varza"] },

  { id: "avocado", category: "fruits", name: "Avocado", keywords: ["avocado"] },
  { id: "blueberries", category: "fruits", name: "Afine", keywords: ["afine"] },
  { id: "apple", category: "fruits", name: "Măr", keywords: ["mar", "mere"] },
  { id: "banana", category: "fruits", name: "Banană", keywords: ["banana", "banane"] },
  { id: "lemon", category: "fruits", name: "Lămâie", keywords: ["lamaie", "lamai"] },
  { id: "olives", category: "fruits", name: "Măsline / Ulei EVOO", keywords: ["masline", "ulei de masline"] },
  { id: "berries_mix", category: "fruits", name: "Zmeură / Căpșuni", keywords: ["zmeura", "capsuni", "fructe de padure"] },
  { id: "kiwi", category: "fruits", name: "Kiwi / Portocală", keywords: ["kiwi", "portocala", "portocale"] },

  { id: "spinach", category: "greens_herbs", name: "Spanac", keywords: ["spanac"] },
  { id: "arugula", category: "greens_herbs", name: "Rucola", keywords: ["rucola"] },
  { id: "parsley", category: "greens_herbs", name: "Pătrunjel", keywords: ["patrunjel"] },
  { id: "dill", category: "greens_herbs", name: "Mărar", keywords: ["marar"] },
  { id: "basil", category: "greens_herbs", name: "Busuioc", keywords: ["busuioc"] },
  { id: "lettuce", category: "greens_herbs", name: "Salată verde", keywords: ["salata"] },
  { id: "leek", category: "greens_herbs", name: "Praz / Ceapă verde", keywords: ["praz", "ceapa verde"] },

  { id: "walnuts", category: "nuts_seeds", name: "Nuci românești", keywords: ["nuci", "nuca"] },
  { id: "almonds", category: "nuts_seeds", name: "Migdale", keywords: ["migdale"] },
  { id: "flaxseeds", category: "nuts_seeds", name: "Semințe de in", keywords: ["seminte de in", "in macinat"] },
  { id: "chia", category: "nuts_seeds", name: "Semințe de chia", keywords: ["chia"] },
  { id: "pumpkin_seeds", category: "nuts_seeds", name: "Semințe dovleac", keywords: ["dovleac"] },
  { id: "sunflower_seeds", category: "nuts_seeds", name: "Semințe floarea-soarelui", keywords: ["floarea-soarelui", "floarea soarelui"] },
  { id: "sesame_tahini", category: "nuts_seeds", name: "Susan / Tahini", keywords: ["susan", "tahini"] },
  { id: "hazelnuts", category: "nuts_seeds", name: "Alune de pădure / Caju", keywords: ["alune", "caju"] },

  { id: "oats", category: "legumes_grains", name: "Ovăz integral", keywords: ["ovaz"] },
  { id: "rye", category: "legumes_grains", name: "Secară (pâine maia)", keywords: ["secara", "maia"] },
  { id: "lentils", category: "legumes_grains", name: "Linte", keywords: ["linte"] },
  { id: "chickpeas", category: "legumes_grains", name: "Năut / Humus", keywords: ["naut", "humus"] },
  { id: "beans", category: "legumes_grains", name: "Fasole", keywords: ["fasole"] },
  { id: "peas", category: "legumes_grains", name: "Mazăre", keywords: ["mazare"] },
  { id: "quinoa_buckwheat", category: "legumes_grains", name: "Hrișcă / Quinoa", keywords: ["hrisca", "quinoa"] },
  { id: "psyllium_husk", category: "legumes_grains", name: "Tărâțe psyllium", keywords: ["psyllium"] },

  { id: "garlic", category: "spices_aromatics", name: "Usturoi", keywords: ["usturoi"] },
  { id: "onion", category: "spices_aromatics", name: "Ceapă", keywords: ["ceapa"] },
  { id: "turmeric", category: "spices_aromatics", name: "Turmeric", keywords: ["turmeric"] },
  { id: "ginger", category: "spices_aromatics", name: "Ghimbir", keywords: ["ghimbir"] },
  { id: "oregano_thyme", category: "spices_aromatics", name: "Oregano / Cimbru", keywords: ["oregano", "cimbru"] },
  { id: "cinnamon", category: "spices_aromatics", name: "Scorțișoară", keywords: ["scortisoara"] },
  { id: "cocoa_coffee", category: "spices_aromatics", name: "Cacao crudă / Cafea", keywords: ["cacao", "cafea"] },
];

function stripDiacritics(input: string): string {
  return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Detectează automat id-urile de plante din denumirile produselor sau rețetelor. */
export function detectPlantsInNames(names: readonly string[]): string[] {
  const haystack = stripDiacritics(names.join(" · "));
  const found: string[] = [];
  for (const plant of PLANT_FOODS) {
    if (plant.keywords.some((kw) => new RegExp(`(^|[^a-z])${kw}([^a-z]|$)`, "i").test(haystack))) {
      found.push(plant.id);
    }
  }
  return found;
}

export interface GlycemicLever {
  id: string;
  order: number;
  title: string;
  detail: string;
  caution?: string;
}

export const GLYCEMIC_LEVERS: readonly GlycemicLever[] = [
  {
    id: "food_order",
    order: 1,
    title: "Ordinea alimentelor: Fibre → Proteine & Grăsimi → Carbohidrați",
    detail: "Începe masa cu salata/legumele, continuă cu proteina și grăsimile sănătoase, și lasă carbohidrații (orez, cartof, pâine cu maia) la final.",
  },
  {
    id: "post_meal_walk",
    order: 2,
    title: "Mișcare 10 minute după masă",
    detail: "10 minute de mers lejer (sau 20–30 genuflexiuni ușoare) în primele 30 min după masă activează captarea glucozei în mușchi fără să forțeze pancreasul.",
  },
  {
    id: "savory_breakfast",
    order: 3,
    title: "Mic dejun sărat și bogat în proteine",
    detail: "Evitarea zaharurilor și patiseriei la prima masă previne oscilațiile glicemice și poftele de dulce pe tot parcursul zilei.",
  },
  {
    id: "carb_pairing",
    order: 4,
    title: "Nu consuma carbohidrați „goi”",
    detail: "Asociază fructele, ovăzul sau pâinea integrală cu iaurt grecesc, nuci, semințe de chia/in sau ouă pentru a încetini absorbția.",
  },
  {
    id: "apple_cider_vinegar",
    order: 5,
    title: "Oțet de mere diluat înainte de amidon (opțional)",
    detail: "1 lingură diluată într-un pahar mare cu apă cu 10–15 min înainte de masă temperează răspunsul glicemic.",
    caution: "Diluează întotdeauna bine și evită complet dacă ai gastrită, ulcer sau reflux gastroesofagian.",
  },
];

export interface FmdExclusion {
  id: string;
  label: string;
  reason: string;
}

export const FMD_EXCLUSIONS: readonly FmdExclusion[] = [
  {
    id: "pregnancy",
    label: "Sarcină sau alăptare",
    reason: "Restricția calorică și proteică este contraindicată în sarcină și alăptare.",
  },
  {
    id: "diabetes_meds",
    label: "Diabet sau medicație hipoglicemiantă / antihipertensivă (fără aviz medical)",
    reason: "Risc real de hipoglicemie sau scădere bruscă a tensiunii fără ajustarea dozelor de către medic.",
  },
  {
    id: "underweight_ed",
    label: "Subponderal (IMC < 18,5) sau istoric de tulburări alimentare",
    reason: "Protocolul nu se aplică persoanelor cu rezerve corporale reduse sau vulnerabilitate la restricție.",
  },
  {
    id: "minor_illness",
    label: "Vârstă sub 18 ani, peste 70 ani (fragilitate) sau boală acută activă",
    reason: "Organismul are nevoie de aport complet de energie și proteine în creștere sau în recuperare acută.",
  },
];

export interface FmdShoppingItem {
  id: string;
  name: string;
  note: string;
}

export const FMD_SHOPPING_ITEMS: readonly FmdShoppingItem[] = [
  { id: "fmd_avocado", name: "Avocado", note: "4 buc. (2 coapte + 2 mai tari)" },
  { id: "fmd_zucchini", name: "Dovlecei", note: "~1 kg pentru supe și cină" },
  { id: "fmd_cruciferous", name: "Conopidă / Broccoli", note: "~1 kg" },
  { id: "fmd_mushrooms", name: "Ciuperci champignon", note: "600–700 g" },
  { id: "fmd_spinach", name: "Baby spanac / mix salată", note: "~550 g" },
  { id: "fmd_carrots", name: "Morcovi", note: "500–600 g" },
  { id: "fmd_sweet_potato", name: "Cartofi dulci", note: "~700 g" },
  { id: "fmd_tomato_cucumber", name: "Roșii + Castravete", note: "200 g roșii + 1 castravete (Ziua 1)" },
  { id: "fmd_aromatics", name: "Ceapă, praz, ardei, usturoi, lămâi, pătrunjel", note: "Set aromatice FMD" },
  { id: "fmd_nuts", name: "Nuci crude nesărate / migdale", note: "150–200 g" },
  { id: "fmd_olives", name: "Măsline fără sâmburi în saramură", note: "1 borcan (fără zahăr)" },
  { id: "fmd_flax", name: "Semințe de in măcinate", note: "1 pungă mică" },
  { id: "fmd_olive_oil", name: "Ulei de măsline extravirgin", note: "Necesar 60 ml" },
  { id: "fmd_passata", name: "Roșii pasate (passata)", note: "400 g fără zahăr adăugat" },
  { id: "fmd_wasa", name: "Wasa Fibre", note: "1 pachet (opțional)" },
  { id: "fmd_teas", name: "Ceaiuri de plante / verde neîndulcite", note: "Pentru zilele 1–5" },
];

export const FMD_DAYS = [
  { day: 1, title: "Ziua 1 — Tranziția metabolică", kcal: "~1.080 kcal", detail: "~22 g proteine · legume, avocado, nuci, supă cremă" },
  { day: 2, title: "Ziua 2 — Comutare lipidică", kcal: "~780 kcal", detail: "Supă de legume, măsline, nuci 25 g, legume la cuptor" },
  { day: 3, title: "Ziua 3 — Cetoză ușoară", kcal: "~780 kcal", detail: "Supă cremă, verdețuri, grăsimi vegetale dozate" },
  { day: 4, title: "Ziua 4 — Vârful autofagiei", kcal: "~780 kcal", detail: "Fără efort intens; hidratare, ceaiuri, supe ușoare" },
  { day: 5, title: "Ziua 5 — Final de ciclu", kcal: "~780 kcal", detail: "Menține ritmul calm și pregătește revenirea blândă" },
  { day: 6, title: "Ziua 6 — Revenire ușoară", kcal: "Tranziție", detail: "Supe, legume gătite, fructe ușoare; evită prăjelile și zahărul" },
] as const;

export interface DailyHabitLog {
  id: string;
  user_id: string;
  date: string;
  morningLight: boolean;
  screensOff: boolean;
  postMealWalk: boolean;
  nsdr: boolean;
  sleepHours: number | null;
  updated_at: string;
}

export function countCompletedHabits(entry: DailyHabitLog | undefined): number {
  if (!entry) return 0;
  return Number(entry.morningLight) + Number(entry.screensOff) + Number(entry.postMealWalk) + Number(entry.nsdr);
}

function isActiveDay(entry: DailyHabitLog | undefined): boolean {
  if (!entry) return false;
  return countCompletedHabits(entry) >= 2 || (typeof entry.sleepHours === "number" && entry.sleepHours > 0);
}

function parseIsoDateMs(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

function formatUtcDate(ms: number): string {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function calculateDailyConsistency(logs: readonly DailyHabitLog[], todayDate: string) {
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const todayEntry = byDate.get(todayDate);
  const completedToday = countCompletedHabits(todayEntry);
  const todayMs = parseIsoDateMs(todayDate);

  let consecutiveDays = 0;
  const startOffset = isActiveDay(todayEntry) ? 0 : 1;
  for (let i = startOffset; i < 365; i += 1) {
    if (isActiveDay(byDate.get(formatUtcDate(todayMs - i * 86400000)))) consecutiveDays += 1;
    else break;
  }

  let activeLast7Days = 0;
  const sleepValues: number[] = [];
  for (let i = 0; i < 7; i += 1) {
    const entry = byDate.get(formatUtcDate(todayMs - i * 86400000));
    if (!entry) continue;
    if (isActiveDay(entry)) activeLast7Days += 1;
    if (typeof entry.sleepHours === "number" && Number.isFinite(entry.sleepHours) && entry.sleepHours > 0) {
      sleepValues.push(entry.sleepHours);
    }
  }

  return {
    completedToday,
    totalHabitsPerDay: 4,
    consecutiveDays,
    activeLast7Days,
    avgSleepLast7Days: sleepValues.length > 0
      ? Math.round((sleepValues.reduce((a, b) => a + b, 0) / sleepValues.length) * 10) / 10
      : null,
  };
}

export function generateProtocolIcs(startDate: string): string {
  const cleanDate = startDate.replace(/-/g, "");
  const events = [
    { id: "morning-light", time: "073000", end: "074500", summary: "Protocol 0 — Lumină naturală dimineața (10-15 min)" },
    { id: "post-meal-walk", time: "133000", end: "134000", summary: "Protocol 0 — Mișcare 10 min după masă" },
    { id: "nsdr", time: "163000", end: "164500", summary: "Protocol 0 — NSDR / Respirație lentă 4-6" },
    { id: "screens-off", time: "210000", end: "211500", summary: "Protocol 0 — Ecrane oprite (-2h somn)" },
  ];
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Camara//Protocol 0//RO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Protocol 0",
  ];
  for (const ev of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:camara-p0-${ev.id}@local`,
      `DTSTAMP:${cleanDate}T000000Z`,
      `DTSTART:${cleanDate}T${ev.time}`,
      `DTEND:${cleanDate}T${ev.end}`,
      "RRULE:FREQ=DAILY",
      `SUMMARY:${ev.summary}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}
