/**
 * The workout in progress, as plain data. It's saved on the phone after every change
 * (so it survives closing the app or locking the phone) and sent to the database when
 * I tap Finish. Every change is a pure function here (unit-tested in gym-draft.test.ts).
 */
import { parseClock, parseNumber, type ExerciseKind, type SetValues } from "./gym";

export interface DraftSet {
  id: string;
  /** What I typed (kept as text so editing feels natural). */
  weight: string;
  reps: string;
  time: string;
  distance: string;
  rpe: number | null;
  done: boolean;
  completedAt: string | null;
  /** Last time's set in this position: shown as the placeholder, used if I just tap ✓. */
  prev: SetValues | null;
}

export interface DraftExercise {
  id: string;
  exerciseId: string;
  kind: ExerciseKind;
  notes: string;
  /** Rest after each set (falls back to my default). */
  restS: number | null;
  /** From the routine, shown as the reps placeholder when there's no "last time". */
  targetReps: number | null;
  sets: DraftSet[];
}

export interface Draft {
  id: string;
  /** "edit" when changing a workout that's already saved. */
  mode: "new" | "edit";
  date: string;
  startedAt: string;
  endedAt: string | null;
  routineId: string | null;
  name: string;
  notes: string;
  exercises: DraftExercise[];
  /** The rest timer, as wall-clock times so it stays right in the background. */
  rest: { startedAt: string; endsAt: string } | null;
  /** I tapped Finish but it couldn't be saved yet (e.g. no signal): save it as soon as possible. */
  pendingSave?: boolean;
}

export type NewId = () => string;

export function newDraft(o: { id: string; now: string; date: string; name?: string; routineId?: string | null }): Draft {
  return { id: o.id, mode: "new", date: o.date, startedAt: o.now, endedAt: null, routineId: o.routineId ?? null, name: o.name ?? "", notes: "", exercises: [], rest: null };
}

const blankSet = (id: string, prev: SetValues | null): DraftSet => ({ id, weight: "", reps: "", time: "", distance: "", rpe: null, done: false, completedAt: null, prev });

export interface AddExercise {
  exerciseId: string;
  kind: ExerciseKind;
  /** Last time's sets, in order. */
  previous: SetValues[];
  targetSets?: number | null;
  targetReps?: number | null;
  restS?: number | null;
}

/** Adds an exercise with as many sets as last time (or the routine's target, or 3). */
export function addExercise(draft: Draft, a: AddExercise, newId: NewId): Draft {
  const count = a.targetSets ?? (a.previous.length || 3);
  const sets = Array.from({ length: count }, (_, i) => blankSet(newId(), a.previous[i] ?? a.previous.at(-1) ?? null));
  return {
    ...draft,
    exercises: [...draft.exercises, { id: newId(), exerciseId: a.exerciseId, kind: a.kind, notes: "", restS: a.restS ?? null, targetReps: a.targetReps ?? null, sets }],
  };
}

function mapExercise(draft: Draft, exId: string, fn: (e: DraftExercise) => DraftExercise): Draft {
  return { ...draft, exercises: draft.exercises.map((e) => (e.id === exId ? fn(e) : e)) };
}

/** Another set, using the one before it as the placeholder. */
export function addSet(draft: Draft, exId: string, newId: NewId): Draft {
  return mapExercise(draft, exId, (e) => {
    const last = e.sets.at(-1);
    const prev = last ? (last.done ? valuesOf(last, e.kind) : last.prev) : null;
    return { ...e, sets: [...e.sets, blankSet(newId(), prev)] };
  });
}

export function updateSet(draft: Draft, exId: string, setId: string, patch: Partial<Pick<DraftSet, "weight" | "reps" | "time" | "distance" | "rpe">>): Draft {
  return mapExercise(draft, exId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }));
}

export function removeSet(draft: Draft, exId: string, setId: string): Draft {
  return mapExercise(draft, exId, (e) => ({ ...e, sets: e.sets.filter((s) => s.id !== setId) }));
}

export function removeExercise(draft: Draft, exId: string): Draft {
  return { ...draft, exercises: draft.exercises.filter((e) => e.id !== exId) };
}

export function moveExercise(draft: Draft, exId: string, direction: -1 | 1): Draft {
  const i = draft.exercises.findIndex((e) => e.id === exId);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= draft.exercises.length) return draft;
  const list = [...draft.exercises];
  [list[i], list[j]] = [list[j], list[i]];
  return { ...draft, exercises: list };
}

