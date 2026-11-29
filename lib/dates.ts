/**
 * Calendar days in MY timezone, written as "YYYY-MM-DD" strings.
 * (Never use toISOString() for this: it converts to UTC and can land on the wrong day.)
 */

export type IsoDate = string;

export function toIsoDate(d: Date): IsoDate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fromIsoDate(iso: IsoDate): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  const d = fromIsoDate(iso);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

/** "Today", "Yesterday", "Tomorrow", or e.g. "Wed 25 Nov". */
export function dayTitle(iso: IsoDate, today: IsoDate): string {
  if (iso === today) return "Today";
  if (iso === addDays(today, -1)) return "Yesterday";
  if (iso === addDays(today, 1)) return "Tomorrow";
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).format(fromIsoDate(iso));
}
