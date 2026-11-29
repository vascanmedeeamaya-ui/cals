import { describe, expect, it } from "vitest";
import banana from "@/tests/fixtures/usda-search-banana.json";
import chicken from "@/tests/fixtures/usda-search-chicken.json";
import { normalizeUsdaFood, normalizeUsdaSearch, usdaNutrients } from "./usda";

describe("normalizeUsdaSearch (real USDA responses)", () => {
  it("reads roasted chicken breast per 100 g", () => {
    const foods = normalizeUsdaSearch(chicken);
    const breast = foods.find((f) => f.name === "Chicken, broilers or fryers, breast, meat only, cooked, roasted")!;
    expect(breast).toMatchObject({ source: "usda", externalId: "171477", basis: "g", brand: null, barcode: null });
    expect(breast.per100).toMatchObject({ kcal: 165, protein: 31, fat: 3.57, carbs: 0, sodiumMg: 74 });
  });

  it("keeps household portions in a sensible order, without 'Quantity not specified'", () => {
    const raw = normalizeUsdaSearch(banana).find((f) => f.name === "Banana, raw")!;
    expect(raw.portions[0]).toEqual({ label: "1 banana", grams: 126 });
    expect(raw.portions.map((p) => p.label)).not.toContain("Quantity not specified");
    expect(raw.portions.length).toBeGreaterThanOrEqual(3);
  });

  it("handles an empty response", () => {
    expect(normalizeUsdaSearch(null)).toEqual([]);
    expect(normalizeUsdaSearch({ foods: [] })).toEqual([]);
  });
});

describe("usdaNutrients", () => {
  it("prefers kcal, falls back to Atwater energy, then kJ", () => {
    expect(usdaNutrients({ fdcId: 1, description: "x", foodNutrients: [{ nutrientId: 2047, unitName: "KCAL", value: 120 }] })!.kcal).toBe(120);
    expect(usdaNutrients({ fdcId: 1, description: "x", foodNutrients: [{ nutrientId: 1062, unitName: "kJ", value: 418.4 }] })!.kcal).toBeCloseTo(100);
    expect(usdaNutrients({ fdcId: 1, description: "x", foodNutrients: [{ nutrientNumber: "208", unitName: "KCAL", value: 50 }] })!.kcal).toBe(50);
  });
  it("returns null without any energy value", () => {
    expect(usdaNutrients({ fdcId: 1, description: "x", foodNutrients: [{ nutrientId: 1003, value: 10 }] })).toBeNull();
  });
});

describe("normalizeUsdaFood", () => {
  it("tames ALL-CAPS names", () => {
    const f = normalizeUsdaFood({ fdcId: 9, description: "RICE, WHITE, COOKED", foodNutrients: [{ nutrientId: 1008, unitName: "KCAL", value: 130 }] })!;
    expect(f.name).toBe("Rice, white, cooked");
  });
});
