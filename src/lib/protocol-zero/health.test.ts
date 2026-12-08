import { describe, expect, it } from "vitest";
import {
  BIOMARKER_DEFS,
  calculateHomaIr,
  calculateNlr,
  calculateSessionTonnage,
  calculateTgHdlRatio,
  evaluateLabPanel,
  parseMagnesiumLabel,
  parseOmega3Label,
} from "./health";

describe("protocol-zero health calculators", () => {
  it("computes HOMA-IR, TG/HDL, NLR and evaluates 19 biomarkers", () => {
    expect(BIOMARKER_DEFS).toHaveLength(19);
    expect(calculateHomaIr(85, 5)).toBe(1.05);
    expect(calculateTgHdlRatio(75, 60)).toBe(1.25);
    expect(calculateNlr(55, 35)).toBe(1.57);

    const evaluated = evaluateLabPanel({
      fastingGlucose: 85,
      fastingInsulin: 5,
      triglycerides: 75,
      hdl: 60,
      neutrophils: 55,
      lymphocytes: 35,
      hsCrp: 0.6,
    });
    expect(evaluated.find((x) => x.def.key === "homaIr")?.zone).toBe("optimal");
    expect(evaluated.find((x) => x.def.key === "tgHdlRatio")?.zone).toBe("optimal");
    expect(evaluated.find((x) => x.def.key === "nlr")?.zone).toBe("optimal");
  });

  it("calculates workout tonnage and supplement label economics", () => {
    expect(calculateSessionTonnage([{ name: "Genuflexiuni", sets: 3, reps: 10, weightKg: 40 }])).toBe(1200);

    const omega = parseOmega3Label({ totalOilMg: 1000, epaMg: 400, dhaMg: 300, form: "rTG", bottlePrice: 120, capsulesPerBottle: 90 });
    expect(omega?.rating).toBe("Puternic");
    expect(omega?.capsulesFor2000mg).toBe(3);
    expect(omega?.monthlyCost).toBe(120);

    const mag = parseMagnesiumLabel({ elementalMg: 100, form: "oxide" });
    expect(mag?.isOxideWarning).toBe(true);
    expect(mag?.capsulesFor300mg).toBe(3);
  });
});
