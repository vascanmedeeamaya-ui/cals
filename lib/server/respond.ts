import "server-only";
import { NextResponse } from "next/server";
import { UpstreamError } from "./food-apis";

/** JSON that the phone and Vercel's edge may cache (food data is public). */
export function cachedJson(body: unknown, maxAgeSeconds: number): NextResponse {
  return NextResponse.json(body, {
    headers: { "Cache-Control": `private, max-age=300, s-maxage=${maxAgeSeconds}, stale-while-revalidate=${maxAgeSeconds * 4}` },
  });
}

/** A friendly error when Open Food Facts / USDA is down or slow. */
export function upstreamFailure(error: unknown): NextResponse {
  const service = error instanceof UpstreamError ? error.service : "The food database";
  const limited = error instanceof UpstreamError && error.status === 429;
  const message = limited
    ? `${service} is busy right now. Try again in a minute.`
    : `Couldn't reach ${service}. Try again in a moment.`;
  if (!(error instanceof UpstreamError)) console.error("[food api]", error);
  return NextResponse.json({ error: message }, { status: 502, headers: { "Cache-Control": "no-store" } });
}
