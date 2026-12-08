export type BiomarkerZone = "optimal" | "standard" | "out_of_range";

export interface RangeBounds {
  min?: number;
  max?: number;
  minExclusive?: boolean;
  maxExclusive?: boolean;
}

export type BiomarkerKey =
  | "hsCrp"
  | "neutrophils"
  | "lymphocytes"
  | "nlr"
  | "homocysteine"
  | "ferritin"
  | "ggt"
  | "alt"
  | "fastingGlucose"
  | "fastingInsulin"
  | "homaIr"
  | "hba1c"
  | "uricAcid"
  | "apoB"
  | "triglycerides"
  | "hdl"
  | "tgHdlRatio"
  | "lpA"
  | "vitaminD";

export interface BiomarkerDefinition {
  key: BiomarkerKey;
  label: string;
  unit: string;
  derived?: boolean;
  optimal: RangeBounds;
  standard: RangeBounds;
  displayMax: number;
}

export const BIOMARKER_DEFS: readonly BiomarkerDefinition[] = [
  { key: "fastingGlucose", label: "Glicemie à jeun", unit: "mg/dL", optimal: { min: 70, max: 88 }, standard: { min: 70, max: 99 }, displayMax: 140 },
  { key: "fastingInsulin", label: "Insulină à jeun", unit: "µU/mL", optimal: { min: 2, max: 6 }, standard: { min: 2, max: 25 }, displayMax: 30 },
  { key: "homaIr", label: "HOMA-IR (calculat)", unit: "index", derived: true, optimal: { min: 0, max: 1.5, maxExclusive: true }, standard: { min: 0, max: 2.5 }, displayMax: 5 },
  { key: "hba1c", label: "HbA1c", unit: "%", optimal: { min: 4.5, max: 5.2 }, standard: { min: 4.0, max: 5.6 }, displayMax: 7.5 },
  { key: "triglycerides", label: "Trigliceride", unit: "mg/dL", optimal: { min: 0, max: 80, maxExclusive: true }, standard: { min: 0, max: 150 }, displayMax: 250 },
  { key: "hdl", label: "Colesterol HDL", unit: "mg/dL", optimal: { min: 55, max: 95 }, standard: { min: 40, max: 120 }, displayMax: 120 },
  { key: "tgHdlRatio", label: "Raport TG / HDL (calculat)", unit: "raport", derived: true, optimal: { min: 0, max: 1.5, maxExclusive: true }, standard: { min: 0, max: 2.5 }, displayMax: 5 },
  { key: "apoB", label: "ApoB", unit: "mg/dL", optimal: { min: 40, max: 80 }, standard: { min: 40, max: 110 }, displayMax: 150 },
  { key: "lpA", label: "Lipoproteina(a)", unit: "mg/dL", optimal: { min: 0, max: 30, maxExclusive: true }, standard: { min: 0, max: 50 }, displayMax: 100 },
  { key: "hsCrp", label: "hs-CRP (inflamație)", unit: "mg/L", optimal: { min: 0, max: 1.0, maxExclusive: true }, standard: { min: 0, max: 3.0 }, displayMax: 5 },
  { key: "neutrophils", label: "Neutrofile", unit: "% / abs", optimal: { min: 45, max: 62 }, standard: { min: 40, max: 70 }, displayMax: 85 },
  { key: "lymphocytes", label: "Limfocite", unit: "% / abs", optimal: { min: 25, max: 40 }, standard: { min: 20, max: 45 }, displayMax: 60 },
  { key: "nlr", label: "Raport NLR (calculat)", unit: "raport", derived: true, optimal: { min: 0.7, max: 2.0, maxExclusive: true }, standard: { min: 0.5, max: 3.0 }, displayMax: 5 },
  { key: "homocysteine", label: "Homocisteină", unit: "µmol/L", optimal: { min: 5, max: 8 }, standard: { min: 0, max: 15 }, displayMax: 20 },
  { key: "ferritin", label: "Feritină", unit: "ng/mL", optimal: { min: 50, max: 150 }, standard: { min: 30, max: 300 }, displayMax: 400 },
  { key: "ggt", label: "GGT", unit: "U/L", optimal: { min: 0, max: 25, maxExclusive: true }, standard: { min: 0, max: 55 }, displayMax: 80 },
  { key: "alt", label: "ALT (TGP)", unit: "U/L", optimal: { min: 0, max: 25, maxExclusive: true }, standard: { min: 0, max: 41 }, displayMax: 65 },
  { key: "uricAcid", label: "Acid uric", unit: "mg/dL", optimal: { min: 3.0, max: 5.5 }, standard: { min: 2.5, max: 7.0 }, displayMax: 9 },
  { key: "vitaminD", label: "25-OH Vitamina D", unit: "ng/mL", optimal: { min: 40, max: 60 }, standard: { min: 30, max: 100 }, displayMax: 100 },
];

