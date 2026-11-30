import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { supabaseEnv } from "@/lib/supabase/config";

/** A Supabase client acting as the signed-in user (from their session cookies), or null without Supabase. */
export async function userSupabase() {
  if (!supabaseEnv) return null;
  const cookieStore = await cookies();
  return createServerClient(supabaseEnv.url, supabaseEnv.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: () => {},
    },
  });
}

/**
 * Makes sure the request comes from a signed-in Karori user (so the app's server
 * can't be used as a free proxy for the food databases).
 * Returns null when OK, or a 401 response to send back.
 * While Supabase isn't set up yet, everything is allowed (local development).
 */
export async function requireUser(): Promise<NextResponse | null> {
  if (!supabaseEnv) return null;
  const cookieStore = await cookies();
  const supabase = createServerClient(supabaseEnv.url, supabaseEnv.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      // Route handlers here only read the session; the app refreshes it in the browser.
      setAll: () => {},
    },
  });
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) {
    return NextResponse.json({ error: "Please log in again." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  return null;
}
