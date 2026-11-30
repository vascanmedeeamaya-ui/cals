import { handleIngest, ingestInfo } from "@/lib/server/ingest";
import { supabaseEnv } from "@/lib/supabase/config";

/** POST /api/ingest/steps: today's steps (or several days) from the iPhone Shortcut. */
export async function POST(request: Request) {
  return handleIngest(request, "steps", { env: supabaseEnv });
}

export function GET() {
  return ingestInfo("steps");
}
