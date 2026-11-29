/** Shared food types. Nutrients are always per 100 g (or per 100 ml for drinks). */

export type FoodSource = "off" | "usda" | "custom" | "ai";
export type Basis = "g" | "ml";

export interface Nutrients {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number | null;
  sugar: number | null;
  satfat: number | null;
  sodiumMg: number | null;
}

/** A household measure, e.g. { label: "1 cup, chopped", grams: 160 }. */
export interface Portion {
  label: string;
  grams: number;
}

/** A food from any source, before it's saved in my database. */
export interface FoodData {
  source: FoodSource;
  /** Open Food Facts barcode or USDA fdcId. */
  externalId: string | null;
  barcode: string | null;
  name: string;
  brand: string | null;
  imageUrl: string | null;
  basis: Basis;
  per100: Nutrients;
  /** Size of one serving in g/ml, if known (e.g. one biscuit = 11 g). */
  servingG: number | null;
  /** How the label describes a serving, e.g. "1 portion (330 ml)". */
  servingLabel: string | null;
  portions: Portion[];
}

/** A search result. needsLookup = nutrition must be fetched by barcode before logging. */
export interface FoodHit extends FoodData {
  needsLookup?: boolean;
}

/** A food saved in my database. */
export interface Food extends FoodData {
  id: string;
  isFavorite: boolean;
  useCount: number;
  lastUsedAt: string | null;
  lastAmount: number | null;
  lastUnit: string | null;
}

/** Nutrient totals for something I ate (not per 100). */
export interface Amounts {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number | null;
  sugar: number | null;
  satfat: number | null;
  sodiumMg: number | null;
}

export const EMPTY_NUTRIENTS: Nutrients = {
  kcal: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  fiber: null,
  sugar: null,
  satfat: null,
  sodiumMg: null,
};
