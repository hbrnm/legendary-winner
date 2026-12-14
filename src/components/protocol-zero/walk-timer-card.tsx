"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/app/language-provider";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { useApp } from "@/components/app/app-provider";
import { Button } from "@/components/ui/button";
import { ArrowRight, Check, Clock } from "@/components/ui/icons";
import { isoWeekKey, protocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import { countCompletedHabits } from "@/lib/protocol-zero/data";
import { now } from "@/lib/clock";
import { toISODate } from "@/lib/domain/dates";

const WALK_SECONDS = 10 * 60;

export async function markPostMealWalkDone(userId: string, date: string) {
  const db = protocolZeroDatabase();
  const id = `${userId}:${date}`;
  const existing = await db.dailyLogs.get(id);
  await db.dailyLogs.put({
    id,
    user_id: userId,
    date,
    morningLight: existing?.morningLight ?? false,
    screensOff: existing?.screensOff ?? false,
    postMealWalk: true,
    nsdr: existing?.nsdr ?? false,
    sleepHours: existing?.sleepHours ?? null,
    updated_at: now().toISOString(),
  });
}

export function WalkTimerCard({ compact = false }: { compact?: boolean }) {
  const { ctx } = useApp();
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const today = toISODate(now());
  const [endAt, setEndAt] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(WALK_SECONDS);
  const log = useLiveQuery(
    () => (ctx ? protocolZeroDatabase().dailyLogs.get(`${ctx.userId}:${today}`) : undefined),
    [ctx?.userId, today],
  );

  useEffect(() => {
    if (!endAt) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        setEndAt(null);
        if (ctx) void markPostMealWalkDone(ctx.userId, today);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [endAt, ctx, today]);

  if (!ctx) return null;
  const done = Boolean(log?.postMealWalk);
  const mins = String(Math.floor(remaining / 60)).padStart(2, "0");
  const secs = String(remaining % 60).padStart(2, "0");

  return (
    <div className={`rounded-2xl border border-outline-variant bg-surface-container-low ${compact ? "p-3" : "p-4"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Clock size={15} className="shrink-0 text-brand" aria-hidden />
            {tr("Plimbare 10 min după masă", "10-minute post-meal walk")}
          </p>
          <p className="mt-0.5 text-xs text-ink-2">
            {done ? "{tr("Bifată pentru azi — captare GLUT-4 activată.", "Completed today — GLUT-4 uptake activated.")}" : "{tr("Activează mușchii în primele 30 min după masă.", "Activate your muscles within the first 30 minutes after a meal.")}"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {endAt ? (
            <>
              <span className="rounded-full bg-brand-soft px-3 py-1 text-sm font-bold text-brand tabular-nums">
                {mins}:{secs}
              </span>
              <Button size="sm" variant="secondary" onClick={() => { setEndAt(null); setRemaining(WALK_SECONDS); }}>
                {tr("Oprește", "Stop")}
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant={done ? "secondary" : "primary"}
              icon={done ? <Check size={15} /> : undefined}
              onClick={() => {
                setRemaining(WALK_SECONDS);
                setEndAt(Date.now() + WALK_SECONDS * 1000);
              }}
            >
              {done ? "{tr("Pornește din nou", "Start again")}" : "{tr("Pornește 10:00", "Start 10:00")}"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function HomeProtocolZero({ today }: { today: string }) {
  const { ctx } = useApp();
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const week = isoWeekKey(today);
  const pref = useLiveQuery(
    () => (ctx ? protocolZeroDatabase().preferences.get(ctx.userId) : undefined),
    [ctx?.userId],
    null,
  );
  const log = useLiveQuery(
    () => (ctx && pref?.enabled ? protocolZeroDatabase().dailyLogs.get(`${ctx.userId}:${today}`) : undefined),
    [ctx?.userId, pref?.enabled, today],
  );
  const plants = useLiveQuery(
    () => (ctx && pref?.enabled ? protocolZeroDatabase().weeklyPlants.get(`${ctx.userId}:${week}`) : undefined),
    [ctx?.userId, pref?.enabled, week],
  );

  if (!ctx || !pref?.enabled) return null;
  const habits = countCompletedHabits(log);
  const plantCount = plants?.plant_ids.length ?? 0;

  return (
    <Link
      href="/sanatate/"
      className="bento-card flex w-full items-center justify-between gap-3 !rounded-[22px] px-4 py-3.5 text-left text-ink transition-colors hover:border-brand/40 hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-brand"
    >
      <span className="min-w-0">
        <span className="block font-semibold text-ink">{tr("Protocol 0 · Sănătate", "Protocol 0 · Health")}</span>
        <span className="block text-xs text-ink-2 tabular-nums">
          {habits}/4 {tr("obiceiuri azi", "habits today")} · {plantCount}/30 {tr("plante săptămâna asta", "plants this week")}
        </span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand">
        {tr("Deschide", "Open")} <ArrowRight size={14} aria-hidden />
      </span>
    </Link>
  );
}
