"use client";

/**
 * The app's side of the AI features: send a meal or label to Karori's server, and the
 * daily-limit and weekly check-in data in Supabase.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useAuth } from "@/components/auth/AuthProvider";
import type { LabelResponse, MealRequest, MealResponse } from "@/lib/ai/schemas";
import { getSupabase } from "@/lib/supabase/client";
import { goalKeys } from "./goal-hooks";

export class AiError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

async function post<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new AiError("No connection right now. Try again when you're online.", "offline");
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
  if (!res.ok || !json) throw new AiError(json?.error ?? "Something went wrong. Try again.", json?.code ?? "unknown");
  return json;
}

export const estimateMeal = (req: MealRequest, signal?: AbortSignal) => post<MealResponse>("/api/ai/meal", req, signal);
export const readLabel = (image: string, signal?: AbortSignal) => post<LabelResponse>("/api/ai/label", { image }, signal);

// ───────────────────────────── usage & check-ins ─────────────────────────────

export interface CheckInRow {
  week_start: string;
  est_tdee: number;
  formula_tdee: number | null;
  suggested_kcal: number;
  data_days: number;
  decision: "pending" | "applied" | "kept";
}

function check<T>(result: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (result.error) throw Object.assign(new Error(result.error.message), { code: result.error.code });
  return result.data as T;
}

export async function fetchAiUsedToday(sb: SupabaseClient, today: string): Promise<number> {
  const rows = check(await sb.from("ai_usage").select("count").eq("day", today).limit(1)) as Array<{ count: number }>;
  return Number(rows[0]?.count ?? 0);
}

export async function fetchCheckIns(sb: SupabaseClient): Promise<CheckInRow[]> {
  const rows = check(await sb.from("tdee_estimates").select("week_start,est_tdee,formula_tdee,suggested_kcal,data_days,decision").order("week_start")) as CheckInRow[];
  return rows.map((r) => ({ ...r, est_tdee: Number(r.est_tdee), suggested_kcal: Number(r.suggested_kcal), formula_tdee: r.formula_tdee == null ? null : Number(r.formula_tdee) }));
}

export async function saveCheckIn(sb: SupabaseClient, row: CheckInRow): Promise<void> {
  check(await sb.from("tdee_estimates").upsert({ ...row, decided_at: row.decision === "pending" ? null : new Date().toISOString() }, { onConflict: "user_id,week_start" }).select("week_start"));
}

export async function saveAiCap(sb: SupabaseClient, cap: number): Promise<void> {
  check(await sb.from("profiles").upsert({ ai_daily_cap: cap }, { onConflict: "user_id" }).select("user_id"));
}

function sb() {
  const client = getSupabase();
  if (!client) throw new Error("The app isn't connected to its database yet.");
  return client;
}

/** Whether the AI features are set up. Until it's known (or if checking fails), they stay hidden. */
export function useAiEnabled(): boolean {
  const q = useQuery({
    queryKey: ["ai_status"],
    queryFn: async () => {
      const res = await fetch("/api/ai/status");
      return res.ok ? ((await res.json()) as { enabled: boolean }).enabled : false;
    },
    staleTime: 30 * 60_000,
    retry: 1,
  });
  return q.data === true;
}

export function useAiUsedToday(today: string | null) {
  const ready = useAuth().status === "signed-in";
  return useQuery({ queryKey: ["ai_usage", today], queryFn: () => fetchAiUsedToday(sb(), today!), enabled: ready && !!today, retry: 1 });
}

export function useCheckIns() {
  const ready = useAuth().status === "signed-in";
  return useQuery({ queryKey: ["tdee_estimates"], queryFn: () => fetchCheckIns(sb()), enabled: ready, retry: 1, staleTime: 5 * 60_000 });
}

export function useAiActions() {
  const qc = useQueryClient();
  const checkIn = useMutation({ mutationFn: (row: CheckInRow) => saveCheckIn(sb(), row), onSuccess: () => void qc.invalidateQueries({ queryKey: ["tdee_estimates"] }) });
  const cap = useMutation({ mutationFn: (n: number) => saveAiCap(sb(), n), onSuccess: () => void qc.invalidateQueries({ queryKey: goalKeys.profile }) });
  return {
    saveCheckIn: checkIn.mutateAsync,
    saveAiCap: cap.mutateAsync,
    /** After an AI request, refresh "used today". */
    usedOne: () => void qc.invalidateQueries({ queryKey: ["ai_usage"] }),
  };
}