export function setExerciseNotes(draft: Draft, exId: string, notes: string): Draft {
  return mapExercise(draft, exId, (e) => ({ ...e, notes }));
}

/** The numbers a set stands for: what I typed, or last time's where I left a box empty. */
export function valuesOf(s: DraftSet, kind: ExerciseKind): SetValues {
  const typed = (text: string, parse: (t: string) => number | null, fallback: number | null | undefined) => (text.trim() ? parse(text) : (fallback ?? null));
  if (kind === "timed") {
    const km = typed(s.distance, parseNumber, null);
    return {
      weight: null,
      reps: null,
      durationS: typed(s.time, parseClock, s.prev?.durationS),
      distanceM: s.distance.trim() ? (km != null ? km * 1000 : null) : (s.prev?.distanceM ?? null),
    };
  }
  return {
    weight: typed(s.weight, parseNumber, s.prev?.weight),
    reps: typed(s.reps, (t) => {
      const n = parseNumber(t);
      return n != null && Number.isInteger(n) ? n : null;
    }, s.prev?.reps),
    durationS: null,
    distanceM: null,
  };
}

/** Why a set can't be ticked yet (null if it can). */
export function setProblem(s: DraftSet, kind: ExerciseKind, targetReps: number | null): string | null {
  const v = valuesOf({ ...s, prev: s.prev ?? (targetReps ? { weight: null, reps: targetReps, durationS: null, distanceM: null } : null) }, kind);
  if (kind === "timed") return v.durationS && v.durationS > 0 ? null : "Enter a time, like 1:30";
  if (s.weight.trim() && parseNumber(s.weight) == null) return "Check the weight";
  if (s.reps.trim() && v.reps == null) return "Reps must be a whole number";
  if (!v.reps || v.reps <= 0) return "Enter the reps";
  if (kind === "weight_reps" && v.weight == null) return "Enter the weight";
  return null;
}

/**
 * Ticks a set: empty boxes take last time's numbers, so repeating it is one tap.
 * Ticking a done set un-ticks it. Starts the rest timer when a set is done.
 */
export function toggleSet(draft: Draft, exId: string, setId: string, now: string, restS: number): { draft: Draft; error: string | null } {
  const ex = draft.exercises.find((e) => e.id === exId);
  const set = ex?.sets.find((s) => s.id === setId);
  if (!ex || !set) return { draft, error: null };
  if (set.done) {
    return { draft: mapExercise(draft, exId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, done: false, completedAt: null } : s)) })), error: null };
  }
  const problem = setProblem(set, ex.kind, ex.targetReps);
  if (problem) return { draft, error: problem };
  const withTarget = { ...set, prev: set.prev ?? (ex.targetReps ? { weight: null, reps: ex.targetReps, durationS: null, distanceM: null } : null) };
  const v = valuesOf(withTarget, ex.kind);
  const filled: DraftSet = {
    ...set,
    weight: ex.kind === "timed" ? "" : v.weight != null ? String(v.weight) : "",
    reps: ex.kind === "timed" ? "" : v.reps != null ? String(v.reps) : "",
    time: ex.kind === "timed" && v.durationS != null ? formatTime(v.durationS) : set.time,
    distance: ex.kind === "timed" && v.distanceM != null ? String(Number((v.distanceM / 1000).toFixed(3))) : set.distance,
    done: true,
    completedAt: now,
  };
  const next = mapExercise(draft, exId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? filled : s)) }));
  // Still lifting: a Finish that couldn't save yet no longer stands.
  const resumed = draft.mode === "new" ? { ...next, endedAt: null, pendingSave: false } : next;
  return { draft: startRest(resumed, now, ex.restS ?? restS), error: null };
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return `${m}:${String(seconds % 60).padStart(2, "0")}`;
}

export function startRest(draft: Draft, now: string, seconds: number): Draft {
  return { ...draft, rest: { startedAt: now, endsAt: new Date(Date.parse(now) + seconds * 1000).toISOString() } };
}

/** Adds (or takes away) time; never ends before now. */
export function adjustRest(draft: Draft, deltaS: number, now: string): Draft {
  if (!draft.rest) return draft;
  const ends = Math.max(Date.parse(now), Date.parse(draft.rest.endsAt) + deltaS * 1000);
  return { ...draft, rest: { ...draft.rest, endsAt: new Date(ends).toISOString() } };
}

export function stopRest(draft: Draft): Draft {
  return { ...draft, rest: null };
}

