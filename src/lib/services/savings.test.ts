import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Dexie from "dexie";
import { CamaraDB } from "@/lib/db/database";
import type { AppCtx } from "./context";
import { createSavingsGoal, deleteSavingsGoal, recordSavingsContribution } from "./savings";
import { goalProgress } from "@/lib/domain/savings";
import { householdSpendRecords } from "./queries";

let ctx: AppCtx;
beforeEach(() => {
  ctx = { db: new CamaraDB(`savings-${Math.random()}`), householdId: "h1", userId: "u1", sync: false };
});
afterEach(async () => {
  await Dexie.delete(ctx.db.name);
});

describe("savings service", () => {
  it("creează obiectiv, înregistrează depunere/retragere și nu afectează cheltuielile", async () => {
    const goalId = await createSavingsGoal(ctx, { name: "Vacanță mare", target_amount: 3000, deadline: "2027-07-01" });
    await recordSavingsContribution(ctx, { goal_id: goalId, kind: "depunere", amount: 800, contributed_on: "2026-12-01" });
    await recordSavingsContribution(ctx, { goal_id: goalId, kind: "retragere", amount: 150, contributed_on: "2026-12-02" });

    const goal = await ctx.db.savings_goals.get(goalId);
    const contributions = await ctx.db.savings_contributions.toArray();
    expect(goal?.name).toBe("Vacanță mare");

    const progress = goalProgress(goal!, contributions);
    expect(progress.saved).toBe(650);
    expect(progress.remaining).toBe(2350);

    // Separare strictă: economiile nu apar în cheltuieli!
    const spend = await householdSpendRecords(ctx.db, ctx.householdId);
    expect(spend).toHaveLength(0);

    await deleteSavingsGoal(ctx, goalId);
    expect((await ctx.db.savings_goals.get(goalId))?.deleted_at).toBeTruthy();
  });
});
