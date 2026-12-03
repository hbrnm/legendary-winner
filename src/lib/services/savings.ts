import { z } from "zod";
import { newId } from "@/lib/db/ids";
import { insertRow, softDelete, updateRow } from "@/lib/db/write";
import { toISODate } from "@/lib/domain/dates";
import { now, nowIso } from "@/lib/clock";
import { type AppCtx, UserError, w } from "./context";
import { parse, parsePatch, zMoney, zName, zNote } from "./validation";

export const savingsGoalInput = z.object({
  name: zName(80, "Numele obiectivului"),
  target_amount: zMoney.refine((v) => v > 0, "Suma țintă trebuie să fie mai mare ca 0."),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data limită nu este validă.").nullable().optional().default(null),
});

export const savingsContributionInput = z.object({
  goal_id: z.string().min(1, "Alege un obiectiv."),
  kind: z.enum(["depunere", "retragere"], { error: "Alege tipul mișcării." }),
  amount: zMoney.refine((v) => v > 0, "Suma trebuie să fie mai mare ca 0."),
  contributed_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data nu este validă.").optional(),
  note: zNote.nullable().optional().default(null),
});

async function requireOwnedGoal(ctx: AppCtx, id: string) {
  const goal = await ctx.db.savings_goals.get(id);
  if (!goal || goal.deleted_at || goal.household_id !== ctx.householdId) {
    throw new UserError("Obiectivul de economisire nu mai este disponibil.");
  }
  return goal;
}

export async function createSavingsGoal(ctx: AppCtx, input: z.input<typeof savingsGoalInput>): Promise<string> {
  const value = parse(savingsGoalInput, input);
  const id = newId();
  await insertRow(
    ctx.db,
    "savings_goals",
    {
      id,
      household_id: ctx.householdId,
      name: value.name,
      target_amount: value.target_amount,
      deadline: value.deadline,
      archived_at: null,
    },
    w(ctx),
  );
  return id;
}

export async function updateSavingsGoal(
  ctx: AppCtx,
  id: string,
  patch: Partial<z.input<typeof savingsGoalInput>> & { archived_at?: string | null },
): Promise<void> {
  await requireOwnedGoal(ctx, id);
  const { archived_at, ...rest } = patch;
  const clean = parsePatch(savingsGoalInput, rest);
  await updateRow(
    ctx.db,
    "savings_goals",
    id,
    {
      ...clean,
      ...(archived_at !== undefined ? { archived_at } : {}),
    },
    w(ctx),
  );
}

export async function archiveSavingsGoal(ctx: AppCtx, id: string): Promise<void> {
  await requireOwnedGoal(ctx, id);
  await updateRow(ctx.db, "savings_goals", id, { archived_at: nowIso() }, w(ctx));
}

export async function deleteSavingsGoal(ctx: AppCtx, id: string): Promise<void> {
  await requireOwnedGoal(ctx, id);
  await softDelete(ctx.db, "savings_goals", id, w(ctx));
}

export async function recordSavingsContribution(
  ctx: AppCtx,
  input: z.input<typeof savingsContributionInput>,
): Promise<string> {
  const value = parse(savingsContributionInput, input);
  await requireOwnedGoal(ctx, value.goal_id);
  const id = newId();
  await insertRow(
    ctx.db,
    "savings_contributions",
    {
      id,
      household_id: ctx.householdId,
      goal_id: value.goal_id,
      kind: value.kind,
      amount: value.amount,
      contributed_on: value.contributed_on ?? toISODate(now()),
      note: value.note,
    },
    w(ctx),
  );
  return id;
}

export async function deleteSavingsContribution(ctx: AppCtx, id: string): Promise<void> {
  const row = await ctx.db.savings_contributions.get(id);
  if (!row || row.deleted_at || row.household_id !== ctx.householdId) {
    throw new UserError("Contribuția nu mai este disponibilă.");
  }
  await softDelete(ctx.db, "savings_contributions", id, w(ctx));
}
