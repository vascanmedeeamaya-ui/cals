/**
 * Reviewed AI items → log entries. Pure (tested in entries.test.ts).
 * Every entry keeps is_ai_estimate, so it shows the small "AI" badge.
 */
import type { LogEntry } from "@/lib/food/entries";
import { round2 } from "@/lib/food/nutrition";
import { scaleItem } from "./match";
import type { AiItem } from "./schemas";

export interface ReviewItem extends AiItem {
  /** Added by hand in the review: totals typed directly, no grams. */
  manual?: boolean;
}

export function itemTotals(item: ReviewItem) {
  return item.manual ? item.per100 : scaleItem(item.per100, item.grams);
}

export function buildAiEntries(items: ReviewItem[], to: { date: string; mealSlotId: string | null; source: "ai_photo" | "ai_text" }, newId: () => string, now = new Date()): LogEntry[] {
  return items
    .filter((i) => i.name.trim() && (i.manual || i.grams > 0))
    .map((item) => {
      const t = itemTotals(item);
      return {
        id: newId(),
        log_date: to.date,
        meal_slot_id: to.mealSlotId,
        food_id: null,
        name: item.name.trim(),
        brand: null,
        amount: item.manual ? 1 : round2(item.grams),
        unit: item.manual ? "serving" : "g",
        grams: item.manual ? null : round2(item.grams),
        kcal: round2(t.kcal),
        protein_g: round2(t.protein),
        carbs_g: round2(t.carbs),
        fat_g: round2(t.fat),
        fiber_g: null,
        sugar_g: null,
        satfat_g: null,
        sodium_mg: null,
        source: to.source,
        is_ai_estimate: true,
        created_at: now.toISOString(),
      };
    });
}
