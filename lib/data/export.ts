"use client";

/**
 * Reads everything of mine from the database for "Export my data". Page by page
 * (the database answers 1,000 rows at a time), and only my own rows (Row Level Security).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;

/** Each table, what to read, and a stable order for paging. */
const TABLES: Array<{ table: string; select?: string; order: string[]; ownOnly?: boolean }> = [
  { table: "profiles", order: ["user_id"] },
  { table: "goal_history", order: ["effective_from"] },
  { table: "weigh_ins", order: ["measured_on"] },
  { table: "steps_daily", order: ["day"] },
  { table: "day_status", order: ["log_date"] },
  { table: "meal_slots", order: ["sort_order", "id"] },
  { table: "foods", order: ["id"] },
  { table: "log_entries", order: ["log_date", "id"] },
  { table: "saved_meals", order: ["id"] },
  { table: "saved_meal_items", order: ["id"] },
  { table: "exercises", order: ["id"], ownOnly: true },
  { table: "routines", order: ["id"] },
  { table: "routine_exercises", order: ["id"] },
  { table: "workouts", order: ["started_at", "id"] },
  { table: "workout_exercises", order: ["id"] },
  { table: "workout_sets", order: ["id"] },
  { table: "tdee_estimates", order: ["week_start"] },
  { table: "ai_usage", order: ["day"] },
  // Shortcut keys: their names and dates only (the hash can't be read back anyway).
  { table: "api_tokens", select: "id,hint,label,created_at,last_used_at,revoked_at", order: ["created_at"] },
];

const PAGE = 1000;

async function readAll(sb: SupabaseClient, spec: (typeof TABLES)[number]): Promise<Row[] | null> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = sb.from(spec.table).select(spec.select ?? "*");
    if (spec.ownOnly) q = q.not("user_id", "is", null);
    for (const col of spec.order) q = q.order(col);
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) {
      // A table from a stage whose database update hasn't been run: leave it out.
      if (/schema cache|does not exist|not find the table/i.test(error.message)) return null;
      throw new Error(`Couldn't read ${spec.table}: ${error.message}`);
    }
    out.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < PAGE) return out;
  }
}

export interface Everything {
  app: string;
  version: string;
  exported_at: string;
  tables: Record<string, Row[]>;
}

export async function exportEverything(sb: SupabaseClient, meta: { app: string; version: string }): Promise<Everything> {
  const tables: Record<string, Row[]> = {};
  for (const spec of TABLES) {
    const rows = await readAll(sb, spec);
    if (rows) tables[spec.table] = rows;
  }
  return { ...meta, exported_at: new Date().toISOString(), tables };
}

/**
 * Hands a file to the iPhone: the share sheet ("Save to Files", AirDrop, Mail…) when
 * available, otherwise a normal download.
 */
export async function shareFile(name: string, type: string, content: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([content], name, { type });
  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
      // Fall through to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}
