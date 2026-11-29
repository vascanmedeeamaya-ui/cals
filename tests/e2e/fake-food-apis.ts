/**
 * Answers the app's /api/food/* requests in the browser with real saved responses
 * (tests/fixtures), so the tests don't depend on Open Food Facts / USDA being up.
 */
import type { Page } from "@playwright/test";
import { normalizeOffProductResponse, normalizeOffSearch } from "../../lib/food/off";
import { normalizeUsdaSearch } from "../../lib/food/usda";
import coke from "../fixtures/off-product-coke.json";
import nutella from "../fixtures/off-product-nutella.json";
import oreoSearch from "../fixtures/off-search-oreo.json";
import banana from "../fixtures/usda-search-banana.json";
import chicken from "../fixtures/usda-search-chicken.json";

export interface FoodApiCalls {
  usda: string[];
  off: string[];
  barcode: string[];
}

/** One of the Oreo search results has no nutrition in the search index; its full product is this. */
export const OREO_PARTIAL_CODE = "0066721005694";

export async function fakeFoodApis(page: Page): Promise<FoodApiCalls> {
  const calls: FoodApiCalls = { usda: [], off: [], barcode: [] };
  const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

  await page.route("**/api/food/usda?**", (route) => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    calls.usda.push(q);
    const foods = q.includes("banana") ? normalizeUsdaSearch(banana) : q.includes("chicken") ? normalizeUsdaSearch(chicken) : [];
    return route.fulfill(json({ foods }));
  });

  await page.route("**/api/food/off?**", (route) => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    calls.off.push(q);
    return route.fulfill(json({ foods: q.includes("oreo") ? normalizeOffSearch(oreoSearch, q) : [] }));
  });

  await page.route("**/api/food/barcode/*", (route) => {
    const code = decodeURIComponent(new URL(route.request().url()).pathname.split("/").pop() ?? "");
    calls.barcode.push(code);
    if (code === "3017624010701") return route.fulfill(json({ food: normalizeOffProductResponse(nutella) }));
    if (code === "5449000000996") return route.fulfill(json({ food: normalizeOffProductResponse(coke) }));
    if (code === OREO_PARTIAL_CODE) {
      return route.fulfill(
        json({
          food: normalizeOffProductResponse({
            status: 1,
            product: { code, product_name: "The Original Oreo", brands: "Cristie", serving_quantity: 23, serving_size: "23 g", nutriments: { "energy-kcal_100g": 480, proteins_100g: 5, carbohydrates_100g: 69, fat_100g: 20 } },
          }),
        }),
      );
    }
    return route.fulfill(json({ food: null }));
  });

  return calls;
}
