"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./config";

let client: SupabaseClient | null = null;

/** The browser Supabase client, or null if Supabase isn't set up yet. */
export function getSupabase(): SupabaseClient | null {
  if (!supabaseEnv) return null;
  if (!client) client = createBrowserClient(supabaseEnv.url, supabaseEnv.key);
  return client;
}
