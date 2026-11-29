import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { normalizeQuery, searchUsda } from "@/lib/server/food-apis";
import { cachedJson, upstreamFailure } from "@/lib/server/respond";

/** GET /api/food/usda?q=chicken+breast → generic foods from USDA FoodData Central. */
export async function GET(request: NextRequest) {
  const denied = await requireUser();
  if (denied) return denied;
  const q = normalizeQuery(request.nextUrl.searchParams.get("q"));
  if (q.length < 2) return NextResponse.json({ foods: [] });
  try {
    return cachedJson({ foods: await searchUsda(q) }, 24 * 3600);
  } catch (error) {
    return upstreamFailure(error);
  }
}
