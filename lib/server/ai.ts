import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { pickUsdaMatch, toAiItems } from "@/lib/ai/match";
import { LabelRequestSchema, LabelSchema, MealEstimateSchema, MealRequestSchema, type LabelResponse, type MealResponse } from "@/lib/ai/schemas";
import type { FoodData } from "@/lib/food/types";
import type { Ask } from "./claude";

/**
 * POST /api/ai/meal (a photo or a description → items to review) and
 * POST /api/ai/label (a nutrition label photo → a custom food).
 * Nothing is logged here: the app always shows a review sheet first.
 */

export const MEAL_SYSTEM = `You estimate the nutrition of meals for a calorie-tracking app. Work in metric.

For each distinct food or drink, estimate the edible amount actually there (grams; millilitres for drinks) and its calories, protein, carbs and fat for that amount.
- Assume realistic, typical portions for what is shown or described. In photos, judge amounts from cues like plate size, cutlery, hands and packaging.
- Account for hidden calories: cooking oil or butter, sauces, dressings, sugar and milk in drinks. Say what you assumed in the item's note (e.g. "assumed 1 tbsp olive oil").
- Split a meal into its main parts (e.g. rice, chicken, sauce) when that gives a better estimate; don't list garnishes separately.
- Be honest about uncertainty through confidence: "high" only when both the food and the amount are clear.
- usda_query: a generic name as it would appear in USDA FoodData Central, e.g. "Rice, white, long-grain, cooked".
- If there is no food or drink, set is_food to false and return no items.
Keep names short and in English.`;

export const LABEL_SYSTEM = `You read nutrition labels from photos for a calorie-tracking app.
- Give values per 100 g, or per 100 ml for drinks (basis "ml"). If the label only gives values per serving, convert them to per 100 using the serving size.
- Energy in kcal. If only kJ is given, divide by 4.184.
- Sodium in mg. If only salt is given, sodium mg = salt g × 400.
- Use null for values the label doesn't show. Copy the product name and brand if visible.
- If you can't read a nutrition table, set readable to false.`;

export type UseRequest = () => Promise<{ ok: true; remaining: number } | { ok: false; response: Response }>;

export interface AiDeps {
  /** Null until the Anthropic key is set. */
  ask: Ask | null;
  /** Counts one request against my daily AI cap. */
  useRequest: UseRequest;
  searchUsda: (query: string) => Promise<FoodData[]>;
  newId?: () => string;
}

const NO_STORE = { "Cache-Control": "no-store" };
export const reply = (status: number, body: unknown) => Response.json(body, { status, headers: NO_STORE });

const NOT_SET_UP = { error: "AI isn't set up yet: the Anthropic key needs adding on Vercel (SETUP.md, step 9).", code: "not_configured" };

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

/** Turns an SDK error into a friendly reply. */
function apiFailure(error: unknown): Response {
  if (error instanceof Anthropic.RateLimitError) return reply(429, { error: "The AI is busy right now. Try again in a minute.", code: "busy" });
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return reply(503, { error: "The Anthropic key isn't working. Check it on Vercel (SETUP.md, step 9).", code: "bad_key" });
  }
  if (error instanceof Anthropic.APIConnectionTimeoutError) return reply(504, { error: "The AI took too long. Try again, or describe the meal in words.", code: "timeout" });
  if (error instanceof Anthropic.BadRequestError && /credit|billing|balance/i.test(error.message)) {
    return reply(402, { error: "Your Anthropic account is out of credit. Add some in the Anthropic Console.", code: "no_credit" });
  }
  console.error("[ai]", error);
  return reply(502, { error: "Couldn't reach the AI. Try again in a moment.", code: "upstream" });
}

const NO_ESTIMATE = { error: "Couldn't estimate this. Try searching for it instead.", code: "no_estimate" };

/** Looks each item up in USDA, giving up on slow lookups (Claude's numbers are used then). */
async function usdaMatches(items: Array<{ usda_query: string; name: string; estimated_grams: number; kcal: number; protein_g: number; carbs_g: number; fat_g: number; confidence: "low" | "medium" | "high"; note: string | null }>, search: AiDeps["searchUsda"]) {
  const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
  return Promise.all(
    items.map(async (item) => {
      const q = item.usda_query.trim().slice(0, 80);
      if (q.length < 2) return null;
      try {
        return pickUsdaMatch(item, await withTimeout(search(q), 4000));
      } catch {
        return null;
      }
    }),
  );
}

export async function handleMeal(request: Request, deps: AiDeps): Promise<Response> {
  if (!deps.ask) return reply(503, NOT_SET_UP);
  const parsed = MealRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return reply(400, { error: "Send a photo or a description of the meal.", code: "bad_request" });
  const body = parsed.data;

  const usage = await deps.useRequest();
  if (!usage.ok) return usage.response;

  const content: Anthropic.Beta.BetaContentBlockParam[] =
    body.kind === "photo"
      ? [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: body.image } },
          { type: "text", text: `Estimate everything eaten or drunk in this photo.${body.note?.trim() ? `\nWhat I added about it: """${body.note.trim()}"""` : ""}` },
        ]
      : [{ type: "text", text: `Estimate this meal, as I described it:\n"""${body.text}"""` }];

  let result;
  try {
    result = await deps.ask({ system: MEAL_SYSTEM, content, schema: MealEstimateSchema, effort: body.kind === "photo" ? "medium" : "low" });
  } catch (error) {
    return apiFailure(error);
  }
  if (!result.ok) return reply(422, NO_ESTIMATE);
  if (!result.data.is_food || result.data.items.length === 0) {
    return reply(422, {
      error: body.kind === "photo" ? "Couldn't spot any food in that photo. Try another, or describe it in words." : "Couldn't find any food in that description.",
      code: "not_food",
    });
  }

  const matches = await usdaMatches(result.data.items, deps.searchUsda);
  const items = toAiItems(result.data, matches, deps.newId ?? (() => crypto.randomUUID()));
  const out: MealResponse = { items, note: result.data.overall_note?.trim() || null, remaining: usage.remaining };
  return reply(200, out);
}

export async function handleLabel(request: Request, deps: AiDeps): Promise<Response> {
  if (!deps.ask) return reply(503, NOT_SET_UP);
  const parsed = LabelRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return reply(400, { error: "Send a photo of the nutrition label.", code: "bad_request" });

  const usage = await deps.useRequest();
  if (!usage.ok) return usage.response;

  let result;
  try {
    result = await deps.ask({
      system: LABEL_SYSTEM,
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: parsed.data.image } },
        { type: "text", text: "Read the nutrition label in this photo." },
      ],
      schema: LabelSchema,
      effort: "low",
    });
  } catch (error) {
    return apiFailure(error);
  }
  if (!result.ok) return reply(422, NO_ESTIMATE);
  if (!result.data.readable) return reply(422, { error: "Couldn't read a nutrition table. Try a closer, sharper photo of the label.", code: "unreadable" });
  const out: LabelResponse = { reading: result.data, remaining: usage.remaining };
  return reply(200, out);
}
