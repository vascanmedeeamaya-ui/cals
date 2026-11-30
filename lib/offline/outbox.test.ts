import { describe, expect, it } from "vitest";
import type { LogEntry } from "@/lib/food/entries";
import { isNetworkError, pendingDates, withPending, type OutboxOp } from "./outbox";

const entry = (id: string, date = "2026-11-30", kcal = 100): LogEntry => ({
  id,
  log_date: date,
  meal_slot_id: null,
  food_id: null,
  name: id,
  brand: null,
  amount: 1,
  unit: "quick",
  grams: null,
  kcal,
  protein_g: 0,
  carbs_g: 0,
  fat_g: 0,
  fiber_g: null,
  sugar_g: null,
  satfat_g: null,
  sodium_mg: null,
  source: "quick",
  is_ai_estimate: false,
  created_at: "2026-11-30T08:00:00Z",
});
const op = (kind: OutboxOp["kind"], entries: LogEntry[]): OutboxOp => ({ id: `${kind}-${entries.map((e) => e.id).join()}`, kind, entries, at: "", userId: "u1" });

describe("showing waiting changes", () => {
  it("adds entries that haven't reached the server yet, for that day only", () => {
    const list = withPending([entry("a")], [op("add", [entry("b"), entry("c", "2026-11-29")])], "2026-11-30");
    expect(list.map((e) => e.id)).toEqual(["a", "b"]);
  });
  it("hides entries deleted offline", () => {
    expect(withPending([entry("a"), entry("b")], [op("remove", [entry("a")])], "2026-11-30").map((e) => e.id)).toEqual(["b"]);
  });
  it("shows the waiting version of an edited entry, and follows a move to another day", () => {
    const edited = withPending([entry("a", "2026-11-30", 100)], [op("update", [entry("a", "2026-11-30", 250)])], "2026-11-30");
    expect(edited[0].kcal).toBe(250);
    const moved = withPending([entry("a", "2026-11-30")], [op("update", [entry("a", "2026-11-29")])], "2026-11-30");
    expect(moved).toEqual([]);
  });
  it("applies changes in order (added, then deleted = gone)", () => {
    expect(withPending([], [op("add", [entry("x")]), op("remove", [entry("x")])], "2026-11-30")).toEqual([]);
  });
  it("an entry already on the server isn't shown twice", () => {
    expect(withPending([entry("a")], [op("add", [entry("a")])], "2026-11-30")).toHaveLength(1);
  });
  it("lists the days to refresh", () => {
    expect(pendingDates([op("add", [entry("a"), entry("b", "2026-11-29")]), op("remove", [entry("c")])]).sort()).toEqual(["2026-11-29", "2026-11-30"]);
  });
});

describe("telling 'no signal' from 'the server said no'", () => {
  it("recognises fetch failures from Safari and Chrome", () => {
    expect(isNetworkError(new TypeError("Load failed"))).toBe(true);
    expect(isNetworkError({ message: "TypeError: Failed to fetch" })).toBe(true);
    expect(isNetworkError(new Error("NetworkError when attempting to fetch resource."))).toBe(true);
  });
  it("doesn't treat a database error as offline", () => {
    expect(isNetworkError(new Error("new row violates row-level security policy"))).toBe(false);
  });
});
