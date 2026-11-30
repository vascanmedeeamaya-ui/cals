import { describe, expect, it } from "vitest";
import type { FoodData } from "@/lib/food/types";
import { aiPer100, pickUsdaMatch, scaleItem, toAiItems } from "./match";
import type { MealEstimate } from "./schemas";

const item = (over: Partial<MealEstimate["items"][number]> = {}): MealEstimate["items"][number] => ({
  name: "Banana",
  estimated_grams: 120,
  kcal: 107,
  protein_g: 1.3,
  carbs_g: 27,
  fat_g: 0.4,
  confidence: "high",
  note: null,
  usda_query: "Bananas, raw",
  ...over,
});
const usda = (name: string, kcal: number): FoodData => ({ source: "usda", externalId: name, barcode: null, name, brand: null, imageUrl: null, basis: "g", per100: { kcal, protein: 1, carbs: 20, fat: 0.3, fiber: null, sugar: null, satfat: null, sodiumMg: null }, servingG: null, servingLabel: null, portions: [] });

describe("USDA matching", () => {
  it("uses a match with the same words and similar calories", () => {
    expect(pickUsdaMatch(item(), [usda("Bananas, raw", 89)])?.name).toBe("Bananas, raw");
  });
  it("rejects a different food that shares a word (banana bread is not a banana)", () => {
    expect(pickUsdaMatch(item(), [usda("Bread, banana, prepared from recipe", 326)])).toBeNull();
  });
  it("rejects unrelated names even with similar calories", () => {
    expect(pickUsdaMatch(item(), [usda("Apples, raw, with skin", 52), usda("Grapes, red", 69)])).toBeNull();
  });
  it("allows ±40 kcal for light foods", () => {
    expect(pickUsdaMatch(item({ name: "Cucumber", usda_query: "Cucumber, with peel, raw", estimated_grams: 100, kcal: 40 }), [usda("Cucumber, with peel, raw", 15)])?.name).toBe("Cucumber, with peel, raw");
  });
});

describe("review items", () => {
  it("per 100 g from Claude's totals, and back again for any amount", () => {
    const p = aiPer100(item());
    expect(p.kcal).toBeCloseTo(89.2, 1);
    expect(scaleItem(p, 240).kcal).toBeCloseTo(214, 0);
  });
  it("uses USDA numbers when matched, and says so", () => {
    let i = 0;
    const items = toAiItems({ is_food: true, items: [item(), item({ name: "Mystery sauce", usda_query: "Sauce" })], overall_note: null }, [usda("Bananas, raw", 89), null], () => `id${++i}`);
    expect(items[0]).toMatchObject({ id: "id1", source: "usda", usdaName: "Bananas, raw", grams: 120, per100: { kcal: 89 } });
    expect(items[1]).toMatchObject({ source: "ai", usdaName: null });
  });
});
