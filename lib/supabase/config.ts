/**
 * Reads the public Supabase settings.
 *
 * NEXT_PUBLIC_* values are baked into the app when it's built, so after changing
 * them on Vercel you must redeploy. The publishable key is safe to expose:
 * Row Level Security in the database is what protects the data.
 */

export interface SupabaseEnv {
  url: string;
  key: string;
}

interface RawEnv {
  url?: string;
  publishableKey?: string;
  anonKey?: string;
}

export function parseSupabaseEnv(raw: RawEnv): SupabaseEnv | null {
  const url = raw.url?.trim();
  // New Supabase projects call it the "publishable key"; older ones the "anon key". Either works.
  const key = (raw.publishableKey || raw.anonKey)?.trim();
  if (!url || !key) return null;
  if (!/^https:\/\/[^\s/]+/.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(url)) return null;
  return { url: url.replace(/\/+$/, ""), key };
}

// Each variable must be written out literally so Next.js can inline it at build time.
export const supabaseEnv: SupabaseEnv | null = parseSupabaseEnv({
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
});

export const isSupabaseConfigured = supabaseEnv !== null;
