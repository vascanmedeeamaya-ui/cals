/**
 * Turning my data into files I can keep: CSV for spreadsheets, JSON for everything.
 * Pure functions (tested in export.test.ts).
 */

type Row = Record<string, unknown>;
export interface Column {
  key: string;
  header: string;
}

/**
 * One CSV cell. Quotes when needed (commas, quotes, line breaks), and stops text that
 * starts with = + - @ from being run as a formula when opened in a spreadsheet.
 */
export function csvCell(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "yes" : "no";
  let s = typeof value === "string" ? value : JSON.stringify(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: Row[], columns: Column[]): string {
  const lines = [columns.map((c) => csvCell(c.header)).join(","), ...rows.map((r) => columns.map((c) => csvCell(r[c.key])).join(","))];
  return lines.join("\r\n") + "\r\n";
}

const byDate = (key: string) => (a: Row, b: Row) => String(a[key] ?? "").localeCompare(String(b[key] ?? ""));

/** The food log, with each meal's name. */
export function foodLogCsv(entries: Row[], mealSlots: Row[]): string {
  const meals = new Map(mealSlots.map((m) => [m.id, m.name]));
  const rows = [...entries].sort((a, b) => byDate("log_date")(a, b) || byDate("created_at")(a, b)).map((e) => ({ ...e, meal: meals.get(e.meal_slot_id) ?? "" }));
  return toCsv(rows, [
    { key: "log_date", header: "date" },
    { key: "meal", header: "meal" },
    { key: "name", header: "food" },
    { key: "brand", header: "brand" },
    { key: "amount", header: "amount" },
    { key: "unit", header: "unit" },
    { key: "grams", header: "grams" },
    { key: "kcal", header: "kcal" },
    { key: "protein_g", header: "protein_g" },
    { key: "carbs_g", header: "carbs_g" },
    { key: "fat_g", header: "fat_g" },
    { key: "fiber_g", header: "fiber_g" },
    { key: "sugar_g", header: "sugar_g" },
    { key: "satfat_g", header: "satfat_g" },
    { key: "sodium_mg", header: "sodium_mg" },
    { key: "source", header: "how_logged" },
    { key: "is_ai_estimate", header: "ai_estimate" },
  ]);
}

export function weightCsv(weighIns: Row[]): string {
  return toCsv([...weighIns].sort(byDate("measured_on")), [
    { key: "measured_on", header: "date" },
    { key: "weight_kg", header: "weight_kg" },
    { key: "source", header: "source" },
  ]);
}

export function stepsCsv(steps: Row[]): string {
  return toCsv([...steps].sort(byDate("day")), [
    { key: "day", header: "date" },
    { key: "steps", header: "steps" },
    { key: "source", header: "source" },
  ]);
}

/** Every set, one row each, with its workout and exercise. Check-ins get one row. */
export function workoutsCsv(workouts: Row[], workoutExercises: Row[], sets: Row[], exercises: Row[]): string {
  const exName = new Map(exercises.map((e) => [e.id, e.name]));
  const rows: Row[] = [];
  for (const w of [...workouts].sort(byDate("started_at"))) {
    const base = { date: w.workout_date, workout: w.kind === "checkin" ? "Gym ✓ check-in" : (w.name ?? "Workout") };
    if (w.kind === "checkin") {
      rows.push(base);
      continue;
    }
    const wes = workoutExercises.filter((we) => we.workout_id === w.id).sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
    for (const we of wes) {
      const ss = sets.filter((s) => s.workout_exercise_id === we.id).sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
      ss.forEach((s, i) => rows.push({ ...base, exercise: exName.get(we.exercise_id) ?? "", set: i + 1, weight_kg: s.weight_kg, reps: s.reps, duration_s: s.duration_s, distance_m: s.distance_m, rpe: s.rpe }));
    }
  }
  return toCsv(rows, [
    { key: "date", header: "date" },
    { key: "workout", header: "workout" },
    { key: "exercise", header: "exercise" },
    { key: "set", header: "set" },
    { key: "weight_kg", header: "weight_kg" },
    { key: "reps", header: "reps" },
    { key: "duration_s", header: "duration_s" },
    { key: "distance_m", header: "distance_m" },
    { key: "rpe", header: "rpe" },
  ]);
}
