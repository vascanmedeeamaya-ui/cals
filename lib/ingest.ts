/**
 * Reads what the iPhone Shortcut sends to /api/ingest/steps and /api/ingest/weight.
 * Shortcuts can send numbers as text, dates in a few shapes, and one day or many,
 * so this is forgiving about the shape and strict about the values.
 */

export const MAX_ITEMS = 62;
export const STEPS_MAX = 200_000;
export const WEIGHT_MIN = 20;
export const WEIGHT_MAX = 400;

export type Parsed<T> = { ok: true; items: T[] } | { ok: false; error: string };
export interface StepsItem {
  date: string | null;
  steps: number;
}
export interface WeightItem {
  date: string | null;
  kg: number;
}

/** The token from "Authorization: Bearer kar_…" (or just the token, if "Bearer" was left out). */
export function tokenFromHeader(header: string | null): string | null {
  if (!header) return null;
  const token = header.trim().replace(/^bearer\s+/i, "").trim();
  return token.length >= 20 && token.length <= 200 && /^[\w-]+$/.test(token) ? token : null;
}

/**
 * A number from JSON or text. Text may use a decimal comma ("72,4") or thousands
 * separators ("8,421" / "8.421" / "8 421", counted as thousands only for whole counts like steps).
 */
export function readNumber(value: unknown, kind: "count" | "decimal"): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  let s = value.replace(/[\s  ']/g, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    // Both: whichever comes last is the decimal mark.
    const dec = lastDot > lastComma ? "." : ",";
    s = s.replace(dec === "." ? /,/g : /\./g, "").replace(dec, ".");
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? "." : ",";
    const parts = s.split(sep);
    const thousands = kind === "count" && parts.length > 1 && parts.slice(1).every((p) => p.length === 3);
    s = thousands ? parts.join("") : parts.length === 2 ? `${parts[0]}.${parts[1]}` : "";
  }
  const n = Number(s);
  return s !== "" && Number.isFinite(n) ? n : null;
}

/** "2026-11-30", or the date part of "2026-11-30T23:30:00+01:00". Missing means today. */
export function readDate(value: unknown): { ok: true; date: string | null } | { ok: false } {
  if (value == null || value === "") return { ok: true, date: null };
  if (typeof value !== "string") return { ok: false };
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(value.trim());
  if (!m) return { ok: false };
  const [, y, mo, d] = m.map(Number);
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return { ok: false };
  return { ok: true, date: `${m[1]}-${m[2]}-${m[3]}` };
}

/** One object, a list, or {"days": [...]} / {"entries": [...]}. */
function asList(body: unknown, listKeys: string[]): unknown[] | null {
  if (Array.isArray(body)) return body;
  if (body && typeof body === "object") {
    for (const k of listKeys) {
      const v = (body as Record<string, unknown>)[k];
      if (Array.isArray(v)) return v;
    }
    return [body];
  }
  return null;
}

function pick(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) if (obj[k] != null && obj[k] !== "") return obj[k];
  return undefined;
}

const DATE_HELP = 'Dates must look like 2026-11-30 (in Shortcuts, use Format Date → ISO 8601, or leave the date out for today).';

function parseItems(body: unknown, listKeys: string[], valueKeys: string[], read: (raw: unknown) => number | null, invalid: string): Parsed<{ date: string | null; value: number }> {
  const list = asList(body, listKeys);
  if (!list || list.length === 0) return { ok: false, error: "Nothing to save: send JSON like {\"steps\": 8421}." };
  if (list.length > MAX_ITEMS) return { ok: false, error: `Send at most ${MAX_ITEMS} days at a time.` };
  const items: Array<{ date: string | null; value: number }> = [];
  const seen = new Set<string>();
  for (const raw of list) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "Each entry must be a JSON object." };
    const obj = raw as Record<string, unknown>;
    const date = readDate(pick(obj, ["date", "day", "Date"]));
    if (!date.ok) return { ok: false, error: DATE_HELP };
    const value = read(pick(obj, valueKeys));
    if (value == null) return { ok: false, error: invalid };
    const key = date.date ?? "today";
    if (seen.has(key)) {
      // The same day twice (e.g. a backfill overlapping today): keep the last one.
      items.splice(items.findIndex((i) => (i.date ?? "today") === key), 1);
    }
    seen.add(key);
    items.push({ date: date.date, value });
  }
  return { ok: true, items };
}

export function parseSteps(body: unknown): Parsed<StepsItem> {
  const r = parseItems(body, ["days", "entries", "items"], ["steps", "value", "count", "Steps"], (v) => {
    const n = readNumber(v, "count");
    return n != null && n >= 0 && n <= STEPS_MAX ? Math.round(n) : null;
  }, `Steps must be a number from 0 to ${STEPS_MAX.toLocaleString("en")}.`);
  return r.ok ? { ok: true, items: r.items.map((i) => ({ date: i.date, steps: i.value })) } : r;
}

export function parseWeight(body: unknown): Parsed<WeightItem> {
  const r = parseItems(body, ["entries", "days", "items"], ["kg", "weight", "weight_kg", "value", "Weight"], (v) => {
    const n = readNumber(v, "decimal");
    return n != null && n >= WEIGHT_MIN && n <= WEIGHT_MAX ? Math.round(n * 100) / 100 : null;
  }, `Weight must be in kilograms, from ${WEIGHT_MIN} to ${WEIGHT_MAX}.`);
  return r.ok ? { ok: true, items: r.items.map((i) => ({ date: i.date, kg: i.value })) } : r;
}
