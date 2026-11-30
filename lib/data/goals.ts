/**
 * Profile, goals, weigh-ins, "day complete" marks and daily totals in Supabase,
 * plus helpers to turn them into the weekly score's input.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { weekDates, type DayInput, type DayStatus } from "@/lib/score";
import type { ActivityLevel, GoalType, Sex, Targets } from "@/lib/targets";

export interface Profile {
  user_id: string;
  sex: Sex | null;
  birthdate: string | null;
  height_cm: number | null;
  activity_level: ActivityLevel | null;
  country_code: string | null;
  timezone: string | null;
  step_goal: number;
  /** Default rest between sets, in seconds (stage 4; 90 until then). */
  rest_timer_s: number;
  /** AI requests allowed per day (stage 5; 40 until then). */
  ai_daily_cap: number;
  onboarded_at: string | null;
}

export interface Goal {
  id?: string;
  effective_from: string;
  goal_type: GoalType;
  rate_kg_per_week: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  source: "formula" | "manual" | "adaptive";
}

export interface WeighIn {
  measured_on: string;
  weight_kg: number;
}

export interface DailyTotal {
  log_date: string;
  entries: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface DayStatusRow {
  log_date: string;
  status: DayStatus;
}

function check<T>(result: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (result.error) throw Object.assign(new Error(result.error.message), { code: result.error.code });
  return result.data as T;
}

const num = (v: unknown) => (v == null ? null : Number(v));

export async function fetchProfile(sb: SupabaseClient): Promise<Profile | null> {
  const rows = check(await sb.from("profiles").select("*").limit(1)) as Profile[];
  const p = rows[0];
  return p ? { ...p, height_cm: num(p.height_cm), step_goal: Number(p.step_goal ?? 10000), rest_timer_s: Number(p.rest_timer_s ?? 90), ai_daily_cap: Number(p.ai_daily_cap ?? 40) } : null;
}

export async function fetchGoals(sb: SupabaseClient): Promise<Goal[]> {
  const rows = check(await sb.from("goal_history").select("*").order("effective_from")) as Goal[];
  return rows.map((g) => ({ ...g, rate_kg_per_week: Number(g.rate_kg_per_week), kcal: Number(g.kcal), protein_g: Number(g.protein_g), carbs_g: Number(g.carbs_g), fat_g: Number(g.fat_g) }));
}

export async function fetchLatestWeight(sb: SupabaseClient): Promise<WeighIn | null> {
  const rows = check(await sb.from("weigh_ins").select("measured_on,weight_kg").order("measured_on", { ascending: false }).limit(1)) as WeighIn[];
  return rows[0] ? { ...rows[0], weight_kg: Number(rows[0].weight_kg) } : null;
}

export async function fetchDailyTotals(sb: SupabaseClient, from: string, to: string): Promise<DailyTotal[]> {
  const rows = check(await sb.from("daily_totals").select("log_date,entries,kcal,protein_g,carbs_g,fat_g").gte("log_date", from).lte("log_date", to)) as DailyTotal[];
  return rows.map((r) => ({ ...r, entries: Number(r.entries), kcal: Number(r.kcal), protein_g: Number(r.protein_g), carbs_g: Number(r.carbs_g), fat_g: Number(r.fat_g) }));
}

export async function fetchDayStatuses(sb: SupabaseClient, from: string, to: string): Promise<DayStatusRow[]> {
  return check(await sb.from("day_status").select("log_date,status").gte("log_date", from).lte("log_date", to)) as DayStatusRow[];
}

/** Marks a day complete / incomplete, or clears the mark (back to automatic). */
export async function setDayStatus(sb: SupabaseClient, date: string, status: DayStatus | null): Promise<void> {
  if (status == null) {
    check(await sb.from("day_status").delete().eq("log_date", date).select("log_date"));
  } else {
    check(await sb.from("day_status").upsert({ log_date: date, status, updated_at: new Date().toISOString() }, { onConflict: "user_id,log_date" }).select("log_date"));
  }
}

export interface OnboardingSave {
  profile: Omit<Profile, "user_id" | "step_goal" | "rest_timer_s" | "ai_daily_cap" | "onboarded_at">;
  weightKg: number;
  goal: Goal;
  today: string;
}

/** Saves the profile, today's weight and the goal (effective today). */
export async function saveOnboarding(sb: SupabaseClient, s: OnboardingSave): Promise<void> {
  check(await sb.from("profiles").upsert({ ...s.profile, onboarded_at: new Date().toISOString() }, { onConflict: "user_id" }).select("user_id"));
  check(await sb.from("weigh_ins").upsert({ measured_on: s.today, weight_kg: s.weightKg, source: "onboarding" }, { onConflict: "user_id,measured_on" }).select("measured_on"));
  await saveGoal(sb, s.goal);
}

export async function saveGoal(sb: SupabaseClient, goal: Goal): Promise<void> {
  const { id: _id, ...row } = goal;
  void _id;
  check(await sb.from("goal_history").upsert(row, { onConflict: "user_id,effective_from" }).select("effective_from"));
}

/** The goal in effect on a day (the latest one that started on or before it). */
export function goalFor(goals: Goal[], date: string): Goal | null {
  let found: Goal | null = null;
  for (const g of goals) {
    if (g.effective_from <= date && (!found || g.effective_from >= found.effective_from)) found = g;
  }
  return found;
}

export function goalTargets(goal: Goal): Targets {
  return { kcal: goal.kcal, protein: goal.protein_g, carbs: goal.carbs_g, fat: goal.fat_g };
}

/** The weekly score's input for a list of dates. */
export function buildDays(dates: string[], totals: DailyTotal[], statuses: DayStatusRow[], goals: Goal[]): DayInput[] {
  const byDate = new Map(totals.map((t) => [t.log_date, t]));
  const statusBy = new Map(statuses.map((s) => [s.log_date, s.status]));
  return dates.map((date) => {
    const t = byDate.get(date);
    const g = goalFor(goals, date);
    return {
      date,
      kcal: t?.kcal ?? 0,
      protein: t?.protein_g ?? 0,
      entries: t?.entries ?? 0,
      status: statusBy.get(date) ?? null,
      target: g ? { kcal: g.kcal, protein: g.protein_g, goalType: g.goal_type } : null,
    };
  });
}

/** Monday dates of the last `count` weeks, oldest first, ending with this week. */
export function recentWeekStarts(thisWeekStart: string, count: number): string[] {
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = weekDates(thisWeekStart)[0];
    const [y, m, day] = d.split("-").map(Number);
    const dt = new Date(y, m - 1, day - i * 7);
    out.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`);
  }
  return out;
}
