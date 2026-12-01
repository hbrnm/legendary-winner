import { inPeriod, type Period } from "./dates";
import { roundMoney, sumMoney } from "./money";
import type { ISODate, SavingsContribution, SavingsGoal } from "./types";

export interface GoalProgress {
  goal: SavingsGoal;
  saved: number;
  remaining: number;
  pct: number;
  completed: boolean;
  /** Depuneri nete în luna/perioada curentă, dacă a fost furnizată. */
  period_net: number;
  /** Contribuții active (neșterse), sortate descrescător după dată. */
  contributions: SavingsContribution[];
}

export interface HouseholdSavingsSummary {
  total_saved: number;
  total_target: number;
  period_net: number;
  active_count: number;
  completed_count: number;
  goals: GoalProgress[];
}

/**
 * Calculează progresul unui obiectiv de economisire strict din contribuțiile lui.
 * Nu citește și nu afectează cheltuielile sau bugetele lunare.
 */
export function goalProgress(
  goal: SavingsGoal,
  contributions: SavingsContribution[],
  period?: Period,
): GoalProgress {
  const live = (contributions ?? [])
    .filter((c) => !c.deleted_at && c.goal_id === goal.id)
    .sort((a, b) => b.contributed_on.localeCompare(a.contributed_on) || b.updated_at.localeCompare(a.updated_at));

  const signed = (c: SavingsContribution) => (c.kind === "retragere" ? -Math.abs(c.amount) : Math.abs(c.amount));
  const saved = roundMoney(Math.max(0, sumMoney(live.map(signed))));
  const remaining = roundMoney(Math.max(0, goal.target_amount - saved));
  const pct = goal.target_amount > 0 ? Math.min(100, Math.round((saved / goal.target_amount) * 100)) : 0;
  const period_net = period
    ? roundMoney(sumMoney(live.filter((c) => inPeriod(c.contributed_on, period)).map(signed)))
    : 0;

  return {
    goal,
    saved,
    remaining,
    pct,
    completed: saved >= goal.target_amount && goal.target_amount > 0,
    period_net,
    contributions: live,
  };
}

/**
 * Rezumatul obiectivelor de economisire ale gospodăriei.
 */
export function householdSavingsSummary(
  goals: SavingsGoal[],
  contributions: SavingsContribution[],
  period?: Period,
): HouseholdSavingsSummary {
  const activeGoals = (goals ?? []).filter((g) => !g.deleted_at && !g.archived_at);
  const progress = activeGoals
    .map((g) => goalProgress(g, contributions, period))
    .sort((a, b) => Number(a.completed) - Number(b.completed) || b.pct - a.pct);

  return {
    total_saved: roundMoney(sumMoney(progress.map((p) => p.saved))),
    total_target: roundMoney(sumMoney(progress.map((p) => p.goal.target_amount))),
    period_net: roundMoney(sumMoney(progress.map((p) => p.period_net))),
    active_count: progress.length,
    completed_count: progress.filter((p) => p.completed).length,
    goals: progress,
  };
}

export function isGoalOverdue(goal: SavingsGoal, saved: number, today: ISODate): boolean {
  return Boolean(goal.deadline && goal.deadline < today && saved < goal.target_amount);
}
