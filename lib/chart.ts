/**
 * Small, pure helpers for Karori's charts: clean axis steps, and grouping long ranges
 * into weeks or months so bars never get thinner than a hairline.
 */
import { fromIsoDate } from "./dates";
import { weekStartOf } from "./score";

/** Round tick values covering [min, max] (about `count` of them). */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (max === min) {
    const pad = Math.abs(max) > 0 ? Math.abs(max) * 0.1 : 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = start; v <= end + step / 1e6; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

/** Axis text: in full under 10,000, compact above (10K, 12.5K). */
export function formatTick(v: number, decimals = 0): string {
  if (Math.abs(v) >= 10_000) return `${Number((v / 1000).toFixed(1))}K`;
  return v.toLocaleString("en", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export type Bucket = "day" | "week" | "month";

/** Daily bars up to a month, then weekly, then monthly averages. */
export function bucketFor(dayCount: number): Bucket {
  if (dayCount <= 31) return "day";
  if (dayCount <= 190) return "week";
  return "month";
}

export interface DailyValue {
  date: string;
  /** Null when there's nothing that day (not the same as zero). */
  value: number | null;
  target?: number | null;
  /** E.g. today while it's still being logged: drawn lighter. */
  partial?: boolean;
}

export interface BarDatum {
  key: string;
  from: string;
  to: string;
  /** Average over the days that have a value (or that day's value). */
  value: number | null;
  target: number | null;
  /** How many days had a value. */
  days: number;
  partial: boolean;
}

function bucketKey(date: string, bucket: Bucket): string {
  if (bucket === "day") return date;
  if (bucket === "week") return weekStartOf(date);
  return date.slice(0, 7);
}

/** Groups days (oldest first) into bars. Targets are averaged over the days that have a value. */
export function toBars(days: DailyValue[], bucket: Bucket): BarDatum[] {
  const groups = new Map<string, DailyValue[]>();
  for (const d of days) {
    const k = bucketKey(d.date, bucket);
    const g = groups.get(k);
    if (g) g.push(d);
    else groups.set(k, [d]);
  }
  return [...groups.entries()].map(([key, group]) => {
    const withValue = group.filter((d) => d.value != null);
    const targets = (withValue.length ? withValue : group).map((d) => d.target).filter((t): t is number => t != null);
    const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
    return {
      key,
      from: group[0].date,
      to: group[group.length - 1].date,
      value: avg(withValue.map((d) => d.value as number)),
      target: avg(targets),
      days: withValue.length,
      partial: withValue.some((d) => d.partial),
    };
  });
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", opts);

/** Short axis label for a bar. */
export function barLabel(bar: Pick<BarDatum, "key" | "from">, bucket: Bucket, dayCount: number): string {
  const d = fromIsoDate(bucket === "month" ? `${bar.key}-01` : bar.from);
  if (bucket === "month") return fmt({ month: "short" }).format(d);
  if (bucket === "week") return fmt({ day: "numeric", month: "short" }).format(d);
  return dayCount <= 7 ? fmt({ weekday: "narrow" }).format(d) : fmt({ day: "numeric" }).format(d);
}

/** A readable name for a bar's period: "Sun 29 Nov", "Week of 23 Nov", "November 2026". */
export function periodName(bar: Pick<BarDatum, "key" | "from">, bucket: Bucket): string {
  if (bucket === "month") return fmt({ month: "long", year: "numeric" }).format(fromIsoDate(`${bar.key}-01`));
  if (bucket === "week") return `Week of ${fmt({ day: "numeric", month: "short" }).format(fromIsoDate(bar.key))}`;
  return fmt({ weekday: "short", day: "numeric", month: "short" }).format(fromIsoDate(bar.from));
}

/** Which of `n` items get an axis label, so about `max` labels fit. Always the last one. */
export function labelEvery(n: number, max: number): (i: number) => boolean {
  const step = Math.max(1, Math.ceil(n / max));
  return (i) => (n - 1 - i) % step === 0;
}