export type LabValues = Partial<Record<Exclude<BiomarkerKey, "homaIr" | "tgHdlRatio" | "nlr">, number>>;

function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

function isPos(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

function inBounds(value: number, b: RangeBounds): boolean {
  if (b.min !== undefined && (b.minExclusive ? value <= b.min : value < b.min)) return false;
  if (b.max !== undefined && (b.maxExclusive ? value >= b.max : value > b.max)) return false;
  return true;
}

export function calculateHomaIr(glucoseMgDl?: number | null, insulinUuMl?: number | null): number | null {
  if (!isPos(glucoseMgDl) || !isPos(insulinUuMl)) return null;
  return round2((glucoseMgDl * insulinUuMl) / 405);
}

export function calculateTgHdlRatio(tgMgDl?: number | null, hdlMgDl?: number | null): number | null {
  if (!isPos(tgMgDl) || !isPos(hdlMgDl)) return null;
  return round2(tgMgDl / hdlMgDl);
}

export function calculateNlr(neutrophils?: number | null, lymphocytes?: number | null): number | null {
  if (!isPos(neutrophils) || !isPos(lymphocytes)) return null;
  return round2(neutrophils / lymphocytes);
}

export function evaluateLabPanel(values: LabValues) {
  const full: Partial<Record<BiomarkerKey, number>> = { ...values };
  const homa = calculateHomaIr(values.fastingGlucose, values.fastingInsulin);
  if (homa != null) full.homaIr = homa;
  const tgHdl = calculateTgHdlRatio(values.triglycerides, values.hdl);
  if (tgHdl != null) full.tgHdlRatio = tgHdl;
  const nlr = calculateNlr(values.neutrophils, values.lymphocytes);
  if (nlr != null) full.nlr = nlr;

  const items: Array<{ def: BiomarkerDefinition; value: number; zone: BiomarkerZone }> = [];
  for (const def of BIOMARKER_DEFS) {
    const val = full[def.key];
    if (typeof val !== "number" || !Number.isFinite(val) || val < 0) continue;
    const zone: BiomarkerZone = inBounds(val, def.optimal)
      ? "optimal"
      : inBounds(val, def.standard)
        ? "standard"
        : "out_of_range";
    items.push({ def, value: round2(val), zone });
  }
  return items;
}

export interface WorkoutExerciseLog {
  name: string;
  sets: number;
  reps: number;
  weightKg: number;
}

export type WorkoutType = "upper" | "lower" | "full" | "cardio";

export interface WorkoutSession {
  id: string;
  user_id: string;
  date: string;
  iso_week: string;
  type: WorkoutType;
  durationMinutes: number;
  zone2Minutes: number;
  exercises: WorkoutExerciseLog[];
  tonnageKg: number;
  updated_at: string;
}

export const WORKOUT_TEMPLATE_LABELS: Record<WorkoutType, string> = {
  upper: "Upper (Forță 60–85% 1RM)",
  lower: "Lower (Forță & Stabilitate)",
  full: "Full Body (Rezistență 40%)",
  cardio: "Cardio (Zone 2 / 4×4)",
};

export const WORKOUT_DEFAULT_EXERCISES: Record<WorkoutType, WorkoutExerciseLog[]> = {
  upper: [
    { name: "Împins cu gantere / piept", sets: 3, reps: 8, weightKg: 20 },
    { name: "Ramat la cablu / ganteră", sets: 3, reps: 10, weightKg: 22 },
  ],
  lower: [
    { name: "Genuflexiuni", sets: 3, reps: 8, weightKg: 40 },
    { name: "Îndreptări românești", sets: 3, reps: 10, weightKg: 35 },
  ],
  full: [
    { name: "Flotări / Împins ușor", sets: 3, reps: 15, weightKg: 10 },
    { name: "Genuflexiuni cu greutate mică", sets: 3, reps: 15, weightKg: 15 },
  ],
  cardio: [],
};

export function calculateSessionTonnage(exercises: readonly WorkoutExerciseLog[]): number {
  let total = 0;
  for (const ex of exercises) {
    if (ex.sets > 0 && ex.reps > 0 && ex.weightKg >= 0 && Number.isFinite(ex.weightKg)) {
      total += ex.sets * ex.reps * ex.weightKg;
    }
  }
  return Math.round(total);
}

export function summarizeWeeklyWorkouts(sessions: readonly WorkoutSession[], isoWeek: string) {
  const week = sessions.filter((s) => s.iso_week === isoWeek);
  return {
    sessionsCount: week.length,
    totalTonnageKg: week.reduce((sum, s) => sum + s.tonnageKg, 0),
    totalZone2Minutes: week.reduce((sum, s) => sum + s.zone2Minutes, 0),
  };
}

export const PROTOCOL_TIMERS = [
  { id: "breath", label: "Respirație 4–6", seconds: 5 * 60 },
  { id: "nsdr", label: "NSDR", seconds: 15 * 60 },
  { id: "hiit4x4", label: "Norvegian 4×4", seconds: 4 * 60 },
  { id: "cold", label: "Duș rece 2m", seconds: 2 * 60 },
  { id: "sauna", label: "Saună 15m", seconds: 15 * 60 },
] as const;

export interface SupplementItem {
  id: string;
  tier: 1 | 2 | 3;
  name: string;
  dosage: string;
  verdict: string;
  avoid: string;
}

export const SUPPLEMENTS_LIST: readonly SupplementItem[] = [
  {
    id: "omega3",
    tier: 1,
    name: "Omega-3 (EPA + DHA)",
    dosage: "2–3 g/zi (EPA + DHA combinat)",
    verdict: "Scade trigliceridele și inflamația sistemică (hs-CRP).",
    avoid: "Forme EE slab concentrate (< 50% EPA+DHA) sau ulei oxidat.",
  },
  {
    id: "creatine",
    tier: 1,
    name: "Creatină Monohidrat",
    dosage: "3–5 g/zi zilnic",
    verdict: "Protejează masa musculară, forța și claritatea cognitivă.",
    avoid: "Forme scumpe fără dovezi superioare (HCL, lichidă).",
  },
  {
    id: "vitd",
    tier: 1,
    name: "Vitamina D3 (+ K2 MK-7)",
    dosage: "2.000–4.000 UI/zi (după analiza 25-OH-D)",
    verdict: "Susține imunitatea și densitatea osoasă.",
    avoid: "Vitamina D2 sau tablete uscate luate pe stomacul gol.",
  },
  {
    id: "magnesium",
    tier: 1,
    name: "Magneziu (Bisglicinat / Malat)",
    dosage: "200–400 mg/zi elemental",
    verdict: "Susține somnul, sensibilitatea la insulină și recuperarea.",
    avoid: "Oxid sau hidroxid (~4% absorbție).",
  },
  {
    id: "psyllium",
    tier: 1,
    name: "Fibre solubile (Psyllium)",
    dosage: "5–10 g/zi cu multă apă",
    verdict: "Scade ApoB / LDL și aplatizează curba glicemică.",
    avoid: "Administrarea fără suficientă apă.",
  },
  {
    id: "glynac",
    tier: 2,
    name: "GlyNAC (Glicină + NAC)",
    dosage: "Doar țintit, după evaluare",
    verdict: "Precursor de glutation (dovezi emergente peste 45+ ani).",
    avoid: "Utilizarea cronică fără obiectiv clar.",
  },
  {
    id: "hype",
    tier: 3,
    name: "Boostere NAD+ scumpe / „Detox”",
    dosage: "Nerecomandat",
    verdict: "Cost mare față de impactul real pe markeri clinici la om.",
    avoid: "Înlocuirea somnului, fibrelor și antrenamentului cu pastile scumpe.",
  },
];

export function parseOmega3Label(input: {
  totalOilMg: number;
  epaMg: number;
  dhaMg: number;
  form: "rTG" | "EE";
  bottlePrice?: number;
  capsulesPerBottle?: number;
}) {
  if (input.totalOilMg <= 0 || input.epaMg < 0 || input.dhaMg < 0) return null;
  const activeMg = input.epaMg + input.dhaMg;
  if (activeMg <= 0 || activeMg > input.totalOilMg) return null;
  const concentrationPct = Math.round((activeMg / input.totalOilMg) * 1000) / 10;
  const rating = concentrationPct >= 65 ? "Puternic" : concentrationPct >= 50 ? "Acceptabil" : "Slab";
  const capsulesFor2000mg = Math.ceil(2000 / activeMg);
  const monthlyCost =
    input.bottlePrice && input.capsulesPerBottle && input.bottlePrice > 0 && input.capsulesPerBottle > 0
      ? round2((input.bottlePrice / input.capsulesPerBottle) * capsulesFor2000mg * 30)
      : null;
  return {
    activeMg,
    concentrationPct,
    rating,
    capsulesFor2000mg,
    isEthylEsterWarning: input.form === "EE",
    monthlyCost,
  };
}

export function parseMagnesiumLabel(input: {
  elementalMg: number;
  form: "bisglycinate" | "citrate" | "oxide";
  bottlePrice?: number;
  capsulesPerBottle?: number;
}) {
  if (input.elementalMg <= 0) return null;
  const absorption =
    input.form === "bisglycinate" ? "Ridicată" : input.form === "citrate" ? "Moderată" : "Foarte scăzută (~4%)";
  const capsulesFor300mg = Math.ceil(300 / input.elementalMg);
  const monthlyCost =
    input.bottlePrice && input.capsulesPerBottle && input.bottlePrice > 0 && input.capsulesPerBottle > 0
      ? round2((input.bottlePrice / input.capsulesPerBottle) * capsulesFor300mg * 30)
      : null;
  return {
    absorption,
    isOxideWarning: input.form === "oxide",
    capsulesFor300mg,
    monthlyCost,
  };
}
