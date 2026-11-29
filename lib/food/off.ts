/**
 * Open Food Facts → Karori food.
 * Handles the messy parts of crowd-sourced data: missing kcal (computed from kJ or
 * macros), drinks measured per 100 ml, brands like "xx:Chobani", and so on.
 */
import { kcalFromMacros } from "./nutrition";
import { EMPTY_NUTRIENTS, type Basis, type FoodData, type FoodHit, type Nutrients } from "./types";

/** The product fields Karori asks Open Food Facts for. */
export const OFF_FIELDS = [
  "code",
  "product_name",
  "product_name_en",
  "generic_name",
  "brands",
  "image_front_small_url",
  "nutriments",
  "serving_size",
  "serving_quantity",
  "serving_quantity_unit",
  "nutrition_data_per",
  "quantity",
  "product_quantity_unit",
] as const;

export interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  generic_name?: string;
  brands?: string | string[] | null;
  image_front_small_url?: string;
  nutriments?: Record<string, number | string | undefined>;
  serving_size?: string;
  serving_quantity?: number | string;
  serving_quantity_unit?: string;
  nutrition_data_per?: string;
  quantity?: string;
  product_quantity_unit?: string;
  _score?: number;
}

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number.parseFloat(v.replace(",", ".")) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** "xx:Chobani" → "Chobani"; ["xx:mondelez","xx:oreo"] → "Mondelez"; "oreo" → "Oreo". */
export function cleanBrand(brands: OffProduct["brands"]): string | null {
  const first = Array.isArray(brands) ? brands[0] : brands?.split(",")[0];
  const cleaned = first?.replace(/^[a-z]{2}:/i, "").trim();
  if (!cleaned) return null;
  return cleaned === cleaned.toLowerCase() ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : cleaned;
}

/** Drinks are measured in ml; most other things in g. */
export function detectBasis(p: OffProduct): Basis {
  if (p.product_quantity_unit === "ml" || p.serving_quantity_unit === "ml") return "ml";
  if (p.product_quantity_unit === "g" || p.serving_quantity_unit === "g") return "g";
  return /\d\s*(ml|cl|dl|l)\b/i.test(p.quantity ?? "") ? "ml" : "g";
}

/** Per-100 nutrients, or null if the product has no usable nutrition data. */
export function offNutrients(p: OffProduct): Nutrients | null {
  const n = p.nutriments ?? {};
  const servingQty = num(p.serving_quantity);
  // Prefer per-100 values; fall back to converting per-serving values.
  const get = (key: string): number | null => {
    const per100 = num(n[`${key}_100g`]);
    if (per100 != null) return per100;
    const perServing = num(n[`${key}_serving`]);
    return perServing != null && servingQty ? (perServing * 100) / servingQty : null;
  };

  const protein = get("proteins");
  const carbs = get("carbohydrates");
  const fat = get("fat");
  const kj = get("energy-kj") ?? get("energy");
  let kcal = get("energy-kcal") ?? (kj != null ? kj / 4.184 : null);
  if (kcal == null && (protein != null || carbs != null || fat != null)) {
    kcal = kcalFromMacros(protein ?? 0, carbs ?? 0, fat ?? 0);
  }
  if (kcal == null) return null;
  // Nothing real has more than ~900 kcal per 100 g (pure fat). Larger values are data errors.
  if (kcal > 950) return null;

  const sodium = get("sodium");
  const salt = get("salt");
  return {
    kcal,
    protein: protein ?? 0,
    carbs: carbs ?? 0,
    fat: fat ?? 0,
    fiber: get("fiber"),
    sugar: get("sugars"),
    satfat: get("saturated-fat"),
    sodiumMg: sodium != null ? sodium * 1000 : salt != null ? salt * 400 : null,
  };
}

export function normalizeOffProduct(p: OffProduct | null | undefined): FoodData | null {
  if (!p?.code) return null;
  const per100 = offNutrients(p);
  if (!per100) return null;
  const name = (p.product_name_en || p.product_name || p.generic_name || "").trim() || "Unnamed product";
  const servingG = num(p.serving_quantity);
  return {
    source: "off",
    externalId: p.code,
    barcode: p.code,
    name,
    brand: cleanBrand(p.brands),
    imageUrl: p.image_front_small_url ?? null,
    basis: detectBasis(p),
    per100,
    servingG: servingG && servingG > 0 ? servingG : null,
    servingLabel: p.serving_size?.trim() || null,
    portions: [],
  };
}

/** Product lookup response: { status: 1, product } when found. */
export function normalizeOffProductResponse(json: { status?: number; product?: OffProduct } | null): FoodData | null {
  if (!json || json.status !== 1) return null;
  return normalizeOffProduct(json.product);
}

/**
 * A search result whose nutrition numbers aren't in the search index. Open Food Facts'
 * search often leaves them out even when the product has them, so these are shown
 * too, and their full details are fetched by barcode when tapped.
 */
function partialHit(p: OffProduct): FoodHit | null {
  const name = (p.product_name_en || p.product_name || p.generic_name || "").trim();
  if (!p.code || !name) return null;
  const servingG = num(p.serving_quantity);
  return {
    source: "off",
    externalId: p.code,
    barcode: p.code,
    name,
    brand: cleanBrand(p.brands),
    imageUrl: p.image_front_small_url ?? null,
    basis: detectBasis(p),
    per100: EMPTY_NUTRIENTS,
    servingG: servingG && servingG > 0 ? servingG : null,
    servingLabel: p.serving_size?.trim() || null,
    portions: [],
    needsLookup: true,
  };
}

/**
 * Search results: removes duplicates and ranks them. Products whose name contains
 * every word I typed come first; within those, ones with nutrition data first.
 */
export function normalizeOffSearch(json: { hits?: OffProduct[] } | null, query: string, limit = 20): FoodHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const ranked: Array<{ food: FoodHit; score: number }> = [];
  for (const [index, hit] of (json?.hits ?? []).entries()) {
    const food: FoodHit | null = normalizeOffProduct(hit) ?? partialHit(hit);
    if (!food || seen.has(food.externalId!)) continue;
    seen.add(food.externalId!);
    const haystack = `${food.name} ${food.brand ?? ""}`.toLowerCase();
    const matchesAll = words.every((w) => haystack.includes(w));
    const score = (matchesAll ? 100 : 0) + (food.needsLookup ? 0 : 10) + (food.imageUrl ? 2 : 0) + (food.brand ? 1 : 0) - index * 0.2;
    ranked.push({ food, score });
  }
  return ranked
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.food);
}

/** Barcodes are 8, 12, 13 or 14 digits. UPC-A (12) is also tried as EAN-13 with a leading 0. */
export function barcodeCandidates(raw: string): string[] {
  const code = raw.replace(/\D/g, "");
  if (![8, 12, 13, 14].includes(code.length)) return [];
  return code.length === 12 ? [code, `0${code}`] : [code];
}
