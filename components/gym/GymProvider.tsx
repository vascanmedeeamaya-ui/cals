"use client";

import { CircleCheck, Dumbbell, Play, Trophy } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLog } from "@/components/food/LogProvider";
import { Jp } from "@/components/ui/Jp";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { celebrate } from "@/lib/celebrate";
import { useProfile } from "@/lib/data/goal-hooks";
import { useExercises, useGymActions, useRoutines, useSetHistory } from "@/lib/data/gym-hooks";
import { fetchWorkoutRows } from "@/lib/data/gym";
import { addExercise, doneSets, fromRows, newDraft, toRows, type Draft, type SaveRows } from "@/lib/gym-draft";
import { findPRs, formatClock, formatDuration, fromHistory, kg, lastSession, MUSCLES, volume, type Exercise, type ExerciseKind, type MuscleGroup, type PR } from "@/lib/gym";
import { getSupabase } from "@/lib/supabase/client";
import { useDraft } from "./draftStore";
import { useNow, WorkoutScreen } from "./WorkoutScreen";

interface GymContextValue {
  draft: Draft | null;
  /** Shows the workout in progress. */
  openWorkout: () => void;
  /** Asks how to start (empty, a routine, or a quick check-in); resumes if one is running. */
  openStart: () => void;
  startWorkout: (routineId?: string | null) => void;
  editWorkout: (workoutId: string) => Promise<void>;
  checkIn: (date: string) => Promise<void>;
}

const GymContext = createContext<GymContextValue | null>(null);

interface Summary {
  rows: SaveRows;
  sets: ReturnType<typeof doneSets>;
  prs: PR[];
}

