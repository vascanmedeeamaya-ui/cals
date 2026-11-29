/**
 * Building log entries (what gets saved when I log something). Pure functions:
 * they compute the nutrient snapshot for the amount eaten.
 */
import { findUnit, nutrientsForGrams, round2, unitOptions } from "./nutrition";
import type { FoodData } from "./types";

export type EntrySource =
  | "search"
  | "barcode"
  | "quick"
  | "recent"
  | "favorite"
  | "custom"
  | "copy"
  | "saved_meal"
  | "ai_photo"
  | "ai_text";

/** A log entry row as stored in the database. */
export interface LogEntry {
  id: string;
  log_date: string;
  meal_slot_id: string | null;
  food_id: string | null;
  name: string;
  brand: string | null;
  amount: number;
  unit: string;
  grams: number | null;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number | null;
  sugar_g: number | null;
  satfat_g: number | null;
  sodium_mg: number | null;
  source: EntrySource;
  is_ai_estimate: boolean;
  created_at: string;
}

const r = (n: number | null) => (n == null ? null : round2(n));

/** Nutrients and grams for `amount` of `unitId` of a food (used live in the portion sheet too). */
export function portionNutrients(food: Pick<FoodData, "basis" | "servingG" | "servingLabel" | "portions" | "per100">, amount: number, unitId: string) {
  const unit = findUnit(unitOptions(food), unitId);
  const grams = Math.max(0, amount) * unit.grams;
  return { unit, grams, ...nutrientsForGrams(food.per100, grams) };
}

export function buildFoodEntry(args: {
  id: string;
  food: FoodData;
  foodId: string | null;
  amount: number;
  unitId: string;
  date: string;
  mealSlotId: string | null;
  source: EntrySource;
  now?: Date;
}): LogEntry {
  const n = portionNutrients(args.food, args.amount, args.unitId);
  return {
    id: args.id,
    log_date: args.date,
    meal_slot_id: args.mealSlotId,
    food_id: args.foodId,
    name: args.food.name,
    brand: args.food.brand,
    amount: round2(args.amount),
    unit: n.unit.id,
    grams: round2(n.grams),
    kcal: round2(n.kcal),
    protein_g: round2(n.protein),
    carbs_g: round2(n.carbs),
    fat_g: round2(n.fat),
    fiber_g: r(n.fiber),
    sugar_g: r(n.sugar),
    satfat_g: r(n.satfat),
    sodium_mg: r(n.sodiumMg),
    source: args.source,
    is_ai_estimate: args.food.source === "ai",
    created_at: (args.now ?? new Date()).toISOString(),
  };
}

export interface QuickAddInput {
  name: string;
  kcal: number;
  protein?: number | null;
  carbs?: number | null;
  fat?: number | null;
}

/** "Quick add": just calories (and optional macros), no food from the database. */
export function buildQuickEntry(args: { id: string; input: QuickAddInput; date: string; mealSlotId: string | null; now?: Date }): LogEntry {
  const { input } = args;
  return {
    id: args.id,
    log_date: args.date,
    meal_slot_id: args.mealSlotId,
    food_id: null,
    name: input.name.trim() || "Quick add",
    brand: null,
    amount: 1,
    unit: "quick",
    grams: null,
    kcal: round2(Math.max(0, input.kcal)),
    protein_g: round2(Math.max(0, input.protein ?? 0)),
    carbs_g: round2(Math.max(0, input.carbs ?? 0)),
    fat_g: round2(Math.max(0, input.fat ?? 0)),
    fiber_g: null,
    sugar_g: null,
    satfat_g: null,
    sodium_mg: null,
    source: "quick",
    is_ai_estimate: false,
    created_at: (args.now ?? new Date()).toISOString(),
  };
}

/** Copies entries (e.g. yesterday's breakfast) to another day/meal, as new entries. */
export function copyEntries(entries: LogEntry[], to: { date: string; mealSlotId: string | null }, newId: () => string, now = new Date()): LogEntry[] {
  return entries.map((e, i) => ({
    ...e,
    id: newId(),
    log_date: to.date,
    meal_slot_id: to.mealSlotId,
    source: "copy",
    // Keep the original order: each copy is a millisecond after the previous one.
    created_at: new Date(now.getTime() + i).toISOString(),
  }));
}

/** The parts of a saved meal item needed to log it again. */
export type SavedItem = Pick<
  LogEntry,
  "food_id" | "name" | "brand" | "amount" | "unit" | "grams" | "kcal" | "protein_g" | "carbs_g" | "fat_g" | "fiber_g" | "sugar_g" | "satfat_g" | "sodium_mg"
>;

/** Turns a saved meal ("My usual breakfast") into new log entries for a day and meal. */
export function entriesFromSavedMeal(items: SavedItem[], to: { date: string; mealSlotId: string | null }, newId: () => string, now = new Date()): LogEntry[] {
  return items.map((i, index) => ({
    id: newId(),
    log_date: to.date,
    meal_slot_id: to.mealSlotId,
    food_id: i.food_id,
    name: i.name,
    brand: i.brand,
    amount: i.amount,
    unit: i.unit,
    grams: i.grams,
    kcal: i.kcal,
    protein_g: i.protein_g,
    carbs_g: i.carbs_g,
    fat_g: i.fat_g,
    fiber_g: i.fiber_g,
    sugar_g: i.sugar_g,
    satfat_g: i.satfat_g,
    sodium_mg: i.sodium_mg,
    source: "saved_meal",
    is_ai_estimate: false,
    created_at: new Date(now.getTime() + index).toISOString(),
  }));
}