/** Seconds of rest left (0 when over, null without a timer). */
export function restLeft(draft: Draft, nowMs: number): number | null {
  if (!draft.rest) return null;
  return Math.max(0, Math.ceil((Date.parse(draft.rest.endsAt) - nowMs) / 1000));
}

export interface DraftProgress {
  done: number;
  total: number;
}

export function progress(draft: Draft): DraftProgress {
  const sets = draft.exercises.flatMap((e) => e.sets);
  return { done: sets.filter((s) => s.done).length, total: sets.length };
}

/** The done sets with their numbers, for the summary and PRs. */
export function doneSets(draft: Draft): Array<SetValues & { exerciseId: string; rpe: number | null }> {
  return draft.exercises.flatMap((e) => e.sets.filter((s) => s.done).map((s) => ({ ...valuesOf(s, e.kind), exerciseId: e.exerciseId, rpe: s.rpe })));
}

// ───────────────────────────── to and from the database ─────────────────────────────

export interface WorkoutRow {
  id: string;
  workout_date: string;
  started_at: string;
  ended_at: string | null;
  routine_id: string | null;
  name: string | null;
  notes: string | null;
  kind: "full" | "checkin";
  status: "in_progress" | "finished";
}

export interface WorkoutExerciseRow {
  id: string;
  workout_id: string;
  exercise_id: string;
  sort_order: number;
  notes: string | null;
}

export interface WorkoutSetRow {
  id: string;
  workout_exercise_id: string;
  sort_order: number;
  weight_kg: number | null;
  reps: number | null;
  duration_s: number | null;
  distance_m: number | null;
  rpe: number | null;
  completed_at: string | null;
}

export interface SaveRows {
  workout: WorkoutRow;
  exercises: WorkoutExerciseRow[];
  sets: WorkoutSetRow[];
}

/** Only done sets are saved; an exercise with none is left out. */
export function toRows(draft: Draft, now: string): SaveRows {
  const exercises: WorkoutExerciseRow[] = [];
  const sets: WorkoutSetRow[] = [];
  draft.exercises.forEach((e) => {
    const done = e.sets.filter((s) => s.done);
    if (done.length === 0) return;
    exercises.push({ id: e.id, workout_id: draft.id, exercise_id: e.exerciseId, sort_order: exercises.length, notes: e.notes.trim() || null });
    done.forEach((s, i) => {
      const v = valuesOf(s, e.kind);
      sets.push({ id: s.id, workout_exercise_id: e.id, sort_order: i, weight_kg: v.weight, reps: v.reps, duration_s: v.durationS, distance_m: v.distanceM, rpe: s.rpe, completed_at: s.completedAt ?? now });
    });
  });
  return {
    workout: {
      id: draft.id,
      workout_date: draft.date,
      started_at: draft.startedAt,
      ended_at: draft.endedAt ?? (now > draft.startedAt ? now : draft.startedAt),
      routine_id: draft.routineId,
      name: draft.name.trim() || null,
      notes: draft.notes.trim() || null,
      kind: "full",
      status: "finished",
    },
    exercises,
    sets,
  };
}

/** A saved workout back into a draft, to edit it. */
export function fromRows(rows: SaveRows, kinds: Map<string, ExerciseKind>): Draft {
  const exercises = [...rows.exercises]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((e): DraftExercise => {
      const kind = kinds.get(e.exercise_id) ?? "weight_reps";
      const sets = rows.sets
        .filter((s) => s.workout_exercise_id === e.id)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((s): DraftSet => ({
          id: s.id,
          weight: s.weight_kg != null ? String(Number(s.weight_kg)) : "",
          reps: s.reps != null ? String(s.reps) : "",
          time: s.duration_s != null ? formatTime(Number(s.duration_s)) : "",
          distance: s.distance_m != null ? String(Number((Number(s.distance_m) / 1000).toFixed(3))) : "",
          rpe: s.rpe != null ? Number(s.rpe) : null,
          done: s.completed_at != null,
          completedAt: s.completed_at,
          prev: null,
        }));
      return { id: e.id, exerciseId: e.exercise_id, kind, notes: e.notes ?? "", restS: null, targetReps: null, sets };
    });
  return {
    id: rows.workout.id,
    mode: "edit",
    date: rows.workout.workout_date,
    startedAt: rows.workout.started_at,
    endedAt: rows.workout.ended_at,
    routineId: rows.workout.routine_id,
    name: rows.workout.name ?? "",
    notes: rows.workout.notes ?? "",
    exercises,
    rest: null,
  };
}
