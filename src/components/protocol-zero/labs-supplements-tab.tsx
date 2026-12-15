"use client";

import { useState } from "react";
import { useLanguage } from "@/components/app/language-provider";
import { useLiveQuery } from "dexie-react-hooks";
import { Button } from "@/components/ui/button";
import { LabeledInput, LabeledSelect } from "@/components/ui/fields";
import { Badge, Card, Chip } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { Download, Plus, Trash2 } from "@/components/ui/icons";
import { protocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import {
  BIOMARKER_DEFS,
  SUPPLEMENTS_LIST,
  evaluateLabPanel,
  parseMagnesiumLabel,
  parseOmega3Label,
  type LabValues,
} from "@/lib/protocol-zero/health";

const ZONE_TONE = {
  optimal: "info",
  standard: "warn",
  out_of_range: "accent",
} as const;

export function LabsAndSupplementsTab({ userId, today }: { userId: string; today: string }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const biomarkerLabels: Record<string, string> = { fastingGlucose: "Fasting glucose", fastingInsulin: "Fasting insulin", homaIr: "HOMA-IR (calculated)", hba1c: "HbA1c", triglycerides: "Triglycerides", hdl: "HDL cholesterol", tgHdlRatio: "TG / HDL ratio (calculated)", apoB: "ApoB", lpA: "Lipoprotein(a)", hsCrp: "hs-CRP (inflammation)", neutrophils: "Neutrophils", lymphocytes: "Lymphocytes", nlr: "NLR (calculated)", homocysteine: "Homocysteine", ferritin: "Ferritin", ggt: "GGT", alt: "ALT", uricAcid: "Uric acid", vitaminD: "25-OH Vitamin D" };
  const supplementCopy: Record<string, { name: string; dosage: string; verdict: string; avoid: string }> = {
    omega3: { name: "Omega-3 (EPA + DHA)", dosage: "2–3 g/day (combined EPA + DHA)", verdict: "May lower triglycerides and systemic inflammation (hs-CRP).", avoid: "Low-concentration EE forms (<50% EPA+DHA) or oxidized oil." },
    creatine: { name: "Creatine monohydrate", dosage: "3–5 g daily", verdict: "Supports muscle mass, strength and cognitive function.", avoid: "Expensive forms without evidence of superiority (HCL, liquid)." },
    vitd: { name: "Vitamin D3 (+ K2 MK-7)", dosage: "2,000–4,000 IU/day (guided by 25-OH-D testing)", verdict: "Supports immune function and bone density.", avoid: "Vitamin D2 or dry tablets taken on an empty stomach." },
    magnesium: { name: "Magnesium (bisglycinate / malate)", dosage: "200–400 mg/day elemental", verdict: "Supports sleep, insulin sensitivity and recovery.", avoid: "Oxide or hydroxide (~4% absorption)." },
    psyllium: { name: "Soluble fibre (psyllium)", dosage: "5–10 g/day with plenty of water", verdict: "May lower ApoB / LDL and flatten the glucose curve.", avoid: "Taking it without enough water." },
    glynac: { name: "GlyNAC (glycine + NAC)", dosage: "Targeted use only, after evaluation", verdict: "Glutathione precursor (emerging evidence in adults over 45).", avoid: "Long-term use without a clear objective." },
    hype: { name: "Expensive NAD+ boosters / ‘detox’ products", dosage: "Not recommended", verdict: "High cost relative to demonstrated effects on human clinical markers.", avoid: "Replacing sleep, fibre and exercise with expensive pills." },
  };
  const toast = useToast();
  const db = protocolZeroDatabase();
  const panels = useLiveQuery(
    () => db.labPanels.where("[user_id+date]").between([userId, ""], [userId, "\uffff"]).reverse().sortBy("date"),
    [userId],
    [],
  );

  const [panelOpen, setPanelOpen] = useState(false);
  const [panelDate, setPanelDate] = useState(today);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [tierFilter, setTierFilter] = useState<0 | 1 | 2 | 3>(0);

  // Calculator etichetă Omega-3 & Magneziu
  const [omTotal, setOmTotal] = useState("1000");
  const [omEpa, setOmEpa] = useState("400");
  const [omDha, setOmDha] = useState("300");
  const [omForm, setOmForm] = useState<"rTG" | "EE">("rTG");
  const [omPrice, setOmPrice] = useState("120");
  const [omCaps, setOmCaps] = useState("90");

  const [magMg, setMagMg] = useState("100");
  const [magForm, setMagForm] = useState<"bisglycinate" | "citrate" | "oxide">("bisglycinate");

  async function savePanel() {
    const parsed: LabValues = {};
    for (const def of BIOMARKER_DEFS) {
      if (def.derived) continue;
      const raw = draftValues[def.key]?.trim();
      if (!raw) continue;
      const num = Number(raw.replace(",", "."));
      if (Number.isFinite(num) && num >= 0) {
        (parsed as Record<string, number>)[def.key] = num;
      }
    }
    if (Object.keys(parsed).length === 0) {
      toast(tr("Introdu cel puțin o valoare.", "Enter at least one value."), { tone: "error" });
      return;
    }
    await db.labPanels.add({
      id: crypto.randomUUID(),
      user_id: userId,
      date: panelDate || today,
      values: parsed,
      updated_at: new Date().toISOString(),
    });
    setDraftValues({});
    setPanelOpen(false);
    toast(tr("Buletinul de analize a fost salvat local.", "Lab panel saved locally."));
  }

  const latest = panels[0];
  const previous = panels[1];
  const evaluated = latest ? evaluateLabPanel(latest.values) : [];
  const prevMap = new Map(previous ? evaluateLabPanel(previous.values).map((e) => [e.def.key, e.value]) : []);
  const omegaResult = parseOmega3Label({
    totalOilMg: Number(omTotal) || 0,
    epaMg: Number(omEpa) || 0,
    dhaMg: Number(omDha) || 0,
    form: omForm,
    bottlePrice: Number(omPrice) || undefined,
    capsulesPerBottle: Number(omCaps) || undefined,
  });
  const magResult = parseMagnesiumLabel({
    elementalMg: Number(magMg) || 0,
    form: magForm,
  });

  const filteredSupplements = SUPPLEMENTS_LIST.filter((s) => tierFilter === 0 || s.tier === tierFilter);

  return (
    <div className="space-y-5">
      <section aria-label={tr("Analize și biomarkeri", "Labs and biomarkers")} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">{tr("Analize & Biomarkeri (19 markeri)", "Labs & Biomarkers (19 markers)")}</h2>
            <p className="text-xs text-ink-2">{tr("Calcul automat HOMA-IR, TG/HDL și NLR. Scop educațional, nu diagnostic.", "Automatic HOMA-IR, TG/HDL and NLR calculations. Educational purposes only, not a diagnosis.")}</p>
          </div>
          <div className="flex gap-2">
            {latest && (
              <Button size="sm" variant="secondary" icon={<Download size={15} />} onClick={() => window.print()}>
                Print / PDF
              </Button>
            )}
            <Button size="sm" icon={<Plus size={15} />} onClick={() => { setPanelDate(today); setPanelOpen(true); }}>
              {tr("Adaugă analize", "Add lab results")}
            </Button>
          </div>
        </div>

        {latest ? (
          <Card className="divide-y divide-line/70">
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <span className="text-xs font-semibold text-ink-2">{tr("Ultimul buletin", "Latest panel")}: {latest.date}</span>
              <button
                type="button"
                aria-label={tr("Șterge buletinul", "Delete lab panel")}
                onClick={() => void db.labPanels.delete(latest.id)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-error"
              >
                <Trash2 size={15} />
              </button>
            </div>
            {evaluated.map(({ def, value, zone }) => {
              const prevVal = prevMap.get(def.key);
              const delta = prevVal != null ? Math.round((value - prevVal) * 100) / 100 : null;
              return (
              <div key={def.key} className="space-y-1.5 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">{locale === "en" ? biomarkerLabels[def.key] ?? def.label : def.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-ink tabular-nums">{value} {def.unit}</span>
                    {delta != null && delta !== 0 && (
                      <span className="text-xs text-ink-2 tabular-nums">({delta > 0 ? `+${delta}` : delta})</span>
                    )}
                    <Badge tone={ZONE_TONE[zone]}>{zone === "optimal" ? tr("Optim", "Optimal") : zone === "standard" ? "Standard" : tr("În afara intervalului", "Out of range")}</Badge>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                  <div
                    className={`h-full rounded-full ${zone === "optimal" ? "bg-info" : zone === "standard" ? "bg-warn" : "bg-accent"}`}
                    style={{ width: `${Math.min(100, Math.max(8, (value / def.displayMax) * 100))}%` }}
                  />
                </div>
              </div>
              );
            })}
          </Card>
        ) : (
          <Card className="p-4 text-sm text-ink-2">
            {tr("Niciun buletin salvat încă. Adaugă valorile analizelor pentru calculul automat al HOMA-IR, TG/HDL și NLR.", "No lab panel saved yet. Add your results for automatic HOMA-IR, TG/HDL and NLR calculations.")}
          </Card>
        )}
      </section>

      <section aria-label={tr("Suplimente și calculatoare", "Supplements and calculators")} className="space-y-3">
        <h2 className="text-base font-semibold text-ink">{tr("Suplimente (Filtru dovezi 1–3)", "Supplements (evidence filter 1–3)")}</h2>
        <div className="flex flex-wrap gap-2">
          <Chip active={tierFilter === 0} onClick={() => setTierFilter(0)}>{tr("Toate", "All")}</Chip>
          <Chip active={tierFilter === 1} onClick={() => setTierFilter(1)}>{tr("Nivel 1 (Bază)", "Tier 1 (Foundation)")}</Chip>
          <Chip active={tierFilter === 2} onClick={() => setTierFilter(2)}>{tr("Nivel 2 (Țintit)", "Tier 2 (Targeted)")}</Chip>
          <Chip active={tierFilter === 3} onClick={() => setTierFilter(3)}>{tr("Nivel 3 (Evită)", "Tier 3 (Avoid)")}</Chip>
        </div>
        <div className="space-y-2">
          {filteredSupplements.map((s) => (
            <Card key={s.id} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{locale === "en" ? supplementCopy[s.id]?.name ?? s.name : s.name}</p>
                <Badge tone={s.tier === 1 ? "info" : s.tier === 2 ? "warn" : "accent"}>{tr("Nivel", "Tier")} {s.tier}</Badge>
              </div>
              <p className="mt-1 text-xs font-medium text-brand">{locale === "en" ? supplementCopy[s.id]?.dosage ?? s.dosage : s.dosage}</p>
              <p className="mt-1 text-xs text-ink-2">{locale === "en" ? supplementCopy[s.id]?.verdict ?? s.verdict : s.verdict}</p>
              <p className="mt-1 text-xs text-ink-3">{tr("Evită", "Avoid")}: {locale === "en" ? supplementCopy[s.id]?.avoid ?? s.avoid : s.avoid}</p>
            </Card>
          ))}
        </div>

        <Card className="space-y-3 p-4">
          <h3 className="text-sm font-semibold text-ink">{tr("Calculator etichetă Omega-3 (țintă 2.000 mg EPA+DHA)", "Omega-3 label calculator (target: 2,000 mg EPA+DHA)")}</h3>
          <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
            <LabeledInput label={tr("Ulei/caps (mg)", "Oil per capsule (mg)")} type="number" value={omTotal} onChange={(e) => setOmTotal(e.target.value)} />
            <LabeledInput label="EPA (mg)" type="number" value={omEpa} onChange={(e) => setOmEpa(e.target.value)} />
            <LabeledInput label="DHA (mg)" type="number" value={omDha} onChange={(e) => setOmDha(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
            <LabeledSelect label={tr("Formă", "Form")} value={omForm} onChange={(e) => setOmForm(e.target.value as "rTG" | "EE")}>
              <option value="rTG">rTG / TG</option>
              <option value="EE">EE (esteri etilici)</option>
            </LabeledSelect>
            <LabeledInput label={tr("Preț (RON)", "Price (RON)")} type="number" value={omPrice} onChange={(e) => setOmPrice(e.target.value)} />
            <LabeledInput label={tr("Caps./cutie", "Capsules/bottle")} type="number" value={omCaps} onChange={(e) => setOmCaps(e.target.value)} />
          </div>
          {omegaResult && (
            <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-ink">
              {tr("Concentrație:", "Concentration:")} <strong>{omegaResult.concentrationPct}% ({locale === "en" ? ({ Puternic: "Strong", Acceptabil: "Acceptable", Slab: "Weak" } as Record<string, string>)[omegaResult.rating] ?? omegaResult.rating : omegaResult.rating})</strong> · {tr("Necesar:", "Required:")} <strong>{omegaResult.capsulesFor2000mg} {tr("caps./zi", "capsules/day")}</strong>
              {omegaResult.monthlyCost != null && <> · {tr("Cost lunar:", "Monthly cost:")} <strong>{omegaResult.monthlyCost} RON</strong></>}
              {omegaResult.isEthylEsterWarning && <span className="mt-1 block text-warn">{tr("Atenție: forma EE se absoarbe mai slab fără o masă bogată în grăsimi.", "Note: the EE form is absorbed less effectively without a high-fat meal.")}</span>}
            </p>
          )}
        </Card>

        <Card className="space-y-3 p-4">
          <h3 className="text-sm font-semibold text-ink">{tr("Calculator Magneziu (țintă 300 mg elemental)", "Magnesium calculator (target: 300 mg elemental magnesium)")}</h3>
          <div className="grid grid-cols-2 gap-2">
            <LabeledInput label={tr("Magneziu/caps (mg)", "Magnesium per capsule (mg)")} type="number" value={magMg} onChange={(e) => setMagMg(e.target.value)} />
            <LabeledSelect label={tr("Formă", "Form")} value={magForm} onChange={(e) => setMagForm(e.target.value as "bisglycinate" | "citrate" | "oxide")}>
              <option value="bisglycinate">Bisglicinat / Malat</option>
              <option value="citrate">Citrat</option>
              <option value="oxide">Oxid</option>
            </LabeledSelect>
          </div>
          {magResult && (
            <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-ink">
              {tr("Absorbție:", "Absorption:")} <strong>{locale === "en" ? ({ Ridicată: "High", Moderată: "Moderate", "Foarte scăzută (~4%)": "Very low (~4%)" } as Record<string, string>)[magResult.absorption] ?? magResult.absorption : magResult.absorption}</strong> · {tr("Necesar:", "Required:")} <strong>{magResult.capsulesFor300mg} {tr("caps./zi", "capsules/day")}</strong>
              {magResult.isOxideWarning && <span className="mt-1 block text-accent">{tr("Evită oxidul de magneziu (~4% absorbție).", "Avoid magnesium oxide (~4% absorption).") }</span>}
            </p>
          )}
        </Card>
      </section>

      <Sheet
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        title={tr("Adaugă analize", "Add lab results")}
        description={tr("Unități convenționale (mg/dL, U/L, ng/mL). Rămân strict pe acest telefon.", "Conventional units (mg/dL, U/L, ng/mL). Stored only on this phone.")}
        footer={<Button block onClick={() => void savePanel()}>{tr("Salvează buletinul", "Save lab panel")}</Button>}
      >
        <div className="space-y-3">
          <LabeledInput label={tr("Data recoltării", "Collection date")} type="date" value={panelDate} onChange={(e) => setPanelDate(e.target.value)} />
          <div className="grid grid-cols-2 gap-2.5">
            {BIOMARKER_DEFS.filter((d) => !d.derived).map((def) => (
              <LabeledInput
                key={def.key}
                label={`${def.label} (${def.unit})`}
                inputMode="decimal"
                placeholder="—"
                value={draftValues[def.key] ?? ""}
                onChange={(e) => setDraftValues((prev) => ({ ...prev, [def.key]: e.target.value }))}
              />
            ))}
          </div>
        </div>
      </Sheet>
    </div>
  );
}
