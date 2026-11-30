/**
 * Answers the app's /api/ai/* requests in the browser with fixed estimates, so the tests
 * don't call Claude (no key, no cost) and stay the same every run.
 */
import type { Page } from "@playwright/test";
import type { LabelResponse, MealResponse } from "../../lib/ai/schemas";

export interface AiCalls {
  meal: Array<{ kind: string; text?: string; image?: string; note?: string }>;
  label: Array<{ image: string }>;
}

export const BREAKFAST: MealResponse = {
  items: [
    { id: "i1", name: "Fried egg", grams: 100, per100: { kcal: 196, protein: 13.6, carbs: 0.8, fat: 14.8 }, confidence: "high", note: "assumed 1 tsp oil", source: "usda", usdaName: "Egg, whole, cooked, fried" },
    { id: "i2", name: "Toast with butter", grams: 40, per100: { kcal: 350, protein: 9, carbs: 45, fat: 14 }, confidence: "medium", note: null, source: "ai", usdaName: null },
    { id: "i3", name: "Flat white", grams: 200, per100: { kcal: 60, protein: 3.2, carbs: 4.7, fat: 3.3 }, confidence: "medium", note: "whole milk", source: "ai", usdaName: null },
  ],
  note: null,
  remaining: 39,
};

export const LABEL: LabelResponse = {
  reading: { readable: true, product_name: "Oat & honey bar", brand: "Acme", basis: "g", per_100: { kcal: 410, protein_g: 8, carbs_g: 60, fat_g: 14, fiber_g: 6, sugar_g: 22, satfat_g: 3, sodium_mg: 120 }, serving_size: 40, serving_label: "1 bar" },
  remaining: 38,
};

export async function fakeAi(page: Page, o: { meal?: { status: number; body: unknown }; label?: { status: number; body: unknown } } = {}): Promise<AiCalls> {
  const calls: AiCalls = { meal: [], label: [] };
  // As if the Anthropic key were set up on the server.
  await page.route("**/api/ai/status", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ enabled: true }) }));
  await page.route("**/api/ai/meal", async (route) => {
    calls.meal.push(route.request().postDataJSON());
    const r = o.meal ?? { status: 200, body: BREAKFAST };
    await route.fulfill({ status: r.status, contentType: "application/json", body: JSON.stringify(r.body) });
  });
  await page.route("**/api/ai/label", async (route) => {
    calls.label.push(route.request().postDataJSON());
    const r = o.label ?? { status: 200, body: LABEL };
    await route.fulfill({ status: r.status, contentType: "application/json", body: JSON.stringify(r.body) });
  });
  return calls;
}
