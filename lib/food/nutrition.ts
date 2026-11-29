import type { Amounts, Basis, FoodData, Nutrients } from "./types";

/** One way to measure a food: grams/ml, a serving, or a household portion. */
export interface UnitOption {
  /** Stored with each log entry: "g", "ml", "serving" or "portion:<label>". */
  id: string;
  /** Short label for buttons, e.g. "g", "serving", "cup, chopped". */
  label: string;
  /** How many g (or ml) one of this unit is. */
  grams: number;
}

/** Removes a leading "1 " so "1 cup, chopped" reads well after "2 ×". */
function portionName(label: string): string {
  return label.replace(/^1\s+/, "").trim() || label;
}

export function unitOptions(food: Pick<FoodData, "basis" | "servingG" | "servingLabel" | "portions">): UnitOption[] {
  const options: UnitOption[] = [{ id: food.basis, label: food.basis, grams: 1 }];
  if (food.servingG && food.servingG > 0) {
    options.push({ id: "serving", label: "serving", grams: food.servingG });
  }
  for (const p of food.portions) {
    if (p.grams > 0 && !options.some((o) => o.id === `portion:${p.label}`)) {
      options.push({ id: `portion:${p.label}`, label: portionName(p.label), grams: p.grams });
    }
  }
  return options;
}

/** Finds a unit by id, falling back to grams/ml (e.g. if a portion no longer exists). */
export function findUnit(options: UnitOption[], unitId: string | null | undefined): UnitOption {
  return options.find((o) => o.id === unitId) ?? options[0];
}

/** The amount to suggest when I pick a food: last time's amount, else one serving, else 100 g. */
export function defaultAmount(
  food: Pick<FoodData, "basis" | "servingG" | "servingLabel" | "portions"> & { lastAmount?: number | null; lastUnit?: string | null },
): { amount: number; unitId: string } {
  const options = unitOptions(food);
  if (food.lastAmount && food.lastAmount > 0 && food.lastUnit && options.some((o) => o.id === food.lastUnit)) {
    return { amount: food.lastAmount, unitId: food.lastUnit };
  }
  if (food.servingG) return { amount: 1, unitId: "serving" };
  return { amount: 100, unitId: food.basis };
}

const scale = (value: number | null, grams: number) => (value == null ? null : (value * grams) / 100);

/** Nutrients for a given number of g/ml, from per-100 values. */
export function nutrientsForGrams(per100: Nutrients, grams: number): Amounts {
  const g = Math.max(0, grams);
  return {
    kcal: (per100.kcal * g) / 100,
    protein: (per100.protein * g) / 100,
    carbs: (per100.carbs * g) / 100,
    fat: (per100.fat * g) / 100,
    fiber: scale(per100.fiber, g),
    sugar: scale(per100.sugar, g),
    satfat: scale(per100.satfat, g),
    sodiumMg: scale(per100.sodiumMg, g),
  };
}

/** Adds up kcal and macros across entries (e.g. a meal or a whole day). */
export function sumAmounts(items: Array<Pick<Amounts, "kcal" | "protein" | "carbs" | "fat">>): Pick<Amounts, "kcal" | "protein" | "carbs" | "fat"> {
  return items.reduce(
    (t, i) => ({ kcal: t.kcal + i.kcal, protein: t.protein + i.protein, carbs: t.carbs + i.carbs, fat: t.fat + i.fat }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

/** Energy estimated from macros (4/4/9 kcal per gram), for labels that don't list energy. */
export function kcalFromMacros(protein: number, carbs: number, fat: number): number {
  return protein * 4 + carbs * 4 + fat * 9;
}

/** Rounds for storage: 2 decimals is plenty and keeps sums tidy. */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** "1,240" */
export function formatKcal(n: number): string {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(Math.round(n));
}

/** Macros: one decimal under 10 g, whole numbers above ("4.5 g", "23 g"). */
export function formatGrams(n: number): string {
  const v = Math.max(0, n);
  return v < 10 ? String(Math.round(v * 10) / 10) : String(Math.round(v));
}

/** How an amount reads in the log: "150 g", "1 serving", "2 × slice". */
export function formatAmount(amount: number, unitId: string, basis: Basis = "g"): string {
  const a = Math.round(amount * 100) / 100;
  if (unitId === "g" || unitId === "ml") return `${a} ${unitId}`;
  if (unitId === "serving") return `${a} ${a === 1 ? "serving" : "servings"}`;
  if (unitId.startsWith("portion:")) {
    const label = portionName(unitId.slice("portion:".length));
    return a === 1 ? label : `${a} × ${label}`;
  }
  if (unitId === "quick") return "quick add";
  return `${a} ${unitId || basis}`;
}
