/**
 * Weight trend, time ranges and the small sums behind the Progress charts.
 * All pure functions (unit-tested in body.test.ts).
 */
import { addDays, fromIsoDate } from "./dates";
import { isComplete } from "./score";

// ─────────────────────────────── ranges ───────────────────────────────

export const RANGES = ["1W", "1M", "3M", "6M", "1Y", "All"] as const;
export type Range = (typeof RANGES)[number];

const RANGE_DAYS: Record<Exclude<Range, "All">, number> = { "1W": 7, "1M": 30, "3M": 91, "6M": 182, "1Y": 365 };

/**
 * First day shown for a range ending today. It never starts before the earliest data
 * (so a chart isn't mostly empty months), but always shows at least a week.
 */
export function rangeStart(range: Range, today: string, earliest: string | null): string {
  const weekBack = addDays(today, -6);
  const start = range === "All" ? (earliest ?? weekBack) : addDays(today, -(RANGE_DAYS[range] - 1));
  const clamped = earliest && earliest > start ? earliest : start;
  return clamped > weekBack ? weekBack : clamped;
}

/** Every day from `from` to `to`, inclusive. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function dayCount(from: string, to: string): number {
  return Math.round((fromIsoDate(to).getTime() - fromIsoDate(from).getTime()) / 86_400_000) + 1;
}

// ─────────────────────────────── weight ───────────────────────────────

export interface WeightPoint {
  date: string;
  kg: number;
}

export interface TrendPoint extends WeightPoint {
  /** The smoothed weight: water and salt swings averaged out. */
  trend: number;
}

/** How much of each day's difference the trend takes on (10%, as in The Hacker's Diet). */
export const TREND_SMOOTHING = 0.1;

/**
 * A moving average that knows about gaps: after a week without weighing, the next
 * weigh-in counts as much as seven daily ones would have.
 */
export function weightTrend(points: WeightPoint[], smoothing = TREND_SMOOTHING): TrendPoint[] {
  const sorted = [...points].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const out: TrendPoint[] = [];
  for (const p of sorted) {
    const prev = out.at(-1);
    if (!prev) {
      out.push({ ...p, trend: p.kg });
      continue;
    }
    const gap = Math.max(1, dayCount(prev.date, p.date) - 1);
    const weight = 1 - (1 - smoothing) ** gap;
    out.push({ ...p, trend: prev.trend + weight * (p.kg - prev.trend) });
  }
  return out;
}

/** The trend as it stood on a day (the latest weigh-in on or before it), or null. */
export function trendOn(series: TrendPoint[], date: string): number | null {
  let found: number | null = null;
  for (const p of series) {
    if (p.date > date) break;
    found = p.trend;
  }
  return found;
}

/** Trend change over the last `days` days, ending at the latest weigh-in. Null without enough history. */
export function trendChange(series: TrendPoint[], days = 7): number | null {
  const last = series.at(-1);
  if (!last) return null;
  const before = trendOn(series, addDays(last.date, -days));
  return before == null ? null : last.trend - before;
}

/** "−0.4 kg" / "+0.2 kg" / "±0 kg", with a real minus sign. */
export function formatChange(kg: number, decimals = 1): string {
  const r = Number(kg.toFixed(decimals));
  if (r === 0) return `±0 kg`;
  return `${r > 0 ? "+" : "−"}${Math.abs(r).toFixed(decimals)} kg`;
}

// ─────────────────────────────── steps ───────────────────────────────

export interface StepDay {
  date: string;
  steps: number;
}

export interface StepStats {
  /** Average over days that have a step count. */
  average: number | null;
  daysWithData: number;
  goalDays: number;
  best: StepDay | null;
  total: number;
}

export function stepStats(days: StepDay[], goal: number): StepStats {
  const withData = days.filter((d) => d.steps > 0);
  const total = withData.reduce((s, d) => s + d.steps, 0);
  let best: StepDay | null = null;
  for (const d of withData) if (!best || d.steps > best.steps) best = d;
  return {
    average: withData.length ? Math.round(total / withData.length) : null,
    daysWithData: withData.length,
    goalDays: withData.filter((d) => d.steps >= goal).length,
    best,
    total,
  };
}

// ───────────────────────────── nutrition ─────────────────────────────

export interface NutritionDay {
  date: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  entries: number;
  status: "complete" | "incomplete" | null;
  target: { kcal: number; protein: number; carbs: number; fat: number } | null;
}

export interface MacroAverage {
  actual: number;
  target: number | null;
}

export interface NutritionStats {
  /** Days that count: complete days (past days with food, or marked complete). */
  days: number;
  kcal: MacroAverage;
  protein: MacroAverage;
  carbs: MacroAverage;
  fat: MacroAverage;
}

/** Averages over complete days only, so a half-logged day doesn't drag them down. */
export function nutritionStats(days: NutritionDay[], today: string): NutritionStats | null {
  const counted = days.filter((d) => isComplete(d, today));
  if (counted.length === 0) return null;
  const avg = (pick: (d: NutritionDay) => number) => counted.reduce((s, d) => s + pick(d), 0) / counted.length;
  const withTarget = counted.filter((d) => d.target);
  const avgTarget = (pick: (t: NonNullable<NutritionDay["target"]>) => number) =>
    withTarget.length ? withTarget.reduce((s, d) => s + pick(d.target!), 0) / withTarget.length : null;
  return {
    days: counted.length,
    kcal: { actual: avg((d) => d.kcal), target: avgTarget((t) => t.kcal) },
    protein: { actual: avg((d) => d.protein), target: avgTarget((t) => t.protein) },
    carbs: { actual: avg((d) => d.carbs), target: avgTarget((t) => t.carbs) },
    fat: { actual: avg((d) => d.fat), target: avgTarget((t) => t.fat) },
  };
}
