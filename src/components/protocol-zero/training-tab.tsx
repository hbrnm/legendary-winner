"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/app/language-provider";
import { useLiveQuery } from "dexie-react-hooks";
import { Button } from "@/components/ui/button";
import { LabeledInput, LabeledSelect } from "@/components/ui/fields";
import { Card, Chip } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { Clock, Plus, Trash2 } from "@/components/ui/icons";
import { isoWeekKey, protocolZeroDatabase } from "@/lib/db/protocol-zero-database";
import {
  PROTOCOL_TIMERS,
  WORKOUT_DEFAULT_EXERCISES,
  WORKOUT_TEMPLATE_LABELS,
  calculateSessionTonnage,
  summarizeWeeklyWorkouts,
  type WorkoutExerciseLog,
  type WorkoutType,
} from "@/lib/protocol-zero/health";

export function TrainingTab({ userId, today }: { userId: string; today: string }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const workoutLabels: Record<WorkoutType, string> = { upper: "Upper body (Strength 60–85% 1RM)", lower: "Lower body (Strength & Stability)", full: "Full Body (40% endurance)", cardio: "Cardio (Zone 2 / 4×4)" };
  const timerLabels: Record<string, string> = { breath: "4–6 breathing", nsdr: "NSDR", hiit4x4: "Norwegian 4×4", cold: "Cold shower 2 min", sauna: "Sauna 15 min" };
  const toast = useToast();
  const db = protocolZeroDatabase();
  const week = isoWeekKey(today);
  const sessions = useLiveQuery(
    () => db.workoutSessions.where("[user_id+iso_week]").between([userId, ""], [userId, "\uffff"]).reverse().sortBy("date"),
    [userId],
    [],
  );

  const [activeTimer, setActiveTimer] = useState<{ id: string; label: string; endAt: number } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [logOpen, setLogOpen] = useState(false);
  const [type, setType] = useState<WorkoutType>("upper");
  const [duration, setDuration] = useState("45");
  const [zone2, setZone2] = useState("0");
  const [exercises, setExercises] = useState<WorkoutExerciseLog[]>(WORKOUT_DEFAULT_EXERCISES.upper);

  useEffect(() => {
    if (!activeTimer) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((activeTimer.endAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) {
        toast(tr(`Cronometru terminat: ${activeTimer.label}.`, `Timer finished: ${activeTimer.label}.`));
        setActiveTimer(null);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeTimer, toast]);

  const weekly = summarizeWeeklyWorkouts(sessions, week);
  const lastSession = sessions[0];

  function openNew(selectedType: WorkoutType) {
    setType(selectedType);
    setDuration(selectedType === "cardio" ? "40" : "45");
    setZone2(selectedType === "cardio" ? "40" : "0");
    setExercises(WORKOUT_DEFAULT_EXERCISES[selectedType].map((e) => ({ ...e })));
    setLogOpen(true);
  }

  async function repeatLast() {
    if (!lastSession) return;
    await db.workoutSessions.add({
      id: crypto.randomUUID(),
      user_id: userId,
      date: today,
      iso_week: week,
      type: lastSession.type,
      durationMinutes: lastSession.durationMinutes,
      zone2Minutes: lastSession.zone2Minutes,
      exercises: lastSession.exercises.map((e) => ({ ...e })),
      tonnageKg: lastSession.tonnageKg,
      updated_at: new Date().toISOString(),
    });
    toast(tr("Am repetat ultima sesiune pentru azi.", "Repeated the last session for today."));
  }

  async function saveWorkout() {
    const dur = Math.max(5, Math.min(300, Number(duration) || 30));
    const z2 = Math.max(0, Math.min(300, Number(zone2) || 0));
    const tonnageKg = calculateSessionTonnage(exercises);
    await db.workoutSessions.add({
      id: crypto.randomUUID(),
      user_id: userId,
      date: today,
      iso_week: week,
      type,
      durationMinutes: dur,
      zone2Minutes: z2,
      exercises,
      tonnageKg,
      updated_at: new Date().toISOString(),
    });
    setLogOpen(false);
    toast(tr("Sesiune salvată.", "Workout saved."));
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        <Card className="min-w-0 p-2.5 text-center sm:p-3">
          <p className="text-xl font-bold text-brand tabular-nums">{weekly.sessionsCount}</p>
          <p className="break-words text-[11px] text-ink-2 sm:text-xs">{tr("Sesiuni", "Sessions")} ({week})</p>
        </Card>
        <Card className="min-w-0 p-2.5 text-center sm:p-3">
          <p className="text-xl font-bold text-ink tabular-nums">{weekly.totalTonnageKg}</p>
          <p className="break-words text-[11px] text-ink-2 sm:text-xs">{tr("Tonaj (kg)", "Volume (kg)")}</p>
        </Card>
        <Card className="min-w-0 p-2.5 text-center sm:p-3">
          <p className="text-xl font-bold text-ink tabular-nums">{weekly.totalZone2Minutes}</p>
          <p className="break-words text-[11px] text-ink-2 sm:text-xs">Zone 2 (min)</p>
        </Card>
      </div>

      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Clock size={16} className="text-brand" aria-hidden />
            {tr("5 cronometre offline", "5 offline timers")}
          </p>
          {activeTimer && (
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-brand-soft px-3 py-1 text-sm font-bold text-brand tabular-nums">
                {activeTimer.label}: {mm}:{ss}
              </span>
              <Button size="sm" variant="secondary" onClick={() => setActiveTimer(null)}>
                {tr("Oprește", "Stop")}
              </Button>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {PROTOCOL_TIMERS.map((t) => (
            <Chip
              key={t.id}
              active={activeTimer?.id === t.id}
              onClick={() => {
                setSecondsLeft(t.seconds);
                setActiveTimer({ id: t.id, label: t.label, endAt: Date.now() + t.seconds * 1000 });
              }}
            >
              {locale === "en" ? timerLabels[t.id] ?? t.label : t.label}
            </Chip>
          ))}
        </div>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button icon={<Plus size={16} />} onClick={() => openNew("upper")}>
          {tr("Înregistrează sesiune", "Log workout")}
        </Button>
        {lastSession && (
          <Button variant="secondary" onClick={() => void repeatLast()}>
            {tr("Repetă ultima sesiune", "Repeat last workout")}
          </Button>
        )}
      </div>

      {sessions.length > 0 && (
        <Card className="divide-y divide-line/70">
          {sessions.slice(0, 10).map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{locale === "en" ? workoutLabels[s.type] : WORKOUT_TEMPLATE_LABELS[s.type]}</p>
                <p className="text-xs text-ink-2 tabular-nums">
                  {s.date} · {s.durationMinutes} min
                  {s.tonnageKg > 0 ? ` · ${s.tonnageKg} kg` : ""}
                  {s.zone2Minutes > 0 ? ` · ${s.zone2Minutes} min Zone 2` : ""}
                </p>
              </div>
              <button
                type="button"
                aria-label={tr("Șterge sesiunea", "Delete workout")}
                onClick={() => void db.workoutSessions.delete(s.id)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-error"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </Card>
      )}

      <Sheet
        open={logOpen}
        onClose={() => setLogOpen(false)}
        title={tr("Sesiune de antrenament", "Workout session")}
        footer={<Button block onClick={() => void saveWorkout()}>{tr("Salvează sesiunea", "Save workout")}</Button>}
      >
        <div className="space-y-4">
          <LabeledSelect
            label={tr("Tip antrenament", "Workout type")}
            value={type}
            onChange={(e) => {
              const next = e.target.value as WorkoutType;
              setType(next);
              setExercises(WORKOUT_DEFAULT_EXERCISES[next].map((ex) => ({ ...ex })));
              if (next === "cardio") setZone2("40");
            }}
          >
            {(Object.keys(WORKOUT_TEMPLATE_LABELS) as WorkoutType[]).map((k) => (
              <option key={k} value={k}>{locale === "en" ? workoutLabels[k] : WORKOUT_TEMPLATE_LABELS[k]}</option>
            ))}
          </LabeledSelect>
          <div className="grid grid-cols-2 gap-3">
            <LabeledInput label={tr("Durată (min)", "Duration (min)")} type="number" min={5} max={300} value={duration} onChange={(e) => setDuration(e.target.value)} />
            <LabeledInput label="Zone 2 (min)" type="number" min={0} max={300} value={zone2} onChange={(e) => setZone2(e.target.value)} />
          </div>
          {exercises.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-2">{tr("Exerciții (serii × repetări × kg)", "Exercises (sets × reps × kg)")}</p>
              {exercises.map((ex, idx) => (
                <div key={`${ex.name}-${idx}`} className="rounded-2xl border border-outline-variant p-3">
                  <p className="mb-2 text-sm font-medium text-ink">{ex.name}</p>
                  <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3">
                    <LabeledInput
                      label={tr("Serii", "Sets")}
                      type="number"
                      min={1}
                      value={ex.sets}
                      onChange={(e) => setExercises((prev) => prev.map((it, i) => (i === idx ? { ...it, sets: Number(e.target.value) || 0 } : it)))}
                    />
                    <LabeledInput
                      label={tr("Rep.", "Reps")}
                      type="number"
                      min={1}
                      value={ex.reps}
                      onChange={(e) => setExercises((prev) => prev.map((it, i) => (i === idx ? { ...it, reps: Number(e.target.value) || 0 } : it)))}
                    />
                    <LabeledInput
                      label="Kg"
                      type="number"
                      min={0}
                      value={ex.weightKg}
                      onChange={(e) => setExercises((prev) => prev.map((it, i) => (i === idx ? { ...it, weightKg: Number(e.target.value) || 0 } : it)))}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Sheet>
    </div>
  );
}
