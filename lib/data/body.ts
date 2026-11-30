/**
 * Weigh-ins, steps and Shortcut tokens in Supabase.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { hashToken, newToken, tokenHint } from "@/lib/tokens";

export interface WeighInRow {
  measured_on: string;
  weight_kg: number;
  source: "manual" | "shortcut" | "onboarding";
}

export interface StepsRow {
  day: string;
  steps: number;
  source: "manual" | "shortcut";
  updated_at: string;
}

export interface TokenRow {
  id: string;
  hint: string;
  label: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

function check<T>(result: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (result.error) throw Object.assign(new Error(result.error.message), { code: result.error.code });
  return result.data as T;
}

/** Every weigh-in, oldest first (the trend needs the history before any range). */
export async function fetchWeighIns(sb: SupabaseClient): Promise<WeighInRow[]> {
  const rows = check(await sb.from("weigh_ins").select("measured_on,weight_kg,source").order("measured_on")) as WeighInRow[];
  return rows.map((r) => ({ ...r, weight_kg: Number(r.weight_kg) }));
}

export async function saveWeighIn(sb: SupabaseClient, date: string, kg: number): Promise<void> {
  check(await sb.from("weigh_ins").upsert({ measured_on: date, weight_kg: kg, source: "manual" }, { onConflict: "user_id,measured_on" }).select("measured_on"));
}

export async function deleteWeighIn(sb: SupabaseClient, date: string): Promise<void> {
  check(await sb.from("weigh_ins").delete().eq("measured_on", date).select("measured_on"));
}

/** Every day with steps, oldest first. */
export async function fetchSteps(sb: SupabaseClient): Promise<StepsRow[]> {
  const rows = check(await sb.from("steps_daily").select("day,steps,source,updated_at").order("day")) as StepsRow[];
  return rows.map((r) => ({ ...r, steps: Number(r.steps) }));
}

export async function saveSteps(sb: SupabaseClient, date: string, steps: number): Promise<void> {
  check(
    await sb
      .from("steps_daily")
      .upsert({ day: date, steps, source: "manual", updated_at: new Date().toISOString() }, { onConflict: "user_id,day" })
      .select("day"),
  );
}

export async function deleteSteps(sb: SupabaseClient, date: string): Promise<void> {
  check(await sb.from("steps_daily").delete().eq("day", date).select("day"));
}

export async function saveStepGoal(sb: SupabaseClient, stepGoal: number): Promise<void> {
  check(await sb.from("profiles").upsert({ step_goal: stepGoal }, { onConflict: "user_id" }).select("user_id"));
}

const TOKEN_COLUMNS = "id,hint,label,created_at,last_used_at,revoked_at";

/** Tokens that still work, newest first. */
export async function fetchTokens(sb: SupabaseClient): Promise<TokenRow[]> {
  return check(await sb.from("api_tokens").select(TOKEN_COLUMNS).is("revoked_at", null).order("created_at", { ascending: false })) as TokenRow[];
}

/** Makes a new token and saves only its hash. The token itself is returned once, to show. */
export async function createToken(sb: SupabaseClient, label: string): Promise<{ token: string; row: TokenRow }> {
  const token = newToken();
  const row = check(
    await sb
      .from("api_tokens")
      .insert({ token_hash: await hashToken(token), hint: tokenHint(token), label })
      .select(TOKEN_COLUMNS)
      .single(),
  ) as TokenRow;
  return { token, row };
}

export async function revokeToken(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("api_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", id).select("id"));
}
