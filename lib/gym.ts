/**
 * The gym log's maths: estimated one-rep max, volume, "last time", PRs, durations.
 * Pure functions (unit-tested in gym.test.ts).
 */

export type ExerciseKind = "weight_reps" | "bodyweight_reps" | "timed";
export type MuscleGroup = "chest" | "back" | "shoulders" | "biceps" | "triceps" | "forearms" | "quads" | "hamstrings" | "glutes" | "calves" | "core" | "full_body" | "cardio";
export type Equipment = "barbell" | "dumbbell" | "machine" | "cable" | "bodyweight" | "kettlebell" | "band" | "smith" | "ez_bar" | "other";

export interface Exercise {
  id: string;
  /** Null for the shared library. */
  user_id: string | null;
  name: string;
  muscle_group: MuscleGroup;
  equipment: Equipment;
  kind: ExerciseKind;
}

export const MUSCLES: Record<MuscleGroup, { label: string; jp: string }> = {
  chest: { label: "Chest", jp: "胸" },
  back: { label: "Back", jp: "背中" },
  shoulders: { label: "Shoulders", jp: "肩" },
  biceps: { label: "Biceps", jp: "二頭筋" },
  triceps: { label: "Triceps", jp: "三頭筋" },
  forearms: { label: "Forearms", jp: "前腕" },
  quads: { label: "Quads", jp: "大腿四頭筋" },
  hamstrings: { label: "Hamstrings", jp: "ハムストリング" },
  glutes: { label: "Glutes", jp: "臀部" },
  calves: { label: "Calves", jp: "ふくらはぎ" },
  core: { label: "Core", jp: "体幹" },
  full_body: { label: "Full body", jp: "全身" },
  cardio: { label: "Cardio", jp: "有酸素" },
};

export const EQUIPMENT: Record<Equipment, string> = {
  barbell: "Barbell",
  dumbbell: "Dumbbell",
  machine: "Machine",
  cable: "Cable",
  bodyweight: "Bodyweight",
  kettlebell: "Kettlebell",
  band: "Band",
  smith: "Smith machine",
  ez_bar: "EZ bar",
  other: "Other",
};

export const KINDS: Record<ExerciseKind, string> = {
  weight_reps: "Weight × reps",
  bodyweight_reps: "Reps (bodyweight)",
  timed: "Time (and distance)",
};

/** One completed set from a finished workout (the set_history view). */
export interface HistorySet {
  set_id: string;
  workout_id: string;
  workout_date: string;
  started_at: string;
  exercise_id: string;
  sort_order: number;
  weight_kg: number | null;
  reps: number | null;
  duration_s: number | null;
  distance_m: number | null;
  rpe: number | null;
}

/** A set's numbers (from history or the workout in progress). */
export interface SetValues {
  weight: number | null;
  reps: number | null;
  durationS: number | null;
  distanceM: number | null;
}

