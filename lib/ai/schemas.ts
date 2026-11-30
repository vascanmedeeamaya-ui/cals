/**
 * What the AI features exchange: the exact shape Claude must answer in (structured
 * outputs, so there's no free text to parse), and what the app receives.
 */
import { z } from "zod";

// ───────────────────────── what Claude returns ─────────────────────────

export const MealEstimateSchema = z.object({
  /** False when the photo or text isn't food (then items is empty). */
  is_food: z.boolean(),
  items: z.array(
    z.object({
      name: z.string().describe("Short, plain name, e.g. 'Fried egg' or 'Flat white (whole milk)'"),
      estimated_grams: z.number().describe("Edible amount in grams (millilitres for drinks)"),
      kcal: z.number(),
      protein_g: z.number(),
      carbs_g: z.number(),
      fat_g: z.number(),
      confidence: z.enum(["low", "medium", "high"]),
      note: z.string().nullable().describe("Assumptions worth knowing, e.g. 'assumed 1 tbsp olive oil'"),
      usda_query: z.string().describe("A generic USDA FoodData Central style name to look it up, e.g. 'Egg, whole, cooked, fried'"),
    }),
  ),
  overall_note: z.string().nullable(),
});
export type MealEstimate = z.infer<typeof MealEstimateSchema>;

export const LabelSchema = z.object({
  /** False when no nutrition table can be read. */
  readable: z.boolean(),
  product_name: z.string().nullable(),
  brand: z.string().nullable(),
  basis: z.enum(["g", "ml"]),
  per_100: z.object({
    kcal: z.number(),
    protein_g: z.number(),
    carbs_g: z.number(),
    fat_g: z.number(),
    fiber_g: z.number().nullable(),
    sugar_g: z.number().nullable(),
    satfat_g: z.number().nullable(),
    sodium_mg: z.number().nullable(),
  }),
  serving_size: z.number().nullable().describe("One serving in grams (or ml), if the label gives it"),
  serving_label: z.string().nullable().describe("e.g. '1 bar' or '2 biscuits'"),
});
export type LabelReading = z.infer<typeof LabelSchema>;

// ───────────────────────── requests from the app ─────────────────────────

/** About 4 MB of base64: a resized photo is far smaller. */
const IMAGE_MAX = 4_000_000;
const image = z.string().min(100).max(IMAGE_MAX).regex(/^[A-Za-z0-9+/=]+$/, "not base64");

export const MealRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("photo"), image, note: z.string().max(300).optional() }),
  z.object({ kind: z.literal("text"), text: z.string().trim().min(2).max(1000) }),
]);
export type MealRequest = z.infer<typeof MealRequestSchema>;

export const LabelRequestSchema = z.object({ image });

// ───────────────────────── what the app receives ─────────────────────────

export interface Per100 {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** One item to review. Nutrients are per 100 g, so changing the grams rescales them. */
export interface AiItem {
  id: string;
  name: string;
  grams: number;
  per100: Per100;
  confidence: "low" | "medium" | "high";
  note: string | null;
  /** Where the numbers come from: the USDA database (matched) or Claude's own estimate. */
  source: "usda" | "ai";
  usdaName: string | null;
}

export interface MealResponse {
  items: AiItem[];
  note: string | null;
  /** AI requests left today. */
  remaining: number;
}

export interface LabelResponse {
  reading: LabelReading;
  remaining: number;
}
