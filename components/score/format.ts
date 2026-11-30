import { fromIsoDate } from "@/lib/dates";

/** "23–29 Nov", or "28 Nov – 4 Dec" across months. */
export function weekRange(start: string, end: string): string {
  const s = fromIsoDate(start);
  const e = fromIsoDate(end);
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric" });
  const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
  return s.getMonth() === e.getMonth() ? `${day.format(s)}–${dayMonth.format(e)}` : `${dayMonth.format(s)} – ${dayMonth.format(e)}`;
}

export function weekdayName(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long" }).format(fromIsoDate(date));
}

/** "Mon 23" */
export function shortDay(date: string): string {
  const d = fromIsoDate(date);
  return `${new Intl.DateTimeFormat("en-GB", { weekday: "short" }).format(d)} ${d.getDate()}`;
}

/** 月 火 水 木 金 土 日 */
export function weekdayJp(date: string): string {
  return "日月火水木金土"[fromIsoDate(date).getDay()];
}

/** A grade's color: calm sage for A, sand for B, persimmon for C and below. */
export function gradeColor(grade: string | null): string {
  if (!grade) return "var(--color-label-3)";
  if (grade.startsWith("A")) return "var(--color-steps)";
  if (grade.startsWith("B")) return "var(--color-carbs)";
  return "var(--color-gym)";
}
