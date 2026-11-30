/**
 * A small in-memory stand-in for Supabase (login + the database REST API), so the
 * end-to-end tests can run the real app without a real Supabase project.
 * It mirrors what the migrations do: default meals, the "recent foods" trigger,
 * one cached copy per Open Food Facts / USDA food.
 */
import type { Page, Route } from "@playwright/test";

export const SUPABASE = "https://karori-e2e.supabase.co";
export const EMAIL = "me@example.com";
export const PASSWORD = "correct-horse-battery";

type Row = Record<string, unknown>;
export type Tables = Record<"meal_slots" | "foods" | "log_entries" | "saved_meals" | "saved_meal_items" | "profiles" | "goal_history" | "weigh_ins" | "day_status" | "steps_daily" | "api_tokens" | "exercises" | "routines" | "routine_exercises" | "workouts" | "workout_exercises" | "workout_sets" | "ai_usage" | "tdee_estimates", Row[]>;

function fakeJwt(payload: Record<string, unknown>): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.signature`;
}

const now = () => Math.floor(Date.now() / 1000);
export const USER = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: EMAIL,
  app_metadata: { provider: "email" },
  user_metadata: {},
  created_at: new Date().toISOString(),
};
const session = () => ({
  access_token: fakeJwt({ sub: USER.id, email: EMAIL, exp: now() + 3600, aud: "authenticated", role: "authenticated" }),
  token_type: "bearer",
  expires_in: 3600,
  expires_at: now() + 3600,
  refresh_token: "fake-refresh-token",
  user: USER,
});

let idCounter = 0;
const uuid = () => `00000000-0000-4000-9000-${String(++idCounter).padStart(12, "0")}`;

/** Parses a PostgREST filter like "eq.2026-11-29", "in.(a,b)", "not.is.null", "ilike.%oat%". */
function matches(value: unknown, filter: string): boolean {
  if (filter.startsWith("not.")) return !matches(value, filter.slice(4));
  const dot = filter.indexOf(".");
  const op = filter.slice(0, dot);
  const arg = filter.slice(dot + 1);
  switch (op) {
    case "eq":
      return String(value) === arg;
    case "neq":
      return String(value) !== arg;
    case "gte":
      return value != null && String(value) >= arg;
    case "lte":
      return value != null && String(value) <= arg;
    case "gt":
      return value != null && String(value) > arg;
    case "lt":
      return value != null && String(value) < arg;
    case "is":
      return arg === "null" ? value == null : String(value) === arg;
    case "in":
      return arg
        .replace(/^\(|\)$/g, "")
        .split(",")
        .map((v) => v.replace(/^"|"$/g, ""))
        .includes(String(value));
    case "ilike": {
      const re = new RegExp(`^${arg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*")}$`, "i");
      return value != null && re.test(String(value));
    }
    default:
      throw new Error(`fake supabase: unsupported filter ${filter}`);
  }
}

function applyQuery(rows: Row[], params: URLSearchParams): Row[] {
  let out = rows.filter((row) => {
    for (const [key, val] of params) {
      if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(key)) continue;
      if (key === "or") {
        const parts = val.replace(/^\(|\)$/g, "").split(",");
        if (!parts.some((p) => { const i = p.indexOf("."); return matches(row[p.slice(0, i)], p.slice(i + 1)); })) return false;
        continue;
      }
      if (!matches(row[key], val)) return false;
    }
    return true;
  });
  const order = params.get("order");
  if (order) {
    const [col, dir = "asc", nulls] = order.split(",")[0].split(".");
    out = [...out].sort((a, b) => {
      const av = a[col] as string | number | null;
      const bv = b[col] as string | number | null;
      if (av == null && bv == null) return 0;
      if (av == null) return nulls === "nullsfirst" ? -1 : 1;
      if (bv == null) return nulls === "nullsfirst" ? 1 : -1;
      const c = av < bv ? -1 : av > bv ? 1 : 0;
      return dir === "desc" ? -c : c;
    });
  }
  const limit = params.get("limit");
  if (limit) out = out.slice(0, Number(limit));
  return out;
}

const DEFAULTS: Record<string, Row> = {
  foods: { is_favorite: false, use_count: 0, last_used_at: null, last_amount: null, last_unit: null, copied_from_id: null, portions: [], protein_100: 0, carbs_100: 0, fat_100: 0 },
  log_entries: { is_ai_estimate: false, protein_g: 0, carbs_g: 0, fat_g: 0 },
};

export interface Fake {
  tables: Tables;
  calls: { rest: string[] };
  /** While true, every request fails as if the phone had no signal. */
  down: boolean;
}

/** The goal seeded for tests that don't go through the first-time setup. */
export const SEEDED_GOAL = { effective_from: "2026-01-01", goal_type: "cut", rate_kg_per_week: -0.5, kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 60, source: "formula" };

