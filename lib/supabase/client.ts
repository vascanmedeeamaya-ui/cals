"use client";

import { createBrowserClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./config";

let client: SupabaseClient | null = null;
let recoveryClient: SupabaseClient | null = null;

/** The browser Supabase client, or null if Supabase isn't set up yet. */
export function getSupabase(): SupabaseClient | null {
  if (!supabaseEnv) return null;
  // No automatic retries inside the library: with no signal they'd keep a save "Saving…"
  // for 7 seconds. React Query retries reads itself, and the outbox handles writes.
  if (!client) client = createBrowserClient(supabaseEnv.url, supabaseEnv.key, { db: { retry: false } });
  return client;
}

/**
 * A separate client only for "forgot password".
 *
 * The reset link is opened from the Mail app, which opens Safari, and on iPhone Safari
 * can't see the Home Screen app's storage. The normal client uses a flow that needs
 * a secret saved where the request was made, so here we use the "implicit" flow:
 * the link itself carries everything needed. Nothing is saved, so it can't interfere
 * with the normal login.
 */
export function getRecoverySupabase(): SupabaseClient | null {
  if (!supabaseEnv) return null;
  if (!recoveryClient) {
    recoveryClient = createClient(supabaseEnv.url, supabaseEnv.key, {
      auth: {
        flowType: "implicit",
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: true,
        storageKey: "karori-recovery",
      },
    });
  }
  return recoveryClient;
}
