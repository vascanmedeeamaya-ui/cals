import { describe, expect, it } from "vitest";
import {
  defaultAmount,
  findUnit,
  formatAmount,
  formatGrams,
  formatKcal,
  kcalFromMacros,
  nutrientsForGrams,
  round2,
  sumAmounts,
  unitOptions,
} from "./nutrition";
import type { Nutrients } from "./types";

const nutella: Nutrients = { kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, fiber: null, sugar: 56.3, satfat: 10.6, sodiumMg: 43 };

describe("nutrientsForGrams", () => {
  it("scales per-100 values to the amount eaten", () => {
    const a = nutrientsForGrams(nutella, 15);
    expect(a.kcal).toBeCloseTo(80.85);
    expect(a.protein).toBeCloseTo(0.945);
    expect(a.carbs).toBeCloseTo(8.625);
    expect(a.fat).toBeCloseTo(4.635);
    expect(a.sugar).toBeCloseTo(8.445);
    expect(a.sodiumMg).toBeCloseTo(6.45);
  });
  it("keeps unknown values unknown (null), not zero", () => {
    expect(nutrientsForGrams(nutella, 15).fiber).toBeNull();
  });
  it("never goes negative", () => {
    expect(nutrientsForGrams(nutella, -10).kcal).toBe(0);
  });
});

describe("unitOptions", () => {
  it("always offers g (or ml), then serving, then household portions", () => {
    const opts = unitOptions({ basis: "g", servingG: 11, servingLabel: "1 biscuit", portions: [{ label: "1 cup", grams: 150 }] });
    expect(opts.map((o) => o.id)).toEqual(["g", "serving", "portion:1 cup"]);
    expect(opts[2]).toMatchObject({ label: "cup", grams: 150 });
  });
  it("uses ml for drinks and skips missing servings", () => {
    expect(unitOptions({ basis: "ml", servingG: null, servingLabel: null, portions: [] })).toEqual([{ id: "ml", label: "ml", grams: 1 }]);
  });
  it("falls back to g/ml for an unknown unit", () => {
    const opts = unitOptions({ basis: "g", servingG: null, servingLabel: null, portions: [] });
    expect(findUnit(opts, "portion:gone").id).toBe("g");
  });
});

describe("defaultAmount", () => {
  const base = { basis: "g" as const, servingG: 30, servingLabel: "30 g", portions: [] };
  it("suggests last time's amount first", () => {
    expect(defaultAmount({ ...base, lastAmount: 2, lastUnit: "serving" })).toEqual({ amount: 2, unitId: "serving" });
  });
  it("then one serving", () => {
    expect(defaultAmount(base)).toEqual({ amount: 1, unitId: "serving" });
  });
  it("then 100 g/ml", () => {
    expect(defaultAmount({ ...base, servingG: null })).toEqual({ amount: 100, unitId: "g" });
  });
  it("ignores a last unit that no longer exists", () => {
    expect(defaultAmount({ ...base, servingG: null, lastAmount: 2, lastUnit: "serving" })).toEqual({ amount: 100, unitId: "g" });
  });
});

describe("totals and formatting", () => {
  it("adds up a day", () => {
    expect(sumAmounts([
      { kcal: 100, protein: 10, carbs: 5, fat: 2 },
      { kcal: 250.5, protein: 3, carbs: 40, fat: 8 },
    ])).toEqual({ kcal: 350.5, protein: 13, carbs: 45, fat: 10 });
    expect(sumAmounts([])).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0 });
  });
  it("computes kcal from macros (4/4/9)", () => {
    expect(kcalFromMacros(10, 20, 5)).toBe(165);
  });
  it("formats numbers for display", () => {
    expect(formatKcal(1240.4)).toBe("1,240");
    expect(formatGrams(4.54)).toBe("4.5");
    expect(formatGrams(23.6)).toBe("24");
    expect(round2(80.8549)).toBe(80.85);
  });
  it("formats amounts the way they read in the log", () => {
    expect(formatAmount(150, "g")).toBe("150 g");
    expect(formatAmount(330, "ml")).toBe("330 ml");
    expect(formatAmount(1, "serving")).toBe("1 serving");
    expect(formatAmount(1.5, "serving")).toBe("1.5 servings");
    expect(formatAmount(1, "portion:1 banana")).toBe("banana");
    expect(formatAmount(2, "portion:1 cup, chopped")).toBe("2 × cup, chopped");
  });
});
