import "server-only";
import type { AiDeps, UseRequest } from "./ai";
import { reply } from "./ai";
import { userSupabase } from "./auth";
import { liveAsk } from "./claude";
import { searchUsda } from "./food-apis";

/** Counts one AI request for the signed-in user (the database enforces the daily cap). */
const useRequest: UseRequest = async () => {
  const sb = await userSupabase();
  if (!sb) return { ok: true, remaining: 999 }; // local development without Supabase
  const { data: claims } = await sb.auth.getClaims();
  if (!claims?.claims?.sub) return { ok: false, response: reply(401, { error: "Please log in again.", code: "signed_out" }) };
  const { data, error } = await sb.rpc("use_ai_request");
  if (!error) return { ok: true, remaining: Number(data) };
  if (error.code === "P0001") {
    return { ok: false, response: reply(429, { error: `${error.message} It resets tomorrow; you can change the limit in Me.`, code: "daily_cap" }) };
  }
  if (error.code === "PGRST202" || error.code === "42883") {
    return { ok: false, response: reply(503, { error: "Your database needs the stage 5 update first (SETUP.md, step 6).", code: "db_update" }) };
  }
  console.error("[ai usage]", error);
  return { ok: false, response: reply(502, { error: "Couldn't check today's AI limit. Try again.", code: "usage" }) };
};

export function liveAiDeps(): AiDeps {
  return { ask: liveAsk(), useRequest, searchUsda };
}
