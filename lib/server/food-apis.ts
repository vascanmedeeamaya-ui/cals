import "server-only";
import { APP_VERSION } from "@/lib/config";
import { barcodeCandidates, normalizeOffProductResponse, normalizeOffSearch, OFF_FIELDS } from "@/lib/food/off";
import type { FoodData, FoodHit } from "@/lib/food/types";
import { normalizeUsdaSearch, USDA_DATA_TYPES } from "@/lib/food/usda";
import { TtlCache } from "./ttl-cache";

const TIMEOUT_MS = 8000;
const HOUR = 60 * 60 * 1000;

/** Open Food Facts asks every app to identify itself: "AppName/Version (contact)". */
function offUserAgent(): string {
  return process.env.OFF_USER_AGENT?.trim() || `Karori/${APP_VERSION} (personal nutrition app)`;
}

export class UpstreamError extends Error {
  constructor(
    public readonly service: "Open Food Facts" | "USDA",
    public readonly status: number,
  ) {
    super(`${service} responded with ${status}`);
  }
}

async function getJson(url: string, headers: Record<string, string>, service: UpstreamError["service"]): Promise<unknown> {
  const res = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  if (!res.ok) throw new UpstreamError(service, res.status);
  return res.json();
}

const offSearchCache = new TtlCache<FoodHit[]>(6 * HOUR);
const offProductCache = new TtlCache<FoodData | null>(12 * HOUR);
const usdaCache = new TtlCache<FoodData[]>(24 * HOUR);

/** Normalizes what was typed so "Greek  Yogurt " and "greek yogurt" share a cache entry. */
export function normalizeQuery(q: string | null): string {
  return (q ?? "").trim().replace(/\s+/g, " ").toLowerCase().slice(0, 80);
}

/** Packaged products, worldwide (Open Food Facts full-text search). */
export async function searchOff(query: string): Promise<FoodHit[]> {
  const cached = offSearchCache.get(query);
  if (cached) return cached;
  const url = new URL("https://search.openfoodfacts.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("page_size", "40");
  url.searchParams.set("langs", "en");
  url.searchParams.set("fields", OFF_FIELDS.join(","));
  const json = (await getJson(url.toString(), { "User-Agent": offUserAgent() }, "Open Food Facts")) as { hits?: [] };
  const foods = normalizeOffSearch(json, query);
  offSearchCache.set(query, foods);
  return foods;
}

/** One product by barcode, or null if Open Food Facts doesn't have it (or has no nutrition for it). */
export async function lookupBarcode(raw: string): Promise<FoodData | null> {
  const candidates = barcodeCandidates(raw);
  if (candidates.length === 0) return null;
  const key = candidates[0];
  const cached = offProductCache.get(key);
  if (cached !== undefined) return cached;
  let found: FoodData | null = null;
  for (const code of candidates) {
    const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS.join(",")}`;
    try {
      const json = (await getJson(url, { "User-Agent": offUserAgent() }, "Open Food Facts")) as { status?: number };
      found = normalizeOffProductResponse(json);
    } catch (e) {
      // Open Food Facts answers 404 for unknown products: that just means "not found".
      if (!(e instanceof UpstreamError && e.status === 404)) throw e;
    }
    if (found) break;
  }
  offProductCache.set(key, found);
  return found;
}

/** Generic foods (USDA FoodData Central): chicken breast, rice, banana… */
export async function searchUsda(query: string): Promise<FoodData[]> {
  const cached = usdaCache.get(query);
  if (cached) return cached;
  // Sent as a POST: USDA often refuses the same search as a GET when the
  // data-type filter is in the URL.
  const key = process.env.USDA_API_KEY?.trim() || "DEMO_KEY";
  const res = await fetch("https://api.nal.usda.gov/fdc/v1/foods/search", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "X-Api-Key": key },
    body: JSON.stringify({ query, dataType: USDA_DATA_TYPES, pageSize: 25 }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new UpstreamError("USDA", res.status);
  const json = (await res.json()) as { foods?: [] };
  const foods = normalizeUsdaSearch(json);
  usdaCache.set(query, foods);
  return foods;
}
