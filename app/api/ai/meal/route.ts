import { handleMeal } from "@/lib/server/ai";
import { liveAiDeps } from "@/lib/server/ai-live";

/** Claude can take a while to look at a photo. */
export const maxDuration = 60;

/** POST /api/ai/meal: a meal photo or description → items to review (nothing is logged here). */
export async function POST(request: Request) {
  return handleMeal(request, liveAiDeps());
}
