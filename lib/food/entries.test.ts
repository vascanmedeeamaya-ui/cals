import { describe, expect, it } from "vitest";
import { buildFoodEntry, buildQuickEntry, copyEntries, entriesFromSavedMeal, portionNutrients } from "./entries";
import type { FoodData } from "./types";

const banana: FoodData = {
  source: "usda",
  externalId: "2709224",
  barcode: null,
  name: "Banana, raw",
  brand: null,
  imageUrl: null,
  basis: "g",
  per100: { kcal: 97, protein: 0.74, carbs: 23, fat: 0.29, fiber: 1.7, sugar: 15.8, satfat: null, sodiumMg: 1 },
  servingG: null,
  servingLabel: null,
  portions: [{ label: "1 banana", grams: 126 }],
};
const now = new Date("2026-11-29T08:30:00Z");

describe("buildFoodEntry", () => {
  it("snapshots the nutrients for the amount eaten", () => {
    const e = buildFoodEntry({ id: "e1", food: banana, foodId: "f1", amount: 1, unitId: "portion:1 banana", date: "2026-11-29", mealSlotId: "b", source: "search", now });
    expect(e).toMatchObject({
      id: "e1",
      log_date: "2026-11-29",
      meal_slot_id: "b",
      food_id: "f1",
      name: "Banana, raw",
      amount: 1,
      unit: "portion:1 banana",
      grams: 126,
      kcal: 122.22,
      protein_g: 0.93,
      carbs_g: 28.98,
      fat_g: 0.37,
      fiber_g: 2.14,
      satfat_g: null,
      source: "search",
      is_ai_estimate: false,
      created_at: "2026-11-29T08:30:00.000Z",
    });
  });
  it("works in grams too", () => {
    const e = buildFoodEntry({ id: "e2", food: banana, foodId: null, amount: 50, unitId: "g", date: "2026-11-29", mealSlotId: null, source: "search", now });
    expect(e.kcal).toBe(48.5);
    expect(e.grams).toBe(50);
  });
  it("falls back to grams when the unit no longer exists", () => {
    const e = buildFoodEntry({ id: "e3", food: banana, foodId: null, amount: 80, unitId: "serving", date: "2026-11-29", mealSlotId: null, source: "search", now });
    expect(e.unit).toBe("g");
    expect(e.grams).toBe(80);
  });
  it("marks AI estimates", () => {
    expect(buildFoodEntry({ id: "e4", food: { ...banana, source: "ai" }, foodId: null, amount: 100, unitId: "g", date: "2026-11-29", mealSlotId: null, source: "ai_photo", now }).is_ai_estimate).toBe(true);
  });
});

describe("portionNutrients", () => {
  it("returns grams and nutrients for the live preview", () => {
    const p = portionNutrients(banana, 2, "portion:1 banana");
    expect(p.grams).toBe(252);
    expect(Math.round(p.kcal)).toBe(244);
  });
});

describe("buildQuickEntry", () => {
  it("stores just the numbers I typed", () => {
    const e = buildQuickEntry({ id: "q1", input: { name: "  ", kcal: 250, protein: 10 }, date: "2026-11-29", mealSlotId: "s", now });
    expect(e).toMatchObject({ name: "Quick add", kcal: 250, protein_g: 10, carbs_g: 0, fat_g: 0, unit: "quick", food_id: null, grams: null, source: "quick" });
  });
  it("never stores negatives", () => {
    expect(buildQuickEntry({ id: "q2", input: { name: "x", kcal: -5 }, date: "2026-11-29", mealSlotId: null, now }).kcal).toBe(0);
  });
});

describe("copyEntries", () => {
  it("copies to another day and meal with new ids, keeping the order", () => {
    const original = buildFoodEntry({ id: "a", food: banana, foodId: "f1", amount: 1, unitId: "portion:1 banana", date: "2026-11-28", mealSlotId: "b", source: "search", now });
    const second = { ...original, id: "b" };
    let n = 0;
    const copies = copyEntries([original, second], { date: "2026-11-29", mealSlotId: "l" }, () => `new-${++n}`, now);
    expect(copies.map((c) => c.id)).toEqual(["new-1", "new-2"]);
    expect(copies[0]).toMatchObject({ log_date: "2026-11-29", meal_slot_id: "l", source: "copy", kcal: original.kcal, food_id: "f1" });
    expect(copies[0].created_at < copies[1].created_at).toBe(true);
  });
});

describe("entriesFromSavedMeal", () => {
  it("logs every saved item into the chosen day and meal", () => {
    const item = { food_id: "f1", name: "Oats", brand: null, amount: 40, unit: "g", grams: 40, kcal: 150, protein_g: 5, carbs_g: 27, fat_g: 3, fiber_g: 4, sugar_g: 1, satfat_g: 0.5, sodium_mg: 2 };
    let n = 0;
    const out = entriesFromSavedMeal([item, { ...item, name: "Milk", kcal: 60 }], { date: "2026-11-29", mealSlotId: "b" }, () => `id-${++n}`, now);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ id: "id-1", log_date: "2026-11-29", meal_slot_id: "b", name: "Oats", kcal: 150, source: "saved_meal", food_id: "f1" });
    expect(out[1].created_at > out[0].created_at).toBe(true);
  });
});
