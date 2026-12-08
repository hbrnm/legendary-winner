import Dexie, { type Table } from "dexie";
import type { DailyHabitLog } from "@/lib/protocol-zero/data";

export interface ProtocolZeroPreferences {
  user_id: string;
  enabled: boolean;
  updated_at: string;
}

export interface WeeklyPlantsEntry {
  id: string;
  user_id: string;
  iso_week: string;
  plant_ids: string[];
  updated_at: string;
}

export interface FmdCycleState {
  user_id: string;
  started_on: string | null;
  completed_days: number[];
  updated_at: string;
}

class ProtocolZeroDatabase extends Dexie {
  preferences!: Table<ProtocolZeroPreferences, string>;
  dailyLogs!: Table<DailyHabitLog, string>;
  weeklyPlants!: Table<WeeklyPlantsEntry, string>;
  fmdCycles!: Table<FmdCycleState, string>;

  constructor() {
    super("camara-protocol-zero");
    this.version(1).stores({
      preferences: "&user_id",
      dailyLogs: "&id, [user_id+date]",
      weeklyPlants: "&id, [user_id+iso_week]",
      fmdCycles: "&user_id",
    });
  }
}

let instance: ProtocolZeroDatabase | null = null;

export function protocolZeroDatabase(): ProtocolZeroDatabase {
  if (!instance) instance = new ProtocolZeroDatabase();
  return instance;
}

export function isoWeekKey(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  const day = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}
