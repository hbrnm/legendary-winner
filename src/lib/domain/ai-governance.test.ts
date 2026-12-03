import { describe, expect, it } from "vitest";
import { AI_CONFIDENCE_LABELS, createAiProposal } from "./ai-governance";

describe("ai-governance", () => {
  it("impune confirmare obligatorie și filtrează sursele/erorile goale", () => {
    const proposal = createAiProposal({
      title: "Propunere meniu",
      summary: "14 mese pentru 7 zile",
      sources: ["Cămară", "  ", "Alergeni familie"],
      confidence: "medie",
      possible_errors: ["Gramajele pot varia", ""],
      data: { count: 14 },
    });

    expect(proposal.requires_confirmation).toBe(true);
    expect(proposal.sources).toEqual(["Cămară", "Alergeni familie"]);
    expect(proposal.possible_errors).toEqual(["Gramajele pot varia"]);
    expect(AI_CONFIDENCE_LABELS[proposal.confidence]).toBe("Încredere medie");
  });
});
