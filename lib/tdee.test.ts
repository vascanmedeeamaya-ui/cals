import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { estimateTdee, type TdeeInput } from "./tdee";

const TODAY = "2026-11-30";

/** n days ending yesterday, all complete at `kcal`, and a weigh-in every `every` days moving `perDay` kg a day. */
function input(o: { n?: number; kcal?: number; every?: number; startKg?: number; perDay?: number } & Partial<TdeeInput> = {}): TdeeInput {
  const { n: count, kcal: _k, every: _e, startKg: _s, perDay: _p, ...rest } = o;
  void [_k, _e, _s, _p];
  const n = count ?? 28;
  const days = Array.from({ length: n }, (_, i) => ({ date: addDays(TODAY, -n + i), kcal: o.kcal ?? 2000, complete: true }));
  const weighIns = days.filter((_, i) => i % (o.every ?? 2) === 0).map((d, i) => ({ date: d.date, kg: (o.startKg ?? 80) + (o.perDay ?? 0) * i * (o.every ?? 2) }));
  return { today: TODAY, days, firstLogDate: days[0].date, weighIns, formulaTdee: 2300, previousEstimate: null, rateKgPerWeek: -0.5, sex: "male", ...rest };
}

describe("adaptive maintenance", () => {
  it("stable weight: maintenance is what I eat", () => {
    const r = estimateTdee(input({ kcal: 2400 }));
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.estimate).toBe(2400);
    // −0.5 kg a week = −550 kcal a day.
    expect(r.suggestedKcal).toBe(1850);
  });

  it("losing weight on 2,000 kcal means I burn more than that", () => {
    // About −0.05 kg a day ≈ −385 kcal a day of deficit (the trend lags a little, so a bit less).
    const r = estimateTdee(input({ kcal: 2000, perDay: -0.05, every: 1 }));
    if (r.status !== "ok") throw new Error(r.status);
    expect(r.rawTdee).toBeGreaterThan(2200);
    expect(r.rawTdee).toBeLessThan(2400);
    expect(r.weeklyChangeKg).toBeLessThan(0);
  });

  it("needs 14 days of history, 10 complete days and 6 weigh-ins first", () => {
    const short = estimateTdee(input({ n: 9 }));
    expect(short).toEqual({ status: "need-data", need: { days: 5, completeDays: 1, weighIns: 1 } });
    const fewWeighIns = estimateTdee(input({ every: 7 }));
    expect(fewWeighIns.status).toBe("need-data");
    if (fewWeighIns.status === "need-data") expect(fewWeighIns.need.weighIns).toBe(2);
  });

  it("incomplete days don't count toward the average", () => {
    const base = input({ kcal: 2400 });
    base.days = base.days.map((d, i) => (i % 2 ? { ...d, kcal: 800, complete: false } : d));
    const r = estimateTdee(base);
    if (r.status !== "ok") throw new Error(r.status);
    expect(r.completeDays).toBe(14);
    // Fewer than 21 complete days: two-thirds data (2,400), one-third formula (2,300).
    expect(r.estimate).toBe(2370); // (14/21) × 2,400 + (7/21) × 2,300 ≈ 2,367, rounded to 10
  });

  it("moves at most 150 kcal a week from last week's estimate", () => {
    const r = estimateTdee(input({ kcal: 2800, previousEstimate: 2300 }));
    if (r.status !== "ok") throw new Error(r.status);
    expect(r.estimate).toBe(2450);
  });

  it("never suggests below the floor, and says so", () => {
    const r = estimateTdee(input({ kcal: 1400, sex: "female", rateKgPerWeek: -0.75 }));
    if (r.status !== "ok") throw new Error(r.status);
    expect(r.suggestedKcal).toBe(1200);
    expect(r.floored).toBe(true);
    expect(r.warnings[0]).toContain("1,200");
  });

  it("warns when losing more than 1% of body weight a week", () => {
    const r = estimateTdee(input({ kcal: 1500, perDay: -0.2, every: 1 }));
    if (r.status !== "ok") throw new Error(r.status);
    expect(r.warnings.some((w) => w.includes("1%"))).toBe(true);
  });

  it("ignores today (it isn't finished) and anything older than 28 days", () => {
    const base = input({ kcal: 2400 });
    base.days.push({ date: TODAY, kcal: 5000, complete: true }, { date: addDays(TODAY, -40), kcal: 5000, complete: true });
    const r = estimateTdee(base);
    if (r.status !== "ok") throw new Error(r.status);
    expect(r.estimate).toBe(2400);
  });
});
