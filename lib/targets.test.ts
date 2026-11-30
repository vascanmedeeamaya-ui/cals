import { describe, expect, it } from "vitest";
import { ageOn, bmr, kcalOfMacros, macroSplit, planTargets, planWarnings } from "./targets";

describe("ageOn", () => {
  it("counts whole years, birthday or not", () => {
    expect(ageOn("2000-06-15", "2026-06-14")).toBe(25);
    expect(ageOn("2000-06-15", "2026-06-15")).toBe(26);
    expect(ageOn("2000-12-31", "2026-11-30")).toBe(25);
  });
});

describe("bmr (Mifflin-St Jeor)", () => {
  it("matches the formula for women and men", () => {
    // 10×60 + 6.25×165 − 5×25 − 161 = 1345.25
    expect(bmr({ sex: "female", weightKg: 60, heightCm: 165, age: 25 })).toBeCloseTo(1345.25);
    // 10×80 + 6.25×180 − 5×30 + 5 = 1780
    expect(bmr({ sex: "male", weightKg: 80, heightCm: 180, age: 30 })).toBe(1780);
  });
});

describe("planTargets", () => {
  const woman = { sex: "female" as const, age: 25, heightCm: 165, weightKg: 60, activity: "moderate" as const };

  it("maintenance = BMR × activity, rounded to 10 kcal", () => {
    const p = planTargets(woman, 0);
    expect(p.bmr).toBe(1345);
    expect(p.tdee).toBe(2085); // 1345.25 × 1.55
    expect(p.targets.kcal).toBe(2090);
    expect(p.adjustment).toBe(0);
  });

  it("losing 0.5 kg a week takes off 550 kcal a day", () => {
    const p = planTargets(woman, -0.5);
    expect(p.adjustment).toBe(-550);
    expect(p.targets.kcal).toBe(1540);
    expect(p.floored).toBe(false);
  });

  it("building muscle adds calories", () => {
    expect(planTargets(woman, 0.25).targets.kcal).toBe(2360);
  });

  it("never goes below the safety floor, and says so", () => {
    const small = { ...woman, weightKg: 45, heightCm: 150, age: 50, activity: "sedentary" as const };
    const p = planTargets(small, -0.75);
    expect(p.targets.kcal).toBe(1200);
    expect(p.floored).toBe(true);
    expect(planWarnings(p, "female")[0]).toMatch(/1,200 kcal/);
  });

  it("warns when losing more than 1% of body weight a week", () => {
    const p = planTargets({ ...woman, weightKg: 50 }, -0.75);
    expect(planWarnings(p, "female").some((w) => w.includes("1%"))).toBe(true);
    expect(planWarnings(planTargets(woman, -0.25), "female")).toEqual([]);
  });

  it("macros add up to (about) the calorie target", () => {
    for (const rate of [-0.75, -0.5, 0, 0.25, 0.5]) {
      const { targets } = planTargets({ ...woman, sex: "male", weightKg: 82, heightCm: 182 }, rate);
      expect(Math.abs(kcalOfMacros(targets) - targets.kcal)).toBeLessThanOrEqual(10);
    }
  });
});

describe("macroSplit", () => {
  it("uses 2 g protein per kg and ~27% of calories from fat", () => {
    const m = macroSplit(2000, 70);
    expect(m.protein).toBe(140);
    expect(m.fat).toBe(60); // 2000 × 0.27 / 9
    expect(m.carbs).toBe(225); // (2000 − 560 − 540) / 4
  });
  it("keeps fat at 0.6 g/kg minimum", () => {
    expect(macroSplit(1200, 100).fat).toBeGreaterThanOrEqual(60);
  });
  it("never returns negative carbs", () => {
    expect(macroSplit(900, 120).carbs).toBe(0);
  });
  it("caps protein at 250 g", () => {
    expect(macroSplit(4000, 160).protein).toBe(250);
  });
});
