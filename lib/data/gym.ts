/**
 * The gym log in Supabase: exercises, routines, workouts and their sets.
 * (No nested selects: each table is read on its own, which keeps queries simple.)
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SaveRows, WorkoutExerciseRow, WorkoutRow, WorkoutSetRow } from "@/lib/gym-draft";
import type { Equipment, Exercise, ExerciseKind, HistorySet, MuscleGroup } from "@/lib/gym";

export interface Routine {
  id: string;
  name: string;
  notes: string | null;
  sort_order: number;
  created_at: string;
}

export interface RoutineItem {
  id?: string;
  routine_id: string;
  exercise_id: string;
  sort_order: number;
  target_sets: number;
  target_reps: number | null;
  rest_s: number | null;
}

function check<T>(result: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (result.error) throw Object.assign(new Error(result.error.message), { code: result.error.code });
  return result.data as T;
}

const n = (v: unknown) => (v == null ? null : Number(v));

// ───────────────────────────── exercises ─────────────────────────────

export async function fetchExercises(sb: SupabaseClient): Promise<Exercise[]> {
  return check(await sb.from("exercises").select("id,user_id,name,muscle_group,equipment,kind").order("name")) as Exercise[];
}

export async function createExercise(sb: SupabaseClient, e: { name: string; muscle_group: MuscleGroup; equipment: Equipment; kind: ExerciseKind }): Promise<Exercise> {
  return check(await sb.from("exercises").insert(e).select("id,user_id,name,muscle_group,equipment,kind").single()) as Exercise;
}

export async function deleteExercise(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("exercises").delete().eq("id", id).select("id"));
}

// ───────────────────────────── routines ─────────────────────────────

export async function fetchRoutines(sb: SupabaseClient): Promise<{ routines: Routine[]; items: RoutineItem[] }> {
  const routines = check(await sb.from("routines").select("id,name,notes,sort_order,created_at").order("created_at")) as Routine[];
  const items = check(await sb.from("routine_exercises").select("id,routine_id,exercise_id,sort_order,target_sets,target_reps,rest_s").order("sort_order")) as RoutineItem[];
  return { routines, items: items.map((i) => ({ ...i, target_sets: Number(i.target_sets), target_reps: n(i.target_reps), rest_s: n(i.rest_s) })) };
}

/** Saves a routine and replaces its exercises. */
export async function saveRoutine(sb: SupabaseClient, routine: { id: string; name: string; notes: string | null }, items: Omit<RoutineItem, "routine_id" | "id">[]): Promise<void> {
  check(await sb.from("routines").upsert(routine, { onConflict: "id" }).select("id"));
  check(await sb.from("routine_exercises").delete().eq("routine_id", routine.id).select("id"));
  if (items.length) check(await sb.from("routine_exercises").insert(items.map((i, idx) => ({ ...i, routine_id: routine.id, sort_order: idx }))).select("id"));
}

export async function deleteRoutine(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("routines").delete().eq("id", id).select("id"));
}

// ───────────────────────────── workouts ─────────────────────────────

const WORKOUT_COLUMNS = "id,workout_date,started_at,ended_at,routine_id,name,notes,kind,status";

export async function fetchWorkouts(sb: SupabaseClient): Promise<WorkoutRow[]> {
  return check(await sb.from("workouts").select(WORKOUT_COLUMNS).order("started_at", { ascending: false }).limit(2000)) as WorkoutRow[];
}

export async function fetchWorkoutRows(sb: SupabaseClient, workoutId: string): Promise<SaveRows> {
  const rows = check(await sb.from("workouts").select(WORKOUT_COLUMNS).eq("id", workoutId).limit(1)) as WorkoutRow[];
  if (!rows[0]) throw new Error("That workout wasn't found.");
  const exercises = check(await sb.from("workout_exercises").select("id,workout_id,exercise_id,sort_order,notes").eq("workout_id", workoutId).order("sort_order")) as WorkoutExerciseRow[];
  const ids = exercises.map((e) => e.id);
  const sets = ids.length
    ? (check(await sb.from("workout_sets").select("id,workout_exercise_id,sort_order,weight_kg,reps,duration_s,distance_m,rpe,completed_at").in("workout_exercise_id", ids).order("sort_order")) as WorkoutSetRow[])
    : [];
  return {
    workout: rows[0],
    exercises,
    sets: sets.map((s) => ({ ...s, weight_kg: n(s.weight_kg), reps: n(s.reps), duration_s: n(s.duration_s), distance_m: n(s.distance_m), rpe: n(s.rpe) })),
  };
}

/**
 * Saves a workout and everything in it. Safe to repeat (every row has its own id), so a
 * failed save can simply be tried again. When editing, removed sets/exercises are deleted.
 */
export async function saveWorkout(sb: SupabaseClient, rows: SaveRows): Promise<void> {
  check(await sb.from("workouts").upsert(rows.workout, { onConflict: "id" }).select("id"));
  if (rows.exercises.length) check(await sb.from("workout_exercises").upsert(rows.exercises, { onConflict: "id" }).select("id"));
  if (rows.sets.length) check(await sb.from("workout_sets").upsert(rows.sets, { onConflict: "id" }).select("id"));
  const exIds = rows.exercises.map((e) => e.id);
  const setIds = rows.sets.map((s) => s.id);
  if (exIds.length) {
    const keepSets = setIds.length ? `(${setIds.join(",")})` : "(00000000-0000-0000-0000-000000000000)";
    check(await sb.from("workout_sets").delete().in("workout_exercise_id", exIds).not("id", "in", keepSets).select("id"));
  }
  const keepEx = exIds.length ? `(${exIds.join(",")})` : "(00000000-0000-0000-0000-000000000000)";
  check(await sb.from("workout_exercises").delete().eq("workout_id", rows.workout.id).not("id", "in", keepEx).select("id"));
}

export async function deleteWorkout(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("workouts").delete().eq("id", id).select("id"));
}

/** The quick "Gym ✓" for a day I trained without logging the details. */
export async function checkIn(sb: SupabaseClient, date: string, id: string): Promise<void> {
  const now = new Date().toISOString();
  check(await sb.from("workouts").insert({ id, workout_date: date, started_at: now, ended_at: now, kind: "checkin", status: "finished" }).select("id"));
}

// ───────────────────────────── history ─────────────────────────────

/** Every completed set from finished workouts, oldest first. */
export async function fetchSetHistory(sb: SupabaseClient): Promise<HistorySet[]> {
  const rows = check(await sb.from("set_history").select("set_id,workout_id,workout_date,started_at,exercise_id,sort_order,weight_kg,reps,duration_s,distance_m,rpe").order("started_at").limit(20000)) as HistorySet[];
  return rows.map((r) => ({ ...r, weight_kg: n(r.weight_kg), reps: n(r.reps), duration_s: n(r.duration_s), distance_m: n(r.distance_m), rpe: n(r.rpe) }));
}

export async function saveRestTimer(sb: SupabaseClient, seconds: number): Promise<void> {
  check(await sb.from("profiles").upsert({ rest_timer_s: seconds }, { onConflict: "user_id" }).select("user_id"));
}
