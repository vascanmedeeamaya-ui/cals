import { fromIsoDate } from "@/lib/dates";
import type { WeekWord } from "@/lib/score";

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

/**
 * Each week's kind word, with a kanji for the ensō and a calm color (never red):
 * 花 flower for a great week, 良 good, 歩 a step at a time.
 */
export const WEEK_WORDS: Record<WeekWord, { label: string; kanji: string; color: string }> = {
  great: { label: "Great week", kanji: "花", color: "var(--color-brand)" },
  good: { label: "Good week", kanji: "良", color: "var(--color-steps)" },
  steady: { label: "Steady week", kanji: "歩", color: "var(--color-carbs)" },
};

/** "On track 3 of 4 days · protein 3" */
export function weekFacts(w: { countedDays: number; onTargetDays: number; days: Array<{ proteinHit: boolean }> }): string {
  const protein = w.days.filter((d) => d.proteinHit).length;
  return `On track ${w.onTargetDays} of ${w.countedDays} ${w.countedDays === 1 ? "day" : "days"} · protein ${protein}`;
}
