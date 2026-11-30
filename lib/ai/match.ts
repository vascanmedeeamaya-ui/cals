/**
 * Turning Claude's estimate into reviewable items, preferring the USDA database's
 * nutrients when a match is clearly the same kind of food.
 */
import type { FoodData } from "@/lib/food/types";
import type { AiItem, MealEstimate, Per100 } from "./schemas";

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Claude's totals for the item, turned into per-100 g values. */
export function aiPer100(item: MealEstimate["items"][number]): Per100 {
  const g = item.estimated_grams > 0 ? item.estimated_grams : 100;
  const f = 100 / g;
  return { kcal: r1(Math.max(0, item.kcal) * f), protein: r1(Math.max(0, item.protein_g) * f), carbs: r1(Math.max(0, item.carbs_g) * f), fat: r1(Math.max(0, item.fat_g) * f) };
}

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !["with", "and", "the", "raw", "cooked", "whole", "fresh", "plain"].includes(w));

/**
 * A USDA food counts as a match only if it shares the main words AND its calories per
 * 100 g are close to Claude's (±35%, or ±40 kcal for light foods). That stops a
 * "banana bread" from standing in for a "banana".
 */
export function pickUsdaMatch(item: MealEstimate["items"][number], candidates: FoodData[]): FoodData | null {
  const want = new Set([...words(item.usda_query), ...words(item.name)]);
  const ai = aiPer100(item).kcal;
  for (const c of candidates.slice(0, 8)) {
    if (c.basis !== "g" || !c.per100 || c.per100.kcal == null) continue;
    const have = words(c.name);
    if (have.length === 0) continue;
    const shared = have.filter((w) => want.has(w)).length;
    if (shared / have.length < 0.5 || shared === 0) continue;
    const kcal = c.per100.kcal;
    const close = Math.abs(kcal - ai) <= Math.max(40, ai * 0.35);
    if (close) return c;
  }
  return null;
}

/** The items to show in the review sheet. */
export function toAiItems(estimate: MealEstimate, matches: Array<FoodData | null>, newId: () => string): AiItem[] {
  return estimate.items
    .filter((i) => i.name.trim() && i.estimated_grams >= 0)
    .map((item, idx) => {
      const m = matches[idx] ?? null;
      const per100: Per100 = m ? { kcal: r1(m.per100.kcal ?? 0), protein: r1(m.per100.protein ?? 0), carbs: r1(m.per100.carbs ?? 0), fat: r1(m.per100.fat ?? 0) } : aiPer100(item);
      return {
        id: newId(),
        name: item.name.trim(),
        grams: Math.max(1, Math.round(item.estimated_grams)),
        per100,
        confidence: item.confidence,
        note: item.note?.trim() || null,
        source: m ? "usda" : "ai",
        usdaName: m?.name ?? null,
      };
    });
}

/** Nutrients for an amount (live in the review sheet). */
export function scaleItem(per100: Per100, grams: number): Per100 {
  const f = Math.max(0, grams) / 100;
  return { kcal: per100.kcal * f, protein: per100.protein * f, carbs: per100.carbs * f, fat: per100.fat * f };
}
