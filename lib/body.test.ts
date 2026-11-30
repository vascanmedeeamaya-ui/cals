import { describe, expect, it } from "vitest";
import { dayCount, daysBetween, formatChange, nutritionStats, rangeStart, stepStats, trendChange, trendOn, weightTrend, type NutritionDay } from "./body";

describe("ranges", () => {
  it("counts back from today, inclusive", () => {
    expect(rangeStart("1W", "2026-11-30", null)).toBe("2026-11-24");
    expect(dayCount(rangeStart("1M", "2026-11-30", null), "2026-11-30")).toBe(30);
    expect(dayCount(rangeStart("1Y", "2026-11-30", null), "2026-11-30")).toBe(365);
  });
  it("doesn't start before the data does, but always shows a week", () => {
    expect(rangeStart("1Y", "2026-11-30", "2026-10-15")).toBe("2026-10-15");
    expect(rangeStart("1M", "2026-11-30", "2026-11-29")).toBe("2026-11-24");
    expect(rangeStart("1W", "2026-11-30", "2020-01-01")).toBe("2026-11-24");
  });
  it('"All" starts at the earliest data, or a week back without any', () => {
    expect(rangeStart("All", "2026-11-30", "2025-03-02")).toBe("2025-03-02");
    expect(rangeStart("All", "2026-11-30", null)).toBe("2026-11-24");
  });
  it("lists every day, across month ends", () => {
    expect(daysBetween("2026-11-29", "2026-12-02")).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
  });
});

describe("weight trend", () => {
  it("starts at the first weigh-in and moves 10% of the way each day", () => {
    const t = weightTrend([
      { date: "2026-11-01", kg: 80 },
      { date: "2026-11-02", kg: 79 },
    ]);
    expect(t[0].trend).toBe(80);
    expect(t[1].trend).toBeCloseTo(79.9, 5);
  });
  it("sorts by date first", () => {
    const t = weightTrend([
      { date: "2026-11-02", kg: 79 },
      { date: "2026-11-01", kg: 80 },
    ]);
    expect(t.map((p) => p.date)).toEqual(["2026-11-01", "2026-11-02"]);
  });
  it("a gap counts like the missed days (1 − 0.9^gap)", () => {
    const t = weightTrend([
      { date: "2026-11-01", kg: 80 },
      { date: "2026-11-08", kg: 78 },
    ]);
    expect(t[1].trend).toBeCloseTo(80 - 2 * (1 - 0.9 ** 7), 5);
  });
  it("smooths out a one-day water spike", () => {
    const days = Array.from({ length: 14 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, kg: i === 7 ? 81.5 : 80 }));
    const t = weightTrend(days);
    expect(Math.max(...t.map((p) => p.trend))).toBeLessThan(80.2);
  });
  it("change over 7 days uses the trend a week before the latest weigh-in", () => {
    const days = Array.from({ length: 21 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, kg: 80 - i * 0.1 }));
    const t = weightTrend(days);
    const change = trendChange(t, 7)!;
    expect(change).toBeCloseTo(t[20].trend - t[13].trend, 6);
    expect(change).toBeLessThan(0);
  });
  it("no change without a weigh-in at least a week back", () => {
    const t = weightTrend([
      { date: "2026-11-27", kg: 80 },
      { date: "2026-11-30", kg: 79 },
    ]);
    expect(trendChange(t, 7)).toBeNull();
    expect(trendChange([], 7)).toBeNull();
  });
  it("trendOn holds the last value between weigh-ins", () => {
    const t = weightTrend([
      { date: "2026-11-01", kg: 80 },
      { date: "2026-11-05", kg: 79 },
    ]);
    expect(trendOn(t, "2026-10-31")).toBeNull();
    expect(trendOn(t, "2026-11-03")).toBe(80);
    expect(trendOn(t, "2026-11-30")).toBe(t[1].trend);
  });
  it("formats changes with a real minus sign", () => {
    expect(formatChange(-0.44)).toBe("−0.4 kg");
    expect(formatChange(0.25)).toBe("+0.3 kg");
    expect(formatChange(0.04)).toBe("±0 kg");
  });
});

describe("steps", () => {
  it("averages days with data and counts goal days", () => {
    const s = stepStats(
      [
        { date: "2026-11-28", steps: 12000 },
        { date: "2026-11-29", steps: 0 },
        { date: "2026-11-30", steps: 6000 },
      ],
      10000,
    );
    expect(s).toEqual({ average: 9000, daysWithData: 2, goalDays: 1, best: { date: "2026-11-28", steps: 12000 }, total: 18000 });
  });
  it("has no average without data", () => {
    expect(stepStats([], 10000).average).toBeNull();
  });
});

describe("nutrition", () => {
  const target = { kcal: 2000, protein: 150, carbs: 200, fat: 60 };
  const day = (date: string, kcal: number, extra: Partial<NutritionDay> = {}): NutritionDay => ({ date, kcal, protein: kcal / 20, carbs: 100, fat: 50, entries: kcal > 0 ? 3 : 0, status: null, target, ...extra });

  it("averages complete days only: not empty days, not today until it's marked done", () => {
    const s = nutritionStats([day("2026-11-27", 1800), day("2026-11-28", 0), day("2026-11-29", 2200), day("2026-11-30", 600)], "2026-11-30")!;
    expect(s.days).toBe(2);
    expect(s.kcal).toEqual({ actual: 2000, target: 2000 });
    expect(s.protein.actual).toBe(100);
  });
  it("counts today once it's marked complete, and skips days marked incomplete", () => {
    const s = nutritionStats([day("2026-11-29", 2200, { status: "incomplete" }), day("2026-11-30", 1500, { status: "complete" })], "2026-11-30")!;
    expect(s.days).toBe(1);
    expect(s.kcal.actual).toBe(1500);
  });
  it("is null with nothing complete, and has no target without goals", () => {
    expect(nutritionStats([day("2026-11-30", 600)], "2026-11-30")).toBeNull();
    expect(nutritionStats([day("2026-11-29", 1800, { target: null })], "2026-11-30")!.kcal.target).toBeNull();
  });
});
