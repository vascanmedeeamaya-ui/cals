import { connection } from "next/server";

/** GET /api/ai/status: whether the AI features are set up (an Anthropic key is on the server). */
export async function GET() {
  await connection(); // check on each request, not once at build time
  return Response.json({ enabled: !!process.env.ANTHROPIC_API_KEY?.trim() }, { headers: { "Cache-Control": "no-store" } });
}
