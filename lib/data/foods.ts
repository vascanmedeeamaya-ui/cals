/**
 * Reading and writing my foods, log and saved meals in Supabase.
 * Row Level Security in the database makes sure these only ever touch my own rows.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LogEntry } from "@/lib/food/entries";
import type { Basis, Food, FoodData, FoodSource, Portion } from "@/lib/food/types";
import type { MealSlot } from "@/lib/meals";

export interface FoodRow {
  id: string;
  source: FoodSource;
  external_id: string | null;
  barcode: string | null;
  name: string;
  brand: string | null;
  image_url: string | null;
  basis: Basis;
  kcal_100: number;
  protein_100: number;
  carbs_100: number;
  fat_100: number;
  fiber_100: number | null;
  sugar_100: number | null;
  satfat_100: number | null;
  sodium_mg_100: number | null;
  serving_g: number | null;
  serving_label: string | null;
  portions: Portion[] | null;
  is_favorite: boolean;
  use_count: number;
  last_used_at: string | null;
  last_amount: number | null;
  last_unit: string | null;
  copied_from_id: string | null;
}

export interface SavedMealItem {
  id: string;
  saved_meal_id: string;
  food_id: string | null;
  sort_order: number;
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
}

export interface SavedMeal {
  id: string;
  name: string;
  items: SavedMealItem[];
}

const n = (v: unknown): number | null => (v == null ? null : Number(v));

export function rowToFood(row: FoodRow): Food {
  return {
    id: row.id,
    source: row.source,
    externalId: row.external_id,
    barcode: row.barcode,
    name: row.name,
    brand: row.brand,
    imageUrl: row.image_url,
    basis: row.basis,
    per100: {
      kcal: Number(row.kcal_100),
      protein: Number(row.protein_100),
      carbs: Number(row.carbs_100),
      fat: Number(row.fat_100),
      fiber: n(row.fiber_100),
      sugar: n(row.sugar_100),
      satfat: n(row.satfat_100),
      sodiumMg: n(row.sodium_mg_100),
    },
    servingG: n(row.serving_g),
    servingLabel: row.serving_label,
    portions: Array.isArray(row.portions) ? row.portions : [],
    isFavorite: row.is_favorite,
    useCount: row.use_count,
    lastUsedAt: row.last_used_at,
    lastAmount: n(row.last_amount),
    lastUnit: row.last_unit,
  };
}

export function foodToRow(food: FoodData): Omit<FoodRow, "id" | "is_favorite" | "use_count" | "last_used_at" | "last_amount" | "last_unit" | "copied_from_id"> {
  return {
    source: food.source,
    external_id: food.externalId,
    barcode: food.barcode,
    name: food.name.slice(0, 200),
    brand: food.brand,
    image_url: food.imageUrl,
    basis: food.basis,
    kcal_100: food.per100.kcal,
    protein_100: food.per100.protein,
    carbs_100: food.per100.carbs,
    fat_100: food.per100.fat,
    fiber_100: food.per100.fiber,
    sugar_100: food.per100.sugar,
    satfat_100: food.per100.satfat,
    sodium_mg_100: food.per100.sodiumMg,
    serving_g: food.servingG,
    serving_label: food.servingLabel,
    portions: food.portions,
  };
}

function check<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

const ENTRY_COLUMNS = "*";

export async function fetchMealSlots(sb: SupabaseClient): Promise<MealSlot[]> {
  return check(await sb.rpc("ensure_meal_slots")) as MealSlot[];
}

export async function fetchDayEntries(sb: SupabaseClient, date: string): Promise<LogEntry[]> {
  const rows = check(await sb.from("log_entries").select(ENTRY_COLUMNS).eq("log_date", date).order("created_at")) as LogEntry[];
  return rows.map(normalizeEntry);
}

/** Numbers can come back as strings from Postgres "numeric"; make sure they're numbers. */
export function normalizeEntry(e: LogEntry): LogEntry {
  return {
    ...e,
    amount: Number(e.amount),
    grams: n(e.grams),
    kcal: Number(e.kcal),
    protein_g: Number(e.protein_g),
    carbs_g: Number(e.carbs_g),
    fat_g: Number(e.fat_g),
    fiber_g: n(e.fiber_g),
    sugar_g: n(e.sugar_g),
    satfat_g: n(e.satfat_g),
    sodium_mg: n(e.sodium_mg),
  };
}

export async function fetchRecentFoods(sb: SupabaseClient, limit = 20): Promise<Food[]> {
  const rows = check(await sb.from("foods").select("*").not("last_used_at", "is", null).order("last_used_at", { ascending: false }).limit(limit)) as FoodRow[];
  return rows.map(rowToFood);
}

export async function fetchFavoriteFoods(sb: SupabaseClient): Promise<Food[]> {
  const rows = check(await sb.from("foods").select("*").eq("is_favorite", true).order("name")) as FoodRow[];
  return rows.map(rowToFood);
}

