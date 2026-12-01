import { nowIso } from "@/lib/clock";
import { newId } from "@/lib/db/ids";
import { insertRow } from "@/lib/db/write";
import type { InventoryMovementKind, UnitCode } from "@/lib/domain/types";
import { type AppCtx, w } from "./context";

export interface InventoryMovementInput {
  pantry_item_id: string | null;
  product_id: string | null;
  item_name: string;
  kind: InventoryMovementKind;
  delta_quantity: number;
  unit: UnitCode;
  note?: string | null;
  occurred_at?: string;
}

export async function recordInventoryMovement(
  ctx: AppCtx,
  input: InventoryMovementInput,
  writeOptions = w(ctx),
): Promise<string> {
  const id = newId();
  await insertRow(
    ctx.db,
    "inventory_movements",
    {
      id,
      household_id: ctx.householdId,
      pantry_item_id: input.pantry_item_id,
      product_id: input.product_id,
      item_name: input.item_name.slice(0, 120),
      kind: input.kind,
      delta_quantity: Math.round(input.delta_quantity * 1000) / 1000,
      unit: input.unit,
      note: input.note ? input.note.slice(0, 200) : null,
      occurred_at: input.occurred_at ?? nowIso(),
    },
    writeOptions,
  );
  return id;
}

export const MOVEMENT_KIND_LABELS: Record<InventoryMovementKind, string> = {
  adaugare: "Adăugat manual",
  bon: "Din bon",
  cumparaturi: "Cumpărături",
  gatit: "Gătit",
  ajustare: "Ajustare",
  stergere: "Scos din cămară",
  restaurare: "Restaurat",
};
