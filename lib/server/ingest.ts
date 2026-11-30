import "server-only";
import { createClient } from "@supabase/supabase-js";
import { parseSteps, parseWeight, tokenFromHeader, type Parsed, type StepsItem, type WeightItem } from "@/lib/ingest";
import type { SupabaseEnv } from "@/lib/supabase/config";

/**
 * POST /api/ingest/steps and /api/ingest/weight: what the iPhone Shortcut calls.
 * The token in "Authorization: Bearer …" decides whose account it goes into; the
 * database checks it (only its hash is stored) and does the writing.
 */

export type IngestKind = "steps" | "weight";

const MAX_BODY_BYTES = 64 * 1024;
const NO_STORE = { "Cache-Control": "no-store" };

const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: NO_STORE });

export interface IngestDeps {
  env: SupabaseEnv | null;
  fetch?: typeof fetch;
}

function savedMessage(kind: IngestKind, items: Array<StepsItem | WeightItem>): string {
  if (items.length > 1) return `Saved ${kind === "steps" ? "steps" : "weight"} for ${items.length} days.`;
  const item = items[0];
  const when = item.date ? `for ${item.date}` : "for today";
  return "steps" in item ? `Saved ${item.steps.toLocaleString("en")} steps ${when}.` : `Saved ${item.kg} kg ${when}.`;
}

export async function handleIngest(request: Request, kind: IngestKind, deps: IngestDeps): Promise<Response> {
  if (!deps.env) return reply(503, { error: "Karori isn't connected to its database yet (SETUP.md, steps 2–4)." });

  const token = tokenFromHeader(request.headers.get("authorization"));
  if (!token) {
    return reply(401, { error: "Missing token. In Get Contents of URL, add the header Authorization with the value: Bearer, a space, then your token from Karori → Me → Apple Health." });
  }

  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return reply(413, { error: "That's too much at once." });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: `The request body must be JSON, like {"${kind === "steps" ? "steps" : "kg"}": ${kind === "steps" ? 8421 : 72.4}}. In Get Contents of URL, set Request Body to JSON.` });
  }

  const parsed: Parsed<StepsItem | WeightItem> = kind === "steps" ? parseSteps(body) : parseWeight(body);
  if (!parsed.ok) return reply(400, { error: parsed.error });

  const sb = createClient(deps.env.url, deps.env.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: deps.fetch ? { fetch: deps.fetch } : undefined,
  });
  const { data, error } =
    kind === "steps"
      ? await sb.rpc("ingest_steps", { p_token: token, p_days: parsed.items })
      : await sb.rpc("ingest_weight", { p_token: token, p_entries: parsed.items });

  if (error) {
    if (error.code === "28000") return reply(401, { error: "This token isn't valid any more. Make a new one in Karori → Me → Apple Health, and paste it into the Shortcut." });
    if (error.code === "22023" || error.code === "23514") return reply(400, { error: error.message });
    if (error.code === "PGRST202" || error.code === "42883") return reply(503, { error: "Karori's database needs the stage 3 update first (SETUP.md, step 6)." });
    console.error("[ingest]", error);
    return reply(502, { error: "Couldn't save right now. The Shortcut can try again later." });
  }
  return reply(200, { saved: Number(data), message: savedMessage(kind, parsed.items) });
}

/** Opening the address in Safari shows what it's for (instead of an error page). */
export function ingestInfo(kind: IngestKind): Response {
  const example = kind === "steps" ? { steps: 8421 } : { kg: 72.4 };
  return reply(200, {
    about: `Karori's ${kind} endpoint for the iPhone Shortcut. It takes POST requests only.`,
    send: { method: "POST", headers: { Authorization: "Bearer <your token>", "Content-Type": "application/json" }, body: example },
  });
}
