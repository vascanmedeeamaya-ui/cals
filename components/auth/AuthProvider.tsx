"use client";

import type { User } from "@supabase/supabase-js";
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/**
 * - loading:        reading the saved session (usually instant)
 * - signed-in:      we have a user
 * - signed-out:     no session; send to /login
 * - not-configured: Supabase keys aren't set yet (app shows a "setup not finished" banner)
 */
export type AuthStatus = "loading" | "signed-in" | "signed-out" | "not-configured";

interface AuthState {
  status: AuthStatus;
  user: User | null;
}

interface AuthValue extends AuthState {
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => ({
    status: isSupabaseConfigured ? "loading" : "not-configured",
    user: null,
  }));

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const user = data.session?.user ?? null;
      setState({ status: user ? "signed-in" : "signed-out", user });
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user ?? null;
      setState({ status: user ? "signed-in" : "signed-out", user });
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      ...state,
      signOut: async () => {
        await getSupabase()?.auth.signOut();
      },
    }),
    [state],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthValue {
  const value = use(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
