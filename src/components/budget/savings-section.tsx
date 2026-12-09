"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "@/components/ui/icons";
import { useAction } from "@/components/app/hooks";
import { AddMark, Button, IconButton } from "@/components/ui/button";
import { LabeledInput, Segmented } from "@/components/ui/fields";
import { BudgetBar, Card, SectionTitle } from "@/components/ui/misc";
import { ConfirmSheet, Sheet } from "@/components/ui/sheet";
import { formatShortDate, type Period } from "@/lib/domain/dates";
import { formatRon, parseMoney } from "@/lib/domain/money";
import { householdSavingsSummary, isGoalOverdue } from "@/lib/domain/savings";
import type { ISODate, SavingsContribution, SavingsContributionKind, SavingsGoal } from "@/lib/domain/types";
import {
  createSavingsGoal,
  deleteSavingsGoal,
  recordSavingsContribution,
  updateSavingsGoal,
} from "@/lib/services/savings";

interface SavingsSectionProps {
  goals: SavingsGoal[];
  contributions: SavingsContribution[];
  period: Period;
  today: ISODate;
  actualPromoSavings?: number;
}

export function SavingsSection({
  goals,
  contributions,
  period,
  today,
  actualPromoSavings = 0,
}: SavingsSectionProps) {
  const { run, busy } = useAction();
  const summary = householdSavingsSummary(goals, contributions, period);

  const [goalSheetOpen, setGoalSheetOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [goalName, setGoalName] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalDeadline, setGoalDeadline] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<SavingsGoal | null>(null);

  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [contribKind, setContribKind] = useState<SavingsContributionKind>("depunere");
  const [contribAmount, setContribAmount] = useState("");
  const [contribNote, setContribNote] = useState("");

  function openNewGoal() {
    setEditingGoal(null);
    setGoalName("");
    setGoalTarget("");
    setGoalDeadline("");
    setGoalSheetOpen(true);
  }

  function openEditGoal(goal: SavingsGoal) {
    setEditingGoal(goal);
    setGoalName(goal.name);
    setGoalTarget(String(goal.target_amount));
    setGoalDeadline(goal.deadline ?? "");
    setGoalSheetOpen(true);
  }

  function openContribution(goal: SavingsGoal, kind: SavingsContributionKind) {
    setContribGoal(goal);
    setContribKind(kind);
    setContribAmount("");
    setContribNote("");
  }

  const parsedTarget = parseMoney(goalTarget);
  const goalValid = goalName.trim().length > 0 && parsedTarget != null && parsedTarget > 0;
  const parsedContrib = parseMoney(contribAmount);
  const contribValid = contribGoal != null && parsedContrib != null && parsedContrib > 0;

  async function saveGoal() {
    if (!goalValid || parsedTarget == null) return;
    const payload = {
      name: goalName.trim(),
      target_amount: parsedTarget,
      deadline: goalDeadline.trim() || null,
    };
    const ok = editingGoal
      ? await run((ctx) => updateSavingsGoal(ctx, editingGoal.id, payload), "Obiectiv actualizat.")
      : await run((ctx) => createSavingsGoal(ctx, payload), "Obiectiv de economisire adăugat.");
    if (ok) setGoalSheetOpen(false);
  }

  async function saveContribution() {
    if (!contribValid || !contribGoal || parsedContrib == null) return;
    const ok = await run(
      (ctx) =>
        recordSavingsContribution(ctx, {
          goal_id: contribGoal.id,
          kind: contribKind,
          amount: parsedContrib,
          contributed_on: today,
          note: contribNote.trim() || null,
        }),
      contribKind === "depunere" ? "Depunere înregistrată." : "Retragere înregistrată.",
    );
    if (ok) setContribGoal(null);
  }

  return (
    <section aria-label="Obiective de economisire" className="mt-6">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <SectionTitle className="mt-0 mb-0">Obiective de economisire</SectionTitle>
        <Button size="sm" variant="secondary" icon={<AddMark size={16} />} onClick={openNewGoal}>
          Obiectiv nou
        </Button>
      </div>
      <p className="mb-3 text-xs text-ink-2">
        Separate strict de cheltuielile lunare — banii puși deoparte nu încarcă bugetul.
      </p>

      {actualPromoSavings > 0 && (
        <Card className="mb-3 bg-sprout-soft p-3.5 text-sm text-ink">
          <span className="font-semibold">Economii reale din promoții în lună:</span>{" "}
          <span className="font-bold tabular">{formatRon(actualPromoSavings)}</span>
        </Card>
      )}

      {summary.active_count === 0 ? (
        <Card className="p-4">
          <p className="text-sm text-ink-2">
            Niciun obiectiv activ încă. Poți urmări aici fondul de urgență, vacanța sau alte ținte ale familiei.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          <Card className="p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-ink-2">Total economisit</p>
                <p className="text-2xl font-bold tabular text-ink">{formatRon(summary.total_saved)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-ink-2">Țintă cumulată: {formatRon(summary.total_target)}</p>
                {summary.period_net !== 0 && (
                  <p className={`text-xs font-medium tabular ${summary.period_net > 0 ? "text-info" : "text-warn"}`}>
                    {summary.period_net > 0 ? `+${formatRon(summary.period_net)}` : formatRon(summary.period_net)} în lună
                  </p>
                )}
              </div>
            </div>
          </Card>

          {summary.goals.map(({ goal, saved, remaining, pct, completed }) => {
            const overdue = isGoalOverdue(goal, saved, today);
            return (
              <Card key={goal.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-ink">{goal.name}</h3>
                      {completed && (
                        <span className="rounded-full bg-sprout-soft px-2 py-0.5 text-[11px] font-semibold text-on-primary-container">
                          Atins
                        </span>
                      )}
                      {overdue && (
                        <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">
                          Termen depășit
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-2 tabular">
                      {formatRon(saved)} din {formatRon(goal.target_amount)} ({pct}%)
                      {!completed && ` · mai lipsesc ${formatRon(remaining)}`}
                    </p>
                    {goal.deadline && (
                      <p className="text-xs text-ink-2">Termen: {formatShortDate(goal.deadline)}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <IconButton label={`Editează ${goal.name}`} onClick={() => openEditGoal(goal)}>
                      <Pencil size={16} />
                    </IconButton>
                    <IconButton label={`Șterge ${goal.name}`} onClick={() => setConfirmDelete(goal)}>
                      <Trash2 size={16} />
                    </IconButton>
                  </div>
                </div>

                <div className="mt-3">
                  <BudgetBar pct={pct} label={`${goal.name}: ${pct}% economisit`} />
                </div>

                <div className="mt-3 flex gap-2">
                  <Button variant="secondary" className="min-h-11 px-3 text-sm" onClick={() => openContribution(goal, "depunere")}>
                    + Depune
                  </Button>
                  <Button variant="ghost" className="min-h-11 px-3 text-sm" onClick={() => openContribution(goal, "retragere")} disabled={saved <= 0}>
                    − Retrage
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Sheet
        open={goalSheetOpen}
        onClose={() => setGoalSheetOpen(false)}
        title={editingGoal ? "Editează obiectivul" : "Obiectiv nou de economisire"}
        footer={
          <Button block disabled={!goalValid || busy} onClick={saveGoal}>
            Salvează
          </Button>
        }
      >
        <div className="space-y-4">
          <LabeledInput
            label="Nume obiectiv"
            value={goalName}
            onChange={(e) => setGoalName(e.target.value)}
            placeholder="ex. Fond de urgență, Vacanță"
            maxLength={80}
            autoFocus
          />
          <LabeledInput
            label="Sumă țintă (RON)"
            inputMode="decimal"
            value={goalTarget}
            onChange={(e) => setGoalTarget(e.target.value)}
            placeholder="ex. 3000"
          />
          <LabeledInput
            label="Termen (opțional)"
            type="date"
            value={goalDeadline}
            onChange={(e) => setGoalDeadline(e.target.value)}
          />
        </div>
      </Sheet>

      <Sheet
        open={contribGoal !== null}
        onClose={() => setContribGoal(null)}
        title={contribGoal ? `${contribGoal.name} · ${contribKind === "depunere" ? "Depunere" : "Retragere"}` : "Mișcare economii"}
        footer={
          <Button block disabled={!contribValid || busy} onClick={saveContribution}>
            Confirmă
          </Button>
        }
      >
        <div className="space-y-4">
          <Segmented
            label="Tip mișcare"
            value={contribKind}
            onChange={setContribKind}
            options={[
              { value: "depunere", label: "Depunere" },
              { value: "retragere", label: "Retragere" },
            ]}
          />
          <LabeledInput
            label="Sumă (RON)"
            inputMode="decimal"
            value={contribAmount}
            onChange={(e) => setContribAmount(e.target.value)}
            placeholder="ex. 250"
            autoFocus
          />
          <LabeledInput
            label="Notă (opțional)"
            value={contribNote}
            onChange={(e) => setContribNote(e.target.value)}
            placeholder="ex. Din salariu / economii lunare"
            maxLength={200}
          />
        </div>
      </Sheet>

      <ConfirmSheet
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title="Ștergi obiectivul?"
        message={<>Obiectivul „{confirmDelete?.name}” va fi șters din această gospodărie.</>}
        confirmLabel="Șterge"
        onConfirm={async () => {
          if (!confirmDelete) return;
          const ok = await run((ctx) => deleteSavingsGoal(ctx, confirmDelete.id), "Obiectiv șters.");
          if (ok) setConfirmDelete(null);
        }}
      />
    </section>
  );
}