export function GymProvider({ children }: { children: ReactNode }) {
  const { today, date } = useLog();
  const [draft, setDraft] = useDraft();
  const [open, setOpen] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const savingRef = useRef(false);
  const exercises = useExercises();
  const history = useSetHistory();
  const routines = useRoutines();
  const profile = useProfile();
  const actions = useGymActions();
  const toast = useToast();

  const byId = useMemo(() => new Map((exercises.data ?? []).map((e) => [e.id, e])), [exercises.data]);
  const kinds = useMemo(() => new Map<string, ExerciseKind>((exercises.data ?? []).map((e) => [e.id, e.kind])), [exercises.data]);
  const restDefault = profile.data?.rest_timer_s ?? 90;

  const startWorkout = useCallback(
    (routineId: string | null = null) => {
      if (!today) return;
      setStartOpen(false);
      if (draft) {
        setOpen(true);
        return;
      }
      const routine = routines.data?.routines.find((r) => r.id === routineId) ?? null;
      let d = newDraft({ id: crypto.randomUUID(), now: new Date().toISOString(), date: today, name: routine?.name ?? "", routineId: routine?.id ?? null });
      if (routine) {
        for (const item of routines.data!.items.filter((i) => i.routine_id === routine.id).sort((a, b) => a.sort_order - b.sort_order)) {
          const ex = byId.get(item.exercise_id);
          if (!ex) continue;
          const previous = lastSession(history.data ?? [], ex.id).map(fromHistory);
          d = addExercise(d, { exerciseId: ex.id, kind: ex.kind, previous, targetSets: item.target_sets, targetReps: item.target_reps, restS: item.rest_s }, () => crypto.randomUUID());
        }
      }
      setDraft(d);
      setOpen(true);
    },
    [today, draft, routines.data, byId, history.data, setDraft],
  );

  const openStart = useCallback(() => (draft ? setOpen(true) : setStartOpen(true)), [draft]);
  const openWorkout = useCallback(() => setOpen(true), []);

  const editWorkout = useCallback(
    async (workoutId: string) => {
      if (draft) {
        toast(draft.mode === "edit" ? "Finish editing the other workout first." : "Finish or discard the workout in progress first.", { tone: "error" });
        setOpen(true);
        return;
      }
      const sb = getSupabase();
      if (!sb) return;
      try {
        setDraft(fromRows(await fetchWorkoutRows(sb, workoutId), kinds));
        setOpen(true);
      } catch {
        toast("Couldn't open that workout. Check your connection.", { tone: "error" });
      }
    },
    [draft, kinds, setDraft, toast],
  );

  const checkIn = useCallback(
    async (day: string) => {
      setStartOpen(false);
      try {
        await actions.checkIn({ date: day, id: crypto.randomUUID() });
        toast("Gym ✓ checked in");
      } catch {
        toast("Couldn't check in. Check your connection.", { tone: "error" });
      }
    },
    [actions, toast],
  );

  /** Saves the workout. `quiet` = an automatic retry (no error toast if still offline). */
  const save = async (d: Draft, quiet = false) => {
    if (savingRef.current) return;
    const rows = toRows(d, d.endedAt ?? new Date().toISOString());
    savingRef.current = true;
    setSaving(true);
    try {
      const sets = doneSets(d);
      const before = (history.data ?? []).filter((h) => h.workout_id !== d.id);
      const prs = d.mode === "new" ? findPRs(sets, before, kinds) : [];
      // A weak signal can leave a request hanging: give up after a while (saving is safe to repeat).
      await withTimeout(actions.saveWorkout(rows), SAVE_TIMEOUT_MS);
      setOpen(false);
      setDraft(null);
      if (d.mode === "new") {
        setSummary({ rows, sets, prs });
        if (prs.length) setTimeout(celebrate, 450);
      } else toast("Workout updated");
    } catch (e) {
      if (!quiet) toast(saveProblem(e), { tone: "error" });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const finish = () => {
    if (!draft) return;
    if (toRows(draft, new Date().toISOString()).sets.length === 0) {
      toast(draft.mode === "edit" ? "Tick at least one set, or delete the workout from its page." : "Tick at least one set, or discard the workout.", { tone: "error" });
      return;
    }
    // Keep the moment I tapped Finish as the end, even if it only saves later.
    const d = draft.mode === "new" ? { ...draft, endedAt: draft.endedAt ?? new Date().toISOString(), pendingSave: true, rest: null } : draft;
    setDraft(d);
    void save(d);
  };

  // A finished workout that couldn't be saved (no signal at the gym) saves itself as soon
  // as the phone is back online, or the next time the app is opened.
  const pending = draft?.pendingSave ? draft : null;
  useEffect(() => {
    if (!pending) return;
    const retry = () => {
      if (navigator.onLine && document.visibilityState === "visible") void save(pending, true);
    };
    const t = setTimeout(retry, 1500);
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    return () => {
      clearTimeout(t);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- retry only when the pending workout changes
  }, [pending?.id, pending?.endedAt]);

  const discard = () => {
    setOpen(false);
    setDraft(null);
    toast(draft?.mode === "edit" ? "Changes dropped" : "Workout discarded");
  };

  const value = useMemo(() => ({ draft, openWorkout, openStart, startWorkout, editWorkout, checkIn }), [draft, openWorkout, openStart, startWorkout, editWorkout, checkIn]);

  return (
    <GymContext value={value}>
      {children}
      {draft && !open && <ResumeBanner draft={draft} onResume={() => setOpen(true)} />}
      <AnimatePresence>
        {open && draft && today && (
          <WorkoutScreen
            key={draft.id}
            draft={draft}
            update={(fn) => setDraft(fn)}
            exercises={byId}
            history={history.data ?? []}
            restDefault={restDefault}
            today={today}
            onMinimize={() => setOpen(false)}
            onFinish={finish}
            onDiscard={discard}
            saving={saving}
          />
        )}
      </AnimatePresence>
      <StartSheet open={startOpen} onClose={() => setStartOpen(false)} onStart={startWorkout} onCheckIn={() => void checkIn(date ?? today ?? "")} />
      <SummarySheet summary={summary} exercises={byId} onClose={() => setSummary(null)} />
    </GymContext>
  );
}

export function useGym(): GymContextValue {
  const value = use(GymContext);
  if (!value) throw new Error("useGym must be used inside <GymProvider>");
  return value;
}

const SAVE_TIMEOUT_MS = 15_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("The network timed out")), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** What went wrong with a save, in plain words. */
function saveProblem(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  if (offline) return "No internet right now. Your workout is safe on this phone and saves by itself once you're back online.";
  if (/load failed|failed to fetch|network|internet|timed? ?out|abort/i.test(msg)) {
    // The phone says it's online, so include the technical reason (it helps find the cause).
    return `Couldn't reach the database (${msg.slice(0, 80)}). Your workout is safe on this phone; it tries again by itself.`;
  }
  if (/schema cache|does not exist|not find the table/i.test(msg)) return "Your database needs the stage 4 update first (SETUP.md, step 6). Your workout is safe on this phone.";
  return `Couldn't save (${msg.slice(0, 120)}). Your workout is safe on this phone; tap Finish to try again.`;
}

function ResumeBanner({ draft, onResume }: { draft: Draft; onResume: () => void }) {
  const now = useNow();
  const editing = draft.mode === "edit";
  return (
    <button
      type="button"
      onClick={onResume}
      data-testid="resume-banner"
      className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-30 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-gym px-4 py-3 text-left text-on-accent shadow-2xl"
    >
      <Dumbbell size={20} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{editing ? "Editing a workout" : draft.pendingSave ? "Workout waiting to save" : draft.name || "Workout in progress"}</span>
        <span className="tabular block text-[13px] opacity-80">
          {editing ? "Tap to finish editing" : draft.pendingSave ? "Saves by itself once you're online" : formatClock((now - Date.parse(draft.startedAt)) / 1000)}
        </span>
      </span>
      <span className="flex items-center gap-1 text-[15px] font-semibold">
        <Play size={16} aria-hidden /> Resume
      </span>
    </button>
  );
}

function StartSheet({ open, onClose, onStart, onCheckIn }: { open: boolean; onClose: () => void; onStart: (routineId?: string | null) => void; onCheckIn: () => void }) {
  const routines = useRoutines();
  const items = routines.data?.items ?? [];
  return (
    <Sheet open={open} onClose={onClose} title="Start workout" jp="稽古" testId="start-sheet">
      <div className="space-y-3">
        <button type="button" onClick={() => onStart(null)} className="flex h-14 w-full items-center gap-3 rounded-2xl bg-gym px-4 text-left text-[17px] font-semibold text-on-accent active:opacity-80" data-testid="start-empty">
          <Play size={20} aria-hidden /> Empty workout
        </button>
        {(routines.data?.routines.length ?? 0) > 0 && (
          <ul className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface-2" aria-label="Routines">
            {routines.data!.routines.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => onStart(r.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-3" data-testid="start-routine">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-semibold">{r.name}</span>
                    <span className="block text-[13px] text-label-3">{items.filter((i) => i.routine_id === r.id).length} exercises</span>
                  </span>
                  <Play size={18} className="text-gym" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={onCheckIn} className="flex w-full items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3 text-left active:bg-surface-3" data-testid="check-in">
          <CircleCheck size={22} className="shrink-0 text-steps" aria-hidden />
          <span>
            <span className="block text-[16px] font-semibold">Quick check-in</span>
            <span className="block text-[13px] text-label-3">Trained today but don&apos;t want to log the details</span>
          </span>
        </button>
      </div>
    </Sheet>
  );
}

const PR_TEXT: Record<PR["kind"], string> = { weight: "Heaviest weight", e1rm: "Best estimated 1RM", reps: "Most reps", time: "Longest time" };

function prValue(pr: PR, unit: (n: number) => string): string {
  if (pr.kind === "time") return `${formatClock(pr.value)} (was ${formatClock(pr.previous)})`;
  if (pr.kind === "reps") return `${pr.value} reps${pr.atWeight != null ? ` at ${kg(pr.atWeight)}` : ""} (was ${pr.previous})`;
  return `${unit(pr.value)} (was ${unit(pr.previous)})`;
}

/** After Finish: how long, how much, which muscles, and any personal records. */
function SummarySheet({ summary, exercises, onClose }: { summary: Summary | null; exercises: Map<string, Exercise>; onClose: () => void }) {
  const s = summary;
  const duration = s ? (Date.parse(s.rows.workout.ended_at ?? s.rows.workout.started_at) - Date.parse(s.rows.workout.started_at)) / 1000 : 0;
  const perMuscle = new Map<MuscleGroup, number>();
  for (const set of s?.sets ?? []) {
    const m = exercises.get(set.exerciseId)?.muscle_group;
    if (m) perMuscle.set(m, (perMuscle.get(m) ?? 0) + 1);
  }
  const total = s ? volume(s.sets) : 0;

  return (
    <Sheet open={!!s} onClose={onClose} title="Workout done" jp="お疲れ様" testId="workout-summary">
      {s && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <Figure label="Time" value={formatDuration(duration)} />
            <Figure label="Volume" value={`${Math.round(total).toLocaleString("en")} kg`} testId="summary-volume" />
            <Figure label="Sets" value={String(s.sets.length)} testId="summary-sets" />
          </div>

          {perMuscle.size > 0 && (
            <section aria-label="Sets per muscle group">
              <h3 className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-3">Sets per muscle</h3>
              <div className="flex flex-wrap gap-1.5">
                {[...perMuscle.entries()]
                  .sort((a, b) => b[1] - a[1])
                  .map(([m, count]) => (
                    <span key={m} className="rounded-full bg-surface-2 px-3 py-1.5 text-[14px]">
                      {MUSCLES[m].label} <Jp className="mx-0.5 text-[11px]">{MUSCLES[m].jp}</Jp> <b className="tabular">{count}</b>
                    </span>
                  ))}
              </div>
            </section>
          )}

          {s.prs.length > 0 ? (
            <section aria-label="Personal records" className="rounded-2xl bg-gym/12 p-4 ring-1 ring-gym/25" data-testid="summary-prs">
              <h3 className="mb-2 flex items-center gap-2 text-[16px] font-semibold">
                <Trophy size={18} className="text-gym" aria-hidden /> {s.prs.length === 1 ? "A new personal record" : `${s.prs.length} new personal records`} <Jp>自己ベスト</Jp>
              </h3>
              <ul className="space-y-1.5 text-[14px]">
                {s.prs.map((pr, i) => (
                  <li key={i} data-testid="pr-row">
                    <b>{exercises.get(pr.exerciseId)?.name ?? "Exercise"}</b>
                    <span className="block text-label-2">
                      {PR_TEXT[pr.kind]}: {prValue(pr, (n) => kg(Math.round(n * 10) / 10))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="px-1 text-[14px] text-label-2">Logged. Next time, these numbers show up as &ldquo;last time&rdquo; in each set.</p>
          )}
        </div>
      )}
    </Sheet>
  );
}

function Figure({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 px-2 py-3">
      <p className="text-[12px] text-label-2">{label}</p>
      <p className="mt-0.5 text-[18px] font-semibold" data-testid={testId}>
        {value}
      </p>
    </div>
  );
}
