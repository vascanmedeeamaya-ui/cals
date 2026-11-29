/**
 * USDA FoodData Central → Karori food.
 * Used for generic foods (chicken breast, rice, banana…). Values are per 100 g.
 */
import type { FoodData, Nutrients, Portion } from "./types";

/** Generic (non-branded) foods only; branded products come from Open Food Facts. */
export const USDA_DATA_TYPES = ["Foundation", "SR Legacy", "Survey (FNDDS)"];

export interface UsdaNutrient {
  nutrientId?: number;
  nutrientNumber?: string;
  nutrientName?: string;
  unitName?: string;
  value?: number;
}

export interface UsdaFood {
  fdcId: number;
  description: string;
  dataType?: string;
  foodNutrients?: UsdaNutrient[];
  foodMeasures?: Array<{ disseminationText?: string; gramWeight?: number; rank?: number }>;
}

// Nutrient ids (and the older "numbers") in FoodData Central.
const IDS = {
  kcal: [1008, 2047, 2048],
  kj: [1062],
  protein: [1003],
  fat: [1004],
  carbs: [1005],
  fiber: [1079],
  sugar: [2000, 1063],
  satfat: [1258],
  sodiumMg: [1093],
};
const NUMBERS: Record<keyof typeof IDS, string[]> = {
  kcal: ["208", "957", "958"],
  kj: ["268"],
  protein: ["203"],
  fat: ["204"],
  carbs: ["205"],
  fiber: ["291"],
  sugar: ["269"],
  satfat: ["606"],
  sodiumMg: ["307"],
};

function pick(nutrients: UsdaNutrient[], key: keyof typeof IDS): number | null {
  for (const id of IDS[key]) {
    const n = nutrients.find((x) => x.nutrientId === id && typeof x.value === "number");
    if (n && (key !== "kcal" || (n.unitName ?? "KCAL").toUpperCase() === "KCAL")) return n.value!;
  }
  for (const number of NUMBERS[key]) {
    const n = nutrients.find((x) => x.nutrientNumber === number && typeof x.value === "number");
    if (n && (key !== "kcal" || (n.unitName ?? "KCAL").toUpperCase() === "KCAL")) return n.value!;
  }
  return null;
}

export function usdaNutrients(food: UsdaFood): Nutrients | null {
  const list = food.foodNutrients ?? [];
  const kj = pick(list, "kj");
  const kcal = pick(list, "kcal") ?? (kj != null ? kj / 4.184 : null);
  if (kcal == null) return null;
  return {
    kcal,
    protein: pick(list, "protein") ?? 0,
    carbs: pick(list, "carbs") ?? 0,
    fat: pick(list, "fat") ?? 0,
    fiber: pick(list, "fiber"),
    sugar: pick(list, "sugar"),
    satfat: pick(list, "satfat"),
    sodiumMg: pick(list, "sodiumMg"),
  };
}

/** "Chicken, broilers or fryers, breast, meat only, cooked, roasted" stays as is; ALL CAPS gets tamed. */
function tidyName(description: string): string {
  const d = description.trim();
  return d === d.toUpperCase() ? d.charAt(0) + d.slice(1).toLowerCase() : d;
}

function portions(food: UsdaFood): Portion[] {
  const out: Portion[] = [];
  const sorted = [...(food.foodMeasures ?? [])].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  for (const m of sorted) {
    const label = m.disseminationText?.trim();
    if (!label || !m.gramWeight || m.gramWeight <= 0 || /quantity not specified/i.test(label)) continue;
    if (out.some((p) => p.label === label)) continue;
    out.push({ label, grams: Math.round(m.gramWeight * 10) / 10 });
    if (out.length >= 6) break;
  }
  return out;
}

export function normalizeUsdaFood(food: UsdaFood): FoodData | null {
  const per100 = usdaNutrients(food);
  if (!per100 || !food.description) return null;
  return {
    source: "usda",
    externalId: String(food.fdcId),
    barcode: null,
    name: tidyName(food.description),
    brand: null,
    imageUrl: null,
    basis: "g",
    per100,
    servingG: null,
    servingLabel: null,
    portions: portions(food),
  };
}

export function normalizeUsdaSearch(json: { foods?: UsdaFood[] } | null, limit = 15): FoodData[] {
  const seen = new Set<string>();
  const out: FoodData[] = [];
  for (const f of json?.foods ?? []) {
    const food = normalizeUsdaFood(f);
    if (!food) continue;
    const key = food.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(food);
    if (out.length >= limit) break;
  }
  return out;
}
