import { NextResponse } from "next/server";
import { barcodeCandidates } from "@/lib/food/off";
import { requireUser } from "@/lib/server/auth";
import { lookupBarcode } from "@/lib/server/food-apis";
import { cachedJson, upstreamFailure } from "@/lib/server/respond";

/** GET /api/food/barcode/3017624010701 → { food } or { food: null } when not found. */
export async function GET(_request: Request, ctx: { params: Promise<{ code: string }> }) {
  const denied = await requireUser();
  if (denied) return denied;
  const { code } = await ctx.params;
  if (barcodeCandidates(code).length === 0) {
    return NextResponse.json({ error: "That doesn't look like a barcode." }, { status: 400 });
  }
  try {
    const food = await lookupBarcode(code);
    // Found products change rarely; "not found" is cached briefly in case someone adds it.
    return cachedJson({ food }, food ? 7 * 24 * 3600 : 3600);
  } catch (error) {
    return upstreamFailure(error);
  }
}
