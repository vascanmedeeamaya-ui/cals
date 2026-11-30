import { describe, expect, it } from "vitest";
import { buildDays, goalFor, recentWeekStarts, type Goal } from "./goals";

const goal = (effective_from: string, kcal: number, goal_type: Goal["goal_type"] = "cut"): Goal => ({
  effective_from,
  goal_type,
  rate_kg_per_week: -0.5,
  kcal,
  protein_g: 120,
  carbs_g: 150,
  fat_g: 50,
  source: "formula",
});

describe("goalFor", () => {
  const goals = [goal("2026-11-20", 1800), goal("2026-11-26", 2000, "maintain")];
  it("uses the latest goal that started on or before the day", () => {
    expect(goalFor(goals, "2026-11-25")?.kcal).toBe(1800);
    expect(goalFor(goals, "2026-11-26")?.kcal).toBe(2000);
    expect(goalFor(goals, "2026-12-31")?.kcal).toBe(2000);
  });
  it("has no goal before the first one", () => {
    expect(goalFor(goals, "2026-11-19")).toBeNull();
  });
  it("doesn't depend on the order of the list", () => {
    expect(goalFor([...goals].reverse(), "2026-11-27")?.kcal).toBe(2000);
  });
});

describe("buildDays", () => {
  it("joins totals, day marks and targets for each date", () => {
    const days = buildDays(
      ["2026-11-25", "2026-11-26"],
      [{ log_date: "2026-11-25", entries: 4, kcal: 1750, protein_g: 110, carbs_g: 0, fat_g: 0 }],
      [{ log_date: "2026-11-26", status: "complete" }],
      [goal("2026-11-20", 1800)],
    );
    expect(days).toEqual([
      { date: "2026-11-25", kcal: 1750, protein: 110, entries: 4, status: null, target: { kcal: 1800, protein: 120, goalType: "cut" } },
      { date: "2026-11-26", kcal: 0, protein: 0, entries: 0, status: "complete", target: { kcal: 1800, protein: 120, goalType: "cut" } },
    ]);
  });
});

describe("recentWeekStarts", () => {
  it("lists Mondays, oldest first, ending with this week", () => {
    expect(recentWeekStarts("2026-11-30", 3)).toEqual(["2026-11-16", "2026-11-23", "2026-11-30"]);
    expect(recentWeekStarts("2026-01-05", 2)).toEqual(["2025-12-29", "2026-01-05"]);
  });
});
