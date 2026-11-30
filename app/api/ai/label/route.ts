import { handleLabel } from "@/lib/server/ai";
import { liveAiDeps } from "@/lib/server/ai-live";

export const maxDuration = 60;

/** POST /api/ai/label: a nutrition label photo → the values for a custom food. */
export async function POST(request: Request) {
  return handleLabel(request, liveAiDeps());
}
