import { describe, expect, it } from "vitest";
import {
  PLANT_FOODS,
  calculateDailyConsistency,
  detectPlantsInNames,
  generateProtocolIcs,
  type DailyHabitLog,
} from "./data";

function log(date: string, overrides: Partial<DailyHabitLog> = {}): DailyHabitLog {
  return {
    id: `u1:${date}`,
    user_id: "u1",
    date,
    morningLight: false,
    screensOff: false,
    postMealWalk: false,
    nsdr: false,
    sleepHours: null,
    updated_at: "2026-12-08T08:00:00Z",
    ...overrides,
  };
}

describe("protocol-zero data helpers", () => {
  it("detects plant foods from Romanian recipe and ingredient names", () => {
    const detected = detectPlantsInNames([
      "Supă cremă de broccoli și dovlecei cu usturoi",
      "Ulei de măsline extravirgin",
      "Salată cu spanac, avocado și nuci",
    ]);
    expect(detected).toEqual(
      expect.arrayContaining(["broccoli", "zucchini", "garlic", "olives", "spinach", "avocado", "walnuts"]),
    );
    expect(PLANT_FOODS.length).toBeGreaterThanOrEqual(30);
  });

  it("calculates consecutive active days and 7-day sleep average", () => {
    const summary = calculateDailyConsistency(
      [
        log("2026-12-06", { morningLight: true, postMealWalk: true, sleepHours: 7.5 }),
        log("2026-12-07", { morningLight: true, screensOff: true, sleepHours: 8 }),
        log("2026-12-08", { morningLight: true, postMealWalk: true, nsdr: true, sleepHours: 7 }),
      ],
      "2026-12-08",
    );
    expect(summary.completedToday).toBe(3);
    expect(summary.consecutiveDays).toBe(3);
    expect(summary.activeLast7Days).toBe(3);
    expect(summary.avgSleepLast7Days).toBe(7.5);
  });

  it("generates a valid RFC 5545 calendar with daily alarms", () => {
    const ics = generateProtocolIcs("2026-12-08");
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("DTSTART:20261208T073000");
    expect(ics).toContain("RRULE:FREQ=DAILY");
    expect(ics).toContain("END:VCALENDAR");
  });
});
