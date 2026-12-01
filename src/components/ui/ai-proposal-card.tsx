"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/misc";
import { AI_CONFIDENCE_LABELS, type AiConfidence, type AiProposal } from "@/lib/domain/ai-governance";

const TONE: Record<AiConfidence, "brand" | "warn" | "accent"> = {
  ridicata: "brand",
  medie: "warn",
  scazuta: "accent",
};

interface AIProposalCardProps<T> {
  proposal: AiProposal<T>;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
  children?: ReactNode;
}

export function AIProposalCard<T>({
  proposal,
  confirmLabel = "Confirmă și aplică",
  cancelLabel = "Renunță",
  busy = false,
  onConfirm,
  onCancel,
  children,
}: AIProposalCardProps<T>) {
  return (
    <Card className="space-y-3 p-4" aria-label={proposal.title}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-ink">{proposal.title}</h3>
        <Badge tone={TONE[proposal.confidence]}>{AI_CONFIDENCE_LABELS[proposal.confidence]}</Badge>
      </div>

      <p className="text-sm text-ink-2">{proposal.summary}</p>

      {children}

      {proposal.sources.length > 0 && (
        <div className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-ink-2">
          <p className="font-semibold text-ink">Date folosite:</p>
          <ul className="mt-1 list-disc pl-4 space-y-0.5">
            {proposal.sources.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {(proposal.uncertainty_note || proposal.possible_errors.length > 0) && (
        <div className="rounded-xl bg-warn-soft px-3 py-2 text-xs text-ink">
          {proposal.uncertainty_note && <p className="font-medium">{proposal.uncertainty_note}</p>}
          {proposal.possible_errors.length > 0 && (
            <ul className="mt-1 list-disc pl-4 space-y-0.5 text-ink-2">
              {proposal.possible_errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        <Button block onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
        )}
      </div>
    </Card>
  );
}