export interface FakeOptions {
  /** Start with a finished first-time setup (profile + goal). Default true. */
  onboarded?: boolean;
  /** Pretend the database hasn't had the stage 2 update (those tables don't exist). */
  missingStage2?: boolean;
  /** Pretend the database hasn't had the stage 3 update (steps and Shortcut keys). */
  missingStage3?: boolean;
  /** Pretend the database hasn't had the stage 4 update (the gym log). */
  missingStage4?: boolean;
  /** Pretend the database hasn't had the stage 5 update (AI limit, check-ins). */
  missingStage5?: boolean;
}

/** All of the log, added up per day (like the daily_totals view). */
function dailyTotals(entries: Row[]): Row[] {
  const byDay = new Map<string, Row>();
  for (const e of entries) {
    const key = String(e.log_date);
    const t = byDay.get(key) ?? { user_id: USER.id, log_date: key, entries: 0, kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
    t.entries = Number(t.entries) + 1;
    for (const k of ["kcal", "protein_g", "carbs_g", "fat_g"]) t[k] = Number(t[k]) + Number(e[k] ?? 0);
    byDay.set(key, t);
  }
  return [...byDay.values()];
}

const STAGE2 = new Set(["profiles", "goal_history", "weigh_ins", "day_status", "daily_totals"]);
const STAGE3 = new Set(["steps_daily", "api_tokens"]);
const STAGE5 = new Set(["ai_usage", "tdee_estimates"]);
const STAGE4 = new Set(["exercises", "routines", "routine_exercises", "workouts", "workout_exercises", "workout_sets", "set_history"]);

/** A few library exercises (the real database has about 100). */
export const LIBRARY = [
  { id: "ex-bench", name: "Bench Press", muscle_group: "chest", equipment: "barbell", kind: "weight_reps" },
  { id: "ex-squat", name: "Back Squat", muscle_group: "quads", equipment: "barbell", kind: "weight_reps" },
  { id: "ex-deadlift", name: "Deadlift", muscle_group: "back", equipment: "barbell", kind: "weight_reps" },
  { id: "ex-pulldown", name: "Lat Pulldown", muscle_group: "back", equipment: "cable", kind: "weight_reps" },
  { id: "ex-curl", name: "Dumbbell Curl", muscle_group: "biceps", equipment: "dumbbell", kind: "weight_reps" },
  { id: "ex-pullup", name: "Pull-up", muscle_group: "back", equipment: "bodyweight", kind: "bodyweight_reps" },
  { id: "ex-plank", name: "Plank", muscle_group: "core", equipment: "bodyweight", kind: "timed" },
].map((e) => ({ ...e, user_id: null }));

/** Completed sets from finished workouts (like the set_history view). */
function setHistory(t: Tables): Row[] {
  const out: Row[] = [];
  for (const s of t.workout_sets) {
    if (!s.completed_at) continue;
    const we = t.workout_exercises.find((x) => x.id === s.workout_exercise_id);
    const w = we && t.workouts.find((x) => x.id === we.workout_id);
    if (!we || !w || w.status !== "finished") continue;
    out.push({ set_id: s.id, user_id: USER.id, workout_id: w.id, workout_date: w.workout_date, started_at: w.started_at, exercise_id: we.exercise_id, sort_order: s.sort_order, weight_kg: s.weight_kg ?? null, reps: s.reps ?? null, duration_s: s.duration_s ?? null, distance_m: s.distance_m ?? null, rpe: s.rpe ?? null });
  }
  return out;
}

export async function fakeSupabase(page: Page, options: FakeOptions = {}): Promise<Fake> {
  const { onboarded = true, missingStage2 = false, missingStage3 = false, missingStage4 = false, missingStage5 = false } = options;
  const tables: Tables = { meal_slots: [], foods: [], log_entries: [], saved_meals: [], saved_meal_items: [], profiles: [], goal_history: [], weigh_ins: [], day_status: [], steps_daily: [], api_tokens: [], exercises: LIBRARY.map((e) => ({ ...e })), routines: [], routine_exercises: [], workouts: [], workout_exercises: [], workout_sets: [], ai_usage: [], tdee_estimates: [] };
  if (onboarded) {
    tables.profiles.push({ user_id: USER.id, sex: "female", birthdate: "2000-06-15", height_cm: 165, activity_level: "moderate", country_code: "RO", timezone: "UTC", step_goal: 10000, rest_timer_s: 90, ai_daily_cap: 40, onboarded_at: new Date().toISOString() });
    tables.goal_history.push({ id: "goal-seeded", user_id: USER.id, ...SEEDED_GOAL });
    tables.weigh_ins.push({ id: "w-seeded", user_id: USER.id, measured_on: "2026-01-01", weight_kg: 60, source: "onboarding" });
  }
  const fake: Fake = { tables, calls: { rest: [] }, down: false };

  await page.context().route(`${SUPABASE}/**`, async (route: Route) => {
    if (fake.down) return route.abort("internetdisconnected");
    const req = route.request();
    const url = new URL(req.url());
    const headers = { "access-control-allow-origin": "*", "access-control-expose-headers": "*" };
    const json = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers });

    if (req.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: { ...headers, "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" } });
    }

    // ── auth ──
    if (url.pathname === "/auth/v1/token") {
      const body = req.postDataJSON();
      if (body.email !== EMAIL || body.password !== PASSWORD) return json(400, { error_code: "invalid_credentials", msg: "Invalid login credentials" });
      return json(200, session());
    }
    if (url.pathname === "/auth/v1/user") return json(200, USER);
    if (url.pathname === "/auth/v1/logout") return route.fulfill({ status: 204, headers });

    // ── database ──
    if (url.pathname === "/rest/v1/rpc/ensure_meal_slots") {
      if (tables.meal_slots.length === 0) {
        ["Breakfast", "Lunch", "Dinner", "Snacks"].forEach((name, i) => tables.meal_slots.push({ id: `slot-${name.toLowerCase()}`, user_id: USER.id, name, sort_order: i, created_at: new Date().toISOString() }));
      }
      return json(200, tables.meal_slots);
    }
    const name = url.pathname.replace("/rest/v1/", "");
    if ((missingStage2 && STAGE2.has(name)) || (missingStage3 && STAGE3.has(name)) || (missingStage4 && STAGE4.has(name)) || (missingStage5 && STAGE5.has(name))) {
      return json(404, { code: "PGRST205", message: `Could not find the table 'public.${name}' in the schema cache` });
    }
    if (name === "daily_totals") return json(200, applyQuery(dailyTotals(tables.log_entries), url.searchParams));
    if (name === "set_history") return json(200, applyQuery(setHistory(tables), url.searchParams));
    const table = name as keyof Tables;
    if (!(table in tables)) return json(404, { message: `fake supabase: no table ${table}` });
    fake.calls.rest.push(`${req.method()} ${table}?${url.searchParams}`);
    const single = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
    const respond = (rows: Row[], status = 200) => json(status, single ? rows[0] ?? null : rows);

    if (req.method() === "GET") return respond(applyQuery(tables[table], url.searchParams));

    if (req.method() === "POST") {
      const body = req.postDataJSON();
      const incoming: Row[] = Array.isArray(body) ? body : [body];
      const conflictCols = url.searchParams.get("on_conflict")?.split(",") ?? null;
      const saved: Row[] = [];
      for (const raw of incoming) {
        const row: Row = { ...DEFAULTS[table], id: uuid(), user_id: USER.id, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...raw };
        if (table === "foods" && (row.source === "off" || row.source === "usda") && tables.foods.some((f) => f.source === row.source && f.external_id === row.external_id)) {
          return json(409, { code: "23505", message: "duplicate key value violates unique constraint" });
        }
        const cols = conflictCols ?? ["id"];
        const existing = tables[table].findIndex((r) => cols.every((c) => r[c] === row[c]));
        if (existing >= 0) {
          if (!conflictCols) return json(409, { code: "23505", message: "duplicate id" });
          tables[table][existing] = { ...tables[table][existing], ...row };
        } else {
          tables[table].push(row);
          // Like the database trigger: logging a food bumps it up "Recent".
          if (table === "log_entries" && row.food_id) {
            const food = tables.foods.find((f) => f.id === row.food_id);
            if (food) Object.assign(food, { use_count: Number(food.use_count) + 1, last_used_at: new Date().toISOString(), last_amount: row.amount, last_unit: row.unit });
          }
        }
        saved.push(row);
      }
      return respond(saved, 201);
    }

    if (req.method() === "PATCH") {
      const patch = req.postDataJSON();
      const hit = applyQuery(tables[table], url.searchParams);
      hit.forEach((r) => Object.assign(r, patch, { updated_at: new Date().toISOString() }));
      return respond(hit);
    }

    if (req.method() === "DELETE") {
      const hit = applyQuery(tables[table], url.searchParams);
      tables[table] = tables[table].filter((r) => !hit.includes(r));
      if (table === "saved_meals") tables.saved_meal_items = tables.saved_meal_items.filter((i) => !hit.some((m) => m.id === i.saved_meal_id));
      // Like "on delete cascade" in the real database.
      if (table === "routines") tables.routine_exercises = tables.routine_exercises.filter((i) => !hit.some((r) => r.id === i.routine_id));
      if (table === "workouts") tables.workout_exercises = tables.workout_exercises.filter((e) => !hit.some((w) => w.id === e.workout_id));
      if (table === "workouts" || table === "workout_exercises") tables.workout_sets = tables.workout_sets.filter((x) => tables.workout_exercises.some((e) => e.id === x.workout_exercise_id));
      return respond(hit);
    }

    return json(405, { message: "fake supabase: method not supported" });
  });

  return fake;
}

/** Logs in through the real login screen. */
export async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(/\/today$/);
}
