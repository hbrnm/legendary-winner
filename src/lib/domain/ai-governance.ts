export type AiConfidence = "ridicata" | "medie" | "scazuta";

/**
 * Contract unitar pentru toate propunerile automate / AI din Cămara:
 * explică sursele, încrederea, posibilele erori și cere confirmare explicită.
 */
export interface AiProposal<T> {
  title: string;
  summary: string;
  sources: string[];
  confidence: AiConfidence;
  uncertainty_note?: string | null;
  possible_errors: string[];
  requires_confirmation: true;
  data: T;
}

export const AI_CONFIDENCE_LABELS: Record<AiConfidence, string> = {
  ridicata: "Încredere ridicată",
  medie: "Încredere medie",
  scazuta: "Încredere scăzută",
};

export function createAiProposal<T>(input: Omit<AiProposal<T>, "requires_confirmation">): AiProposal<T> {
  return {
    ...input,
    sources: input.sources.filter((s) => s.trim().length > 0),
    possible_errors: input.possible_errors.filter((e) => e.trim().length > 0),
    requires_confirmation: true,
  };
}
