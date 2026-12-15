"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "@/components/ui/icons";
import { useAction } from "@/components/app/hooks";
import { useLanguage } from "@/components/app/language-provider";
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
  const { locale, currency } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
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
      ? await run((ctx) => updateSavingsGoal(ctx, editingGoal.id, payload), tr("Obiectiv actualizat.", "Goal updated."))
      : await run((ctx) => createSavingsGoal(ctx, payload), tr("Obiectiv de economisire adăugat.", "Savings goal added."));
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
      contribKind === "depunere" ? tr("Depunere înregistrată.", "Deposit recorded.") : tr("Retragere înregistrată.", "Withdrawal recorded."),
    );
    if (ok) setContribGoal(null);
  }

  return (
    <section aria-label={tr("Obiective de economisire", "Savings goals")} className="mt-6">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <SectionTitle className="mt-0 mb-0">{tr("Obiective de economisire", "Savings goals")}</SectionTitle>
        <Button size="sm" variant="secondary" icon={<AddMark size={16} />} onClick={openNewGoal}>
          {tr("Obiectiv nou", "New goal")}
        </Button>
      </div>
      <p className="mb-3 text-xs text-ink-2">
        {tr(
          "Separate strict de cheltuielile lunare — banii puși deoparte nu încarcă bugetul.",
          "Strictly separate from monthly expenses — money set aside does not count against your budget.",
        )}
      </p>

      {actualPromoSavings > 0 && (
        <Card className="mb-3 bg-sprout-soft p-3.5 text-sm text-ink">
          <span className="font-semibold">{tr("Economii reale din promoții în lună:", "Actual promo savings this month:")}</span>{" "}
          <span className="font-bold tabular">{formatRon(actualPromoSavings)}</span>
        </Card>
      )}

      {summary.active_count === 0 ? (
        <Card className="p-4">
          <p className="text-sm text-ink-2">
            {tr(
              "Niciun obiectiv activ încă. Poți urmări aici fondul de urgență, vacanța sau alte ținte ale familiei.",
              "No active goals yet. Track your emergency fund, vacation, or other household targets here.",
            )}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          <Card className="p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-ink-2">{tr("Total economisit", "Total saved")}</p>
                <p className="text-2xl font-bold tabular text-ink">{formatRon(summary.total_saved)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-ink-2">{tr("Țintă cumulată:", "Combined target:")} {formatRon(summary.total_target)}</p>
                {summary.period_net !== 0 && (
                  <p className={`text-xs font-medium tabular ${summary.period_net > 0 ? "text-info" : "text-warn"}`}>
                    {summary.period_net > 0 ? `+${formatRon(summary.period_net)}` : formatRon(summary.period_net)} {tr("în lună", "this month")}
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
                          {tr("Atins", "Reached")}
                        </span>
                      )}
                      {overdue && (
                        <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">
                          {tr("Termen depășit", "Past deadline")}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-2 tabular">
                      {formatRon(saved)} {tr("din", "of")} {formatRon(goal.target_amount)} ({pct}%)
                      {!completed && ` · ${tr("mai lipsesc", "remaining")} ${formatRon(remaining)}`}
                    </p>
                    {goal.deadline && (
                      <p className="text-xs text-ink-2">{tr("Termen:", "Deadline:")} {formatShortDate(goal.deadline)}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <IconButton label={tr(`Editează ${goal.name}`, `Edit ${goal.name}`)} onClick={() => openEditGoal(goal)}>
                      <Pencil size={16} />
                    </IconButton>
                    <IconButton label={tr(`Șterge ${goal.name}`, `Delete ${goal.name}`)} onClick={() => setConfirmDelete(goal)}>
                      <Trash2 size={16} />
                    </IconButton>
                  </div>
                </div>

                <div className="mt-3">
                  <BudgetBar pct={pct} label={tr(`${goal.name}: ${pct}% economisit`, `${goal.name}: ${pct}% saved`)} />
                </div>

                <div className="mt-3 flex gap-2">
                  <Button variant="secondary" className="min-h-11 px-3 text-sm" onClick={() => openContribution(goal, "depunere")}>
                    {tr("+ Depune", "+ Deposit")}
                  </Button>
                  <Button variant="ghost" className="min-h-11 px-3 text-sm" onClick={() => openContribution(goal, "retragere")} disabled={saved <= 0}>
                    {tr("− Retrage", "− Withdraw")}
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
        title={editingGoal ? tr("Editează obiectivul", "Edit goal") : tr("Obiectiv nou de economisire", "New savings goal")}
        footer={
          <Button block disabled={!goalValid || busy} onClick={saveGoal}>
            {tr("Salvează", "Save")}
          </Button>
        }
      >
        <div className="space-y-4">
          <LabeledInput
            label={tr("Nume obiectiv", "Goal name")}
            value={goalName}
            onChange={(e) => setGoalName(e.target.value)}
            placeholder={tr("ex. Fond de urgență, Vacanță", "e.g. Emergency fund, Vacation")}
            maxLength={80}
            autoFocus
          />
          <LabeledInput
            label={tr(`Sumă țintă (${currency})`, `Target amount (${currency})`)}
            inputMode="decimal"
            value={goalTarget}
            onChange={(e) => setGoalTarget(e.target.value)}
            placeholder={tr("ex. 3000", "e.g. 3000")}
          />
          <LabeledInput
            label={tr("Termen (opțional)", "Deadline (optional)")}
            type="date"
            value={goalDeadline}
            onChange={(e) => setGoalDeadline(e.target.value)}
          />
        </div>
      </Sheet>

      <Sheet
        open={contribGoal !== null}
        onClose={() => setContribGoal(null)}
        title={contribGoal ? `${contribGoal.name} · ${contribKind === "depunere" ? tr("Depunere", "Deposit") : tr("Retragere", "Withdrawal")}` : tr("Mișcare economii", "Savings transaction")}
        footer={
          <Button block disabled={!contribValid || busy} onClick={saveContribution}>
            {tr("Confirmă", "Confirm")}
          </Button>
        }
      >
        <div className="space-y-4">
          <Segmented
            label={tr("Tip mișcare", "Transaction type")}
            value={contribKind}
            onChange={setContribKind}
            options={[
              { value: "depunere", label: tr("Depunere", "Deposit") },
              { value: "retragere", label: tr("Retragere", "Withdrawal") },
            ]}
          />
          <LabeledInput
            label={tr(`Sumă (${currency})`, `Amount (${currency})`)}
            inputMode="decimal"
            value={contribAmount}
            onChange={(e) => setContribAmount(e.target.value)}
            placeholder={tr("ex. 250", "e.g. 250")}
            autoFocus
          />
          <LabeledInput
            label={tr("Notă (opțional)", "Note (optional)")}
            value={contribNote}
            onChange={(e) => setContribNote(e.target.value)}
            placeholder={tr("ex. Din salariu / economii lunare", "e.g. From salary / monthly savings")}
            maxLength={200}
          />
        </div>
      </Sheet>

      <ConfirmSheet
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title={tr("Ștergi obiectivul?", "Delete goal?")}
        message={
          locale === "en" ? (
            <>The goal “{confirmDelete?.name}” will be removed from this household.</>
          ) : (
            <>Obiectivul „{confirmDelete?.name}” va fi șters din această gospodărie.</>
          )
        }
        confirmLabel={tr("Șterge", "Delete")}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const ok = await run((ctx) => deleteSavingsGoal(ctx, confirmDelete.id), tr("Obiectiv șters.", "Goal deleted."));
          if (ok) setConfirmDelete(null);
        }}
      />
    </section>
  );
}
