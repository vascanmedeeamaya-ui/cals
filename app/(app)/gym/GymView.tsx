"use client";

import { ChevronLeft, ChevronRight, CircleCheck, Dumbbell, Library, Minus, Play, Plus, Timer } from "lucide-react";
import { useState } from "react";
import { useLog } from "@/components/food/LogProvider";
import { ExerciseDetailSheet, WorkoutDetailSheet } from "@/components/gym/Details";
import { ExercisePicker } from "@/components/gym/ExercisePicker";
import { useGym } from "@/components/gym/GymProvider";
import { RoutineEditor } from "@/components/gym/RoutineEditor";
import { EmptyState } from "@/components/ui/EmptyState";
import { PrimaryButton } from "@/components/ui/Form";
import { Jp } from "@/components/ui/Jp";
import { PageHeader } from "@/components/ui/PageHeader";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";
import { useProfile } from "@/lib/data/goal-hooks";
import { useExercises, useGymActions, useRoutines, useSetHistory, useWorkouts } from "@/lib/data/gym-hooks";
import { addDays, dayTitle, fromIsoDate, toIsoDate } from "@/lib/dates";
import { formatDuration, volume } from "@/lib/gym";
import { weekStartOf } from "@/lib/score";

export function GymView() {
  const { today } = useLog();
  const gym = useGym();
  const workouts = useWorkouts();
  const routines = useRoutines();
  const history = useSetHistory();
  const exercises = useExercises();
  const profile = useProfile();
  const [editing, setEditing] = useState<string | null | undefined>(undefined); // undefined = closed, null = new
  const [detail, setDetail] = useState<string | null>(null);
  const [library, setLibrary] = useState(false);
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const [restOpen, setRestOpen] = useState(false);

  const list = workouts.data ?? [];
  const trainedToday = !!today && list.some((w) => w.workout_date === today);
  const setsBy = new Map<string, { sets: number; volume: number }>();
  for (const h of history.data ?? []) {
    const cur = setsBy.get(h.workout_id) ?? { sets: 0, volume: 0 };
    setsBy.set(h.workout_id, { sets: cur.sets + 1, volume: cur.volume + volume([{ weight: h.weight_kg, reps: h.reps }]) });
  }
  const lastDone = new Map<string, string>();
  for (const w of list) if (w.routine_id && !lastDone.has(w.routine_id)) lastDone.set(w.routine_id, w.workout_date);
  const items = routines.data?.items ?? [];

  return (
    <>
      <PageHeader title="Gym" kanji="稽古" />
      <div className="space-y-6">
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <button type="button" onClick={gym.openStart} className="flex h-13 items-center justify-center gap-2 rounded-2xl bg-gym text-[17px] font-semibold text-on-accent active:opacity-80" data-testid="gym-start">
            <Play size={19} aria-hidden /> {gym.draft ? (gym.draft.mode === "edit" ? "Back to editing" : "Resume workout") : "Start workout"}
          </button>
          {!trainedToday && !gym.draft && today && (
            <button type="button" onClick={() => void gym.checkIn(today)} className="flex h-13 items-center gap-2 rounded-2xl bg-surface px-4 text-[16px] font-semibold text-steps ring-1 ring-hairline active:bg-surface-2" data-testid="gym-check-in">
              <CircleCheck size={19} aria-hidden /> Check in
            </button>
          )}
        </div>

        <Section title="Routines" jp="メニュー">
          {(routines.data?.routines.length ?? 0) === 0 ? (
            <p className="px-1 text-[15px] text-label-2">Save the workouts you repeat (like &ldquo;Push Day&rdquo;) to start them in one tap.</p>
          ) : (
            <ul className="divide-y divide-separator overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-hairline">
              {routines.data!.routines.map((r) => (
                <li key={r.id} className="flex items-center" data-testid="routine-row">
                  <button type="button" onClick={() => setEditing(r.id)} className="min-w-0 flex-1 px-4 py-3 text-left active:bg-surface-2">
                    <span className="block truncate text-[16px] font-semibold">{r.name}</span>
                    <span className="block truncate text-[13px] text-label-3">
                      {items.filter((i) => i.routine_id === r.id).length} exercises
                      {lastDone.get(r.id) && today && ` · last ${dayTitle(lastDone.get(r.id)!, today).toLowerCase()}`}
                    </span>
                  </button>
                  <button type="button" onClick={() => gym.startWorkout(r.id)} aria-label={`Start ${r.name}`} className="mr-2 grid size-11 place-items-center rounded-full bg-gym/15 text-gym active:bg-gym/25" disabled={!!gym.draft}>
                    <Play size={18} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => setEditing(null)} className="mt-2 flex h-11 items-center gap-1.5 px-1 text-[15px] font-semibold text-brand" data-testid="new-routine">
            <Plus size={17} aria-hidden /> New routine
          </button>
        </Section>

        {today && <Calendar today={today} trained={new Map(list.map((w) => [w.workout_date, w.id]))} onOpen={setDetail} />}

        <Section title="Recent workouts" jp="履歴">
          {workouts.isLoading ? (
            <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-surface" />
          ) : list.length === 0 ? (
            <EmptyState icon={Dumbbell} color="var(--color-gym)" title="Your training log" jp="稽古の記録">
              Start a workout and log sets × reps × weight. Next time, last time&apos;s numbers are waiting in every set.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-separator overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-hairline">
              {list.slice(0, 12).map((w) => {
                const stats = setsBy.get(w.id);
                return (
                  <li key={w.id}>
                    <button type="button" onClick={() => setDetail(w.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2" data-testid="workout-row">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px]">{w.kind === "checkin" ? "Gym ✓" : w.name || "Workout"}</span>
                        <span className="block truncate text-[13px] text-label-3">
                          {today ? dayTitle(w.workout_date, today) : w.workout_date}
                          {w.kind === "full" && w.ended_at && ` · ${formatDuration((Date.parse(w.ended_at) - Date.parse(w.started_at)) / 1000)}`}
                          {stats && ` · ${stats.sets} sets`}
                        </span>
                      </span>
                      {stats && stats.volume > 0 && <span className="tabular text-[14px] text-label-2">{Math.round(stats.volume).toLocaleString("en")} kg</span>}
                      <ChevronRight size={18} className="text-label-3" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <div className="divide-y divide-separator overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-hairline">
          <button type="button" onClick={() => setLibrary(true)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[16px] active:bg-surface-2" data-testid="exercise-library">
            <Library size={20} className="text-label-2" aria-hidden />
            <span className="flex-1">Exercises</span>
            <span className="text-label-3">{exercises.data?.length ?? ""}</span>
            <ChevronRight size={18} className="text-label-3" aria-hidden />
          </button>
          <button type="button" onClick={() => setRestOpen(true)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[16px] active:bg-surface-2" data-testid="rest-setting">
            <Timer size={20} className="text-label-2" aria-hidden />
            <span className="flex-1">Rest timer</span>
            <span className="tabular text-label-2">{profile.data?.rest_timer_s ?? 90} s</span>
            <ChevronRight size={18} className="text-label-3" aria-hidden />
          </button>
        </div>
      </div>

      <RoutineEditor routineId={editing ?? null} open={editing !== undefined} onClose={() => setEditing(undefined)} />
      <WorkoutDetailSheet workoutId={detail} onClose={() => setDetail(null)} />
      <ExercisePicker
        open={library}
        title="Exercises"
        onClose={() => setLibrary(false)}
        onPick={(e) => {
          setLibrary(false);
          setExerciseId(e.id);
        }}
      />
      <ExerciseDetailSheet exerciseId={exerciseId} onClose={() => setExerciseId(null)} />
      <RestSheet open={restOpen} onClose={() => setRestOpen(false)} initial={profile.data?.rest_timer_s ?? 90} />
    </>
  );
}

function Section({ title, jp, children }: { title: string; jp: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-2 flex items-baseline gap-2 px-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-2">
        {title} <Jp className="normal-case">{jp}</Jp>
      </h2>
      {children}
    </section>
  );
}

/** A month of training: days with a workout are filled in. Tap one to open it. */
function Calendar({ today, trained, onOpen }: { today: string; trained: Map<string, string>; onOpen: (workoutId: string) => void }) {
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const first = `${month}-01`;
  const start = weekStartOf(first);
  const d = fromIsoDate(first);
  const lastDay = toIsoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  const days: string[] = [];
  for (let x = start; x <= lastDay || days.length % 7 !== 0; x = addDays(x, 1)) days.push(x);
  const shift = (n: number) => setMonth(toIsoDate(new Date(d.getFullYear(), d.getMonth() + n, 1)).slice(0, 7));
  const count = [...trained.keys()].filter((k) => k.startsWith(month)).length;

  return (
    <Section title="Calendar" jp="暦">
      <div className="rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline" data-testid="gym-calendar">
        <div className="mb-3 flex items-center">
          <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="grid size-9 place-items-center rounded-full text-label-2 active:bg-surface-2">
            <ChevronLeft size={19} />
          </button>
          <p className="flex-1 text-center text-[16px] font-semibold">
            {new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(d)}
            <span className="ml-2 text-[13px] font-normal text-label-2" data-testid="calendar-count">
              {count} {count === 1 ? "session" : "sessions"}
            </span>
          </p>
          <button type="button" onClick={() => shift(1)} disabled={month >= today.slice(0, 7)} aria-label="Next month" className="grid size-9 place-items-center rounded-full text-label-2 active:bg-surface-2 disabled:opacity-30">
            <ChevronRight size={19} />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {["M", "T", "W", "T", "F", "S", "S"].map((l, i) => (
            <span key={i} className="pb-1 text-[11px] font-semibold text-label-3" aria-hidden>
              {l}
            </span>
          ))}
          {days.map((day) => {
            const inMonth = day.startsWith(month);
            const w = trained.get(day);
            return (
              <button
                key={day}
                type="button"
                disabled={!w}
                onClick={() => w && onOpen(w)}
                aria-label={`${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" }).format(fromIsoDate(day))}${w ? ", trained" : ""}`}
                className={cn(
                  "tabular mx-auto grid size-9 place-items-center rounded-full text-[14px]",
                  !inMonth && "opacity-25",
                  w ? "bg-gym font-semibold text-on-accent" : "text-label-2",
                  day === today && !w && "ring-1 ring-label-3",
                )}
                data-testid={w ? "trained-day" : undefined}
              >
                {Number(day.slice(8))}
              </button>
            );
          })}
        </div>
      </div>
    </Section>
  );
}

function RestSheet({ open, onClose, initial }: { open: boolean; onClose: () => void; initial: number }) {
  return (
    <Sheet open={open} onClose={onClose} title="Rest timer" jp="休憩" testId="rest-sheet">
      {open && <RestForm initial={initial} onDone={onClose} />}
    </Sheet>
  );
}

function RestForm({ initial, onDone }: { initial: number; onDone: () => void }) {
  const [s, setS] = useState(initial);
  const { saveRestTimer } = useGymActions();
  const toast = useToast();
  const nudge = (d: number) => setS((v) => Math.min(600, Math.max(15, v + d)));
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-center gap-5 py-2">
        <button type="button" aria-label="15 seconds less" onClick={() => nudge(-15)} className="grid size-12 place-items-center rounded-full bg-surface-2 text-label-2">
          <Minus size={22} aria-hidden />
        </button>
        <p className="min-w-[5ch] text-center font-serif text-[44px] font-medium leading-none" data-testid="rest-value">
          {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
        </p>
        <button type="button" aria-label="15 seconds more" onClick={() => nudge(15)} className="grid size-12 place-items-center rounded-full bg-surface-2 text-label-2">
          <Plus size={22} aria-hidden />
        </button>
      </div>
      <p className="text-center text-[13px] text-label-3">Starts after each set you tick. 1:30 suits most lifting; heavy sets may need 2–3 min.</p>
      <PrimaryButton
        type="button"
        onClick={async () => {
          try {
            await saveRestTimer(s);
            toast(`Rest timer: ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
            onDone();
          } catch {
            toast("Couldn't save. Check your connection.", { tone: "error" });
          }
        }}
      >
        Save
      </PrimaryButton>
    </div>
  );
}
