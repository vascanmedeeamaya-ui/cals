import { describe, expect, it } from "vitest";
import { buildAiEntries, itemTotals, type ReviewItem } from "./entries";

const egg: ReviewItem = { id: "a", name: "Fried egg", grams: 50, per100: { kcal: 196, protein: 13.6, carbs: 0.8, fat: 14.8 }, confidence: "high", note: null, source: "usda", usdaName: "Egg, whole, cooked, fried" };

describe("AI items → log entries", () => {
  it("scales per-100 g values to the reviewed amount, marked as AI estimates", () => {
    let n = 0;
    const [e] = buildAiEntries([{ ...egg, grams: 100 }], { date: "2026-11-30", mealSlotId: "slot-breakfast", source: "ai_photo" }, () => `e${++n}`, new Date("2026-11-30T08:00:00Z"));
    expect(e).toMatchObject({ id: "e1", log_date: "2026-11-30", meal_slot_id: "slot-breakfast", name: "Fried egg", amount: 100, unit: "g", grams: 100, kcal: 196, protein_g: 13.6, source: "ai_photo", is_ai_estimate: true, food_id: null });
  });
  it("items added by hand keep the totals I typed", () => {
    const toast: ReviewItem = { ...egg, id: "b", name: "Toast with butter", manual: true, per100: { kcal: 180, protein: 5, carbs: 20, fat: 9 } };
    expect(itemTotals(toast).kcal).toBe(180);
    const [e] = buildAiEntries([toast], { date: "2026-11-30", mealSlotId: null, source: "ai_text" }, () => "x");
    expect(e).toMatchObject({ unit: "serving", amount: 1, grams: null, kcal: 180 });
  });
  it("leaves out unnamed or empty items", () => {
    expect(buildAiEntries([{ ...egg, name: " " }, { ...egg, grams: 0 }], { date: "2026-11-30", mealSlotId: null, source: "ai_photo" }, () => "x")).toEqual([]);
  });
});
