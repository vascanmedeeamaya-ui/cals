/**
 * The outbox: food-log changes made without signal wait here (on the phone) and are
 * sent when the connection is back. Every change is safe to send twice: entries are
 * saved by their own id, so a retry never creates a duplicate.
 *
 * The pure functions are unit-tested in outbox.test.ts; the store is localStorage
 * (small, and written synchronously, so nothing is lost if the app is closed).
 */
import type { LogEntry } from "@/lib/food/entries";

export type OutboxOp = {
  id: string;
  kind: "add" | "update" | "remove";
  entries: LogEntry[];
  at: string;
  /** Whose change it is: it only ever syncs to that account. */
  userId: string;
};

/** A day's entries as the app should show them: the server's, plus changes still waiting. */
export function withPending(server: LogEntry[], ops: OutboxOp[], date: string): LogEntry[] {
  let list = [...server];
  for (const op of ops) {
    const mine = op.entries.filter((e) => e.log_date === date);
    if (op.kind === "remove") {
      const ids = new Set(op.entries.map((e) => e.id));
      list = list.filter((e) => !ids.has(e.id));
    } else {
      // add / update: the waiting version replaces any copy (or a move to another day)
      const ids = new Set(op.entries.map((e) => e.id));
      list = [...list.filter((e) => !ids.has(e.id)), ...mine];
    }
  }
  return list;
}

/** Dates touched by waiting changes (to refresh after syncing). */
export function pendingDates(ops: OutboxOp[]): string[] {
  return [...new Set(ops.flatMap((o) => o.entries.map((e) => e.log_date)))];
}

/** True when an error means "no connection" (as opposed to the server saying no). */
export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const msg = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : String(error);
  return /load failed|failed to fetch|networkerror|network request failed|internet|timed? ?out|aborted|fetch failed/i.test(msg);
}

export const NO_INTERNET = "No internet right now. Try again when you're online.";

/** An error in plain words: "no internet" instead of "TypeError: Load failed". */
export function errorText(error: unknown, fallback: string, offline = NO_INTERNET): string {
  if (isNetworkError(error)) return offline;
  return error instanceof Error && error.message ? error.message : fallback;
}

// ───────────────────────────── the store ─────────────────────────────

const KEY = "karori.outbox";
const EVENT = "karori:outbox";
let cachedRaw: string | null | undefined;
let cached: OutboxOp[] = [];

export function readOutbox(): OutboxOp[] {
  if (typeof localStorage === "undefined") return [];
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return [];
  }
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    cached = raw ? (JSON.parse(raw) as OutboxOp[]) : [];
  } catch {
    cached = [];
  }
  return cached;
}

function write(ops: OutboxOp[]) {
  try {
    if (ops.length) localStorage.setItem(KEY, JSON.stringify(ops));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage full: the change stays on screen for this session only.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function enqueue(op: Omit<OutboxOp, "id" | "at">): void {
  write([...readOutbox(), { ...op, id: crypto.randomUUID(), at: new Date().toISOString() }]);
}

/** Waiting changes made by this account. */
export function outboxFor(userId: string | null | undefined): OutboxOp[] {
  return userId ? readOutbox().filter((o) => o.userId === userId) : [];
}

export function dropOp(id: string): void {
  write(readOutbox().filter((o) => o.id !== id));
}

export function clearOutbox(): void {
  write([]);
}

export function subscribeOutbox(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => e.key === KEY && onChange();
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
