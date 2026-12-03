import { describe, expect, it } from "vitest";
import { goalProgress, householdSavingsSummary, isGoalOverdue } from "./savings";
import type { SavingsContribution, SavingsGoal } from "./types";

const baseGoal = (overrides: Partial<SavingsGoal> = {}): SavingsGoal => ({
  id: "g1",
  household_id: "h1",
  name: "Fond de urgență",
  target_amount: 1000,
  deadline: null,
  archived_at: null,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  deleted_at: null,
  ...overrides,
});

const contrib = (overrides: Partial<SavingsContribution> = {}): SavingsContribution => ({
  id: "c1",
  household_id: "h1",
  goal_id: "g1",
  kind: "depunere",
  amount: 250,
  contributed_on: "2026-12-01",
  note: null,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
  deleted_at: null,
  ...overrides,
});

describe("savings domain", () => {
  it("calculează progresul cu depuneri, retrageri și pragul de completare", () => {
    const goal = baseGoal({ target_amount: 500 });
    const contributions = [
      contrib({ id: "c1", kind: "depunere", amount: 400, contributed_on: "2026-12-01" }),
      contrib({ id: "c2", kind: "retragere", amount: 100, contributed_on: "2026-12-02" }),
      contrib({ id: "c3", kind: "depunere", amount: 250, contributed_on: "2026-11-15" }),
      contrib({ id: "c4", kind: "depunere", amount: 999, deleted_at: "2026-12-01T12:00:00Z" }),
    ];

    const p = goalProgress(goal, contributions, { from: "2026-12-01", to: "2026-12-31" });
    expect(p.saved).toBe(550);
    expect(p.remaining).toBe(0);
    expect(p.pct).toBe(100);
    expect(p.completed).toBe(true);
    expect(p.period_net).toBe(300);
  });

  it("exclude obiectivele arhivate sau șterse din rezumatul gospodăriei", () => {
    const goals = [
      baseGoal({ id: "g1", target_amount: 1000 }),
      baseGoal({ id: "g2", name: "Vacanță", target_amount: 2000, archived_at: "2026-11-20T00:00:00Z" }),
      baseGoal({ id: "g3", name: "Șters", target_amount: 500, deleted_at: "2026-11-20T00:00:00Z" }),
    ];
    const contributions = [contrib({ goal_id: "g1", amount: 300 })];

    const summary = householdSavingsSummary(goals, contributions, { from: "2026-12-01", to: "2026-12-31" });
    expect(summary.active_count).toBe(1);
    expect(summary.total_saved).toBe(300);
    expect(summary.total_target).toBe(1000);
    expect(summary.period_net).toBe(300);
  });

  it("identifică obiectivele întârziate doar când nu sunt atinse", () => {
    const goal = baseGoal({ deadline: "2026-11-30", target_amount: 500 });
    expect(isGoalOverdue(goal, 400, "2026-12-01")).toBe(true);
    expect(isGoalOverdue(goal, 500, "2026-12-01")).toBe(false);
  });
});