/** Estimated one-rep max (Epley): weight × (1 + reps / 30). A single is just the weight. */
export function e1rm(weight: number | null, reps: number | null): number | null {
  if (!weight || !reps || weight <= 0 || reps <= 0) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

/** Weight × reps, added up (sets without both don't count). */
export function volume(sets: Array<Pick<SetValues, "weight" | "reps">>): number {
  return sets.reduce((sum, s) => sum + (s.weight && s.reps ? s.weight * s.reps : 0), 0);
}

export const fromHistory = (h: HistorySet): SetValues => ({ weight: h.weight_kg, reps: h.reps, durationS: h.duration_s, distanceM: h.distance_m });

/** The sets of the most recent workout with this exercise (optionally ignoring one workout). */
export function lastSession(history: HistorySet[], exerciseId: string, excludeWorkoutId?: string): HistorySet[] {
  let latest: HistorySet | null = null;
  for (const h of history) {
    if (h.exercise_id !== exerciseId || h.workout_id === excludeWorkoutId) continue;
    if (!latest || h.started_at > latest.started_at) latest = h;
  }
  if (!latest) return [];
  return history.filter((h) => h.workout_id === latest.workout_id && h.exercise_id === exerciseId).sort((a, b) => a.sort_order - b.sort_order);
}

export interface Bests {
  heaviest: number | null;
  bestE1rm: number | null;
  mostReps: number | null;
  /** Most reps done at each weight (key: kg). */
  repsAtWeight: Map<number, number>;
  longestS: number | null;
}

export function bests(sets: SetValues[]): Bests {
  const out: Bests = { heaviest: null, bestE1rm: null, mostReps: null, repsAtWeight: new Map(), longestS: null };
  for (const s of sets) {
    if (s.weight && s.weight > 0 && s.reps && s.reps > 0) {
      out.heaviest = Math.max(out.heaviest ?? 0, s.weight);
      out.bestE1rm = Math.max(out.bestE1rm ?? 0, e1rm(s.weight, s.reps) ?? 0);
      out.repsAtWeight.set(s.weight, Math.max(out.repsAtWeight.get(s.weight) ?? 0, s.reps));
    }
    if (s.reps && s.reps > 0) out.mostReps = Math.max(out.mostReps ?? 0, s.reps);
    if (s.durationS && s.durationS > 0) out.longestS = Math.max(out.longestS ?? 0, s.durationS);
  }
  return out;
}

export type PrKind = "weight" | "e1rm" | "reps" | "time";

export interface PR {
  exerciseId: string;
  kind: PrKind;
  /** The new best (kg, kg, reps or seconds). */
  value: number;
  previous: number;
  /** For "reps": the weight it was done at (null for bodyweight). */
  atWeight: number | null;
}

/**
 * New personal records in this workout, against everything before it.
 * The first time I do an exercise sets a baseline, not a PR.
 */
export function findPRs(sessionSets: Array<SetValues & { exerciseId: string }>, history: HistorySet[], kinds: Map<string, ExerciseKind>): PR[] {
  const out: PR[] = [];
  const byExercise = new Map<string, SetValues[]>();
  for (const s of sessionSets) byExercise.set(s.exerciseId, [...(byExercise.get(s.exerciseId) ?? []), s]);

  for (const [exerciseId, sets] of byExercise) {
    const past = history.filter((h) => h.exercise_id === exerciseId).map(fromHistory);
    if (past.length === 0) continue;
    const before = bests(past);
    const now = bests(sets);
    const kind = kinds.get(exerciseId) ?? "weight_reps";

    if (kind === "timed") {
      if (now.longestS != null && before.longestS != null && now.longestS > before.longestS) out.push({ exerciseId, kind: "time", value: now.longestS, previous: before.longestS, atWeight: null });
      continue;
    }
    if (now.heaviest != null && before.heaviest != null && now.heaviest > before.heaviest) {
      out.push({ exerciseId, kind: "weight", value: now.heaviest, previous: before.heaviest, atWeight: null });
    }
    if (now.bestE1rm != null && before.bestE1rm != null && now.bestE1rm > before.bestE1rm + 0.05) {
      out.push({ exerciseId, kind: "e1rm", value: now.bestE1rm, previous: before.bestE1rm, atWeight: null });
    }
    if (kind === "bodyweight_reps" && now.heaviest == null) {
      if (now.mostReps != null && before.mostReps != null && now.mostReps > before.mostReps) out.push({ exerciseId, kind: "reps", value: now.mostReps, previous: before.mostReps, atWeight: null });
      continue;
    }
    // Most reps at a weight I've lifted before (the biggest improvement, if several).
    let best: PR | null = null;
    for (const [w, reps] of now.repsAtWeight) {
      const prev = before.repsAtWeight.get(w);
      if (prev != null && reps > prev && (!best || reps - prev > best.value - best.previous)) best = { exerciseId, kind: "reps", value: reps, previous: prev, atWeight: w };
    }
    if (best) out.push(best);
  }
  return out;
}

export interface SessionPoint {
  workoutId: string;
  date: string;
  /** Best estimated 1RM that day (null for exercises without weight). */
  e1rm: number | null;
  topWeight: number | null;
  topReps: number | null;
  volume: number;
}

/** One point per workout for an exercise, oldest first: for its chart. */
export function sessionPoints(history: HistorySet[], exerciseId: string): SessionPoint[] {
  const byWorkout = new Map<string, HistorySet[]>();
  for (const h of history) {
    if (h.exercise_id !== exerciseId) continue;
    byWorkout.set(h.workout_id, [...(byWorkout.get(h.workout_id) ?? []), h]);
  }
  const points = [...byWorkout.values()].map((sets) => {
    const values = sets.map(fromHistory);
    let top: SetValues | null = null;
    for (const v of values) {
      if (!v.weight || !v.reps) continue;
      if (!top || v.weight > (top.weight ?? 0) || (v.weight === top.weight && v.reps > (top.reps ?? 0))) top = v;
    }
    const point: SessionPoint = { workoutId: sets[0].workout_id, date: sets[0].workout_date, e1rm: bests(values).bestE1rm, topWeight: top?.weight ?? null, topReps: top?.reps ?? null, volume: volume(values) };
    return { point, started: sets[0].started_at };
  });
  return points.sort((a, b) => (a.started < b.started ? -1 : 1)).map((p) => p.point);
}

// ───────────────────────────── formatting ─────────────────────────────

/** "52 min", "1 h 05 min". */
export function formatDuration(seconds: number): string {
  const mins = Math.max(0, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} min`;
}

/** "4:32", "1:05:03". */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** "1:30" → 90 s, "1:02:00" → 3720 s, "45" → 45 minutes. Null if it isn't a time. */
export function parseClock(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(Number(t) * 60);
  const parts = t.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n >= 60)) return null;
  return nums.reduce((total, n) => total * 60 + n, 0);
}

/** "72,5" / "72.5" → 72.5; empty or not a number → null. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** "60 kg", "62.5 kg" (no trailing zeros). */
export const kg = (n: number) => `${Number(n.toFixed(2))} kg`;

/** A set in a few characters: "60 × 8", "× 12", "1:30", "5:00 · 1.2 km". */
export function describeSet(s: SetValues, kind: ExerciseKind): string {
  if (kind === "timed") {
    const t = s.durationS != null ? formatClock(s.durationS) : "—";
    return s.distanceM ? `${t} · ${Number((s.distanceM / 1000).toFixed(2))} km` : t;
  }
  const reps = s.reps ?? "—";
  if (kind === "bodyweight_reps" && !s.weight) return `× ${reps}`;
  return `${s.weight != null ? Number(s.weight.toFixed(2)) : "—"} × ${reps}`;
}
