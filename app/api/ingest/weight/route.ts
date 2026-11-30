import { handleIngest, ingestInfo } from "@/lib/server/ingest";
import { supabaseEnv } from "@/lib/supabase/config";

/** POST /api/ingest/weight: a weigh-in from Apple Health (e.g. a smart scale), via the iPhone Shortcut. */
export async function POST(request: Request) {
  return handleIngest(request, "weight", { env: supabaseEnv });
}

export function GET() {
  return ingestInfo("weight");
}