/** Words typed into search, made safe for a PostgREST "ilike" filter. */
function likePattern(q: string): string {
  return `%${q.replace(/[%_,()*\\]/g, " ").trim().replace(/\s+/g, "%")}%`;
}

export async function searchMyFoods(sb: SupabaseClient, q: string): Promise<Food[]> {
  const pattern = likePattern(q);
  const rows = check(
    await sb.from("foods").select("*").or(`name.ilike.${pattern},brand.ilike.${pattern}`).order("use_count", { ascending: false }).limit(15),
  ) as FoodRow[];
  return rows.map(rowToFood);
}

export async function findFoodByBarcode(sb: SupabaseClient, codes: string[]): Promise<Food | null> {
  if (codes.length === 0) return null;
  const rows = check(await sb.from("foods").select("*").in("barcode", codes).order("updated_at", { ascending: false }).limit(1)) as FoodRow[];
  return rows[0] ? rowToFood(rows[0]) : null;
}

export async function fetchFood(sb: SupabaseClient, id: string): Promise<Food | null> {
  const rows = check(await sb.from("foods").select("*").eq("id", id).limit(1)) as FoodRow[];
  return rows[0] ? rowToFood(rows[0]) : null;
}

/**
 * Saves a food in my database (or finds my existing copy of an Open Food Facts /
 * USDA food) and returns it with its id.
 */
export async function ensureFood(sb: SupabaseClient, food: FoodData, copiedFromId: string | null = null): Promise<Food> {
  const shared = (food.source === "off" || food.source === "usda") && food.externalId;
  if (shared) {
    const existing = check(
      await sb.from("foods").select("*").eq("source", food.source).eq("external_id", food.externalId!).limit(1),
    ) as FoodRow[];
    if (existing[0]) return rowToFood(existing[0]);
  }
  const inserted = await sb.from("foods").insert({ ...foodToRow(food), copied_from_id: copiedFromId }).select("*").single();
  if (inserted.error && shared && inserted.error.code === "23505") {
    // Saved at the same moment elsewhere: use that copy.
    const again = check(await sb.from("foods").select("*").eq("source", food.source).eq("external_id", food.externalId!).limit(1)) as FoodRow[];
    if (again[0]) return rowToFood(again[0]);
  }
  return rowToFood(check(inserted) as FoodRow);
}

export async function setFavorite(sb: SupabaseClient, foodId: string, favorite: boolean): Promise<void> {
  check(await sb.from("foods").update({ is_favorite: favorite }).eq("id", foodId).select("id"));
}

export async function insertEntries(sb: SupabaseClient, entries: LogEntry[]): Promise<void> {
  if (entries.length === 0) return;
  // upsert on id: saving the same entry twice (a retry) never creates a duplicate.
  check(await sb.from("log_entries").upsert(entries, { onConflict: "id" }).select("id"));
}

export async function deleteEntries(sb: SupabaseClient, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  check(await sb.from("log_entries").delete().in("id", ids).select("id"));
}

export async function updateEntry(sb: SupabaseClient, entry: LogEntry): Promise<void> {
  const { id, created_at: _createdAt, ...rest } = entry;
  void _createdAt;
  check(await sb.from("log_entries").update(rest).eq("id", id).select("id"));
}

export async function fetchSavedMeals(sb: SupabaseClient): Promise<SavedMeal[]> {
  const meals = check(await sb.from("saved_meals").select("id,name").order("name")) as Array<{ id: string; name: string }>;
  if (meals.length === 0) return [];
  const items = check(await sb.from("saved_meal_items").select("*").order("sort_order")) as SavedMealItem[];
  return meals.map((m) => ({ ...m, items: items.filter((i) => i.saved_meal_id === m.id).map((i) => ({ ...i, amount: Number(i.amount), kcal: Number(i.kcal), protein_g: Number(i.protein_g), carbs_g: Number(i.carbs_g), fat_g: Number(i.fat_g), grams: n(i.grams) })) }));
}

export async function createSavedMeal(sb: SupabaseClient, id: string, name: string, entries: LogEntry[]): Promise<void> {
  check(await sb.from("saved_meals").insert({ id, name: name.trim().slice(0, 80) }).select("id"));
  const items = entries.map((e, i) => ({
    saved_meal_id: id,
    food_id: e.food_id,
    sort_order: i,
    name: e.name,
    brand: e.brand,
    amount: e.amount,
    unit: e.unit,
    grams: e.grams,
    kcal: e.kcal,
    protein_g: e.protein_g,
    carbs_g: e.carbs_g,
    fat_g: e.fat_g,
    fiber_g: e.fiber_g,
    sugar_g: e.sugar_g,
    satfat_g: e.satfat_g,
    sodium_mg: e.sodium_mg,
  }));
  check(await sb.from("saved_meal_items").insert(items).select("id"));
}

export async function deleteSavedMeal(sb: SupabaseClient, id: string): Promise<void> {
  check(await sb.from("saved_meals").delete().eq("id", id).select("id"));
}
