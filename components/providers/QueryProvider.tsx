"use client";

import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { del, get, set } from "idb-keyval";
import { MotionConfig } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { APP_VERSION } from "@/lib/config";

const WEEK = 7 * 24 * 60 * 60 * 1000;

/** What's kept on the phone between visits, so the app opens with my data even offline. */
const KEEP = new Set(["log", "meal_slots", "foods", "saved_meals", "profile", "goals", "weigh_ins", "steps", "day_status", "totals", "workouts", "exercises", "routines", "set_history", "tdee_estimates"]);

/**
 * Caches database reads so screens open instantly and refresh quietly in the background.
 * The cache is also saved on the phone (IndexedDB), so today's log, recent foods and
 * favorites load with no signal. It's wiped when I sign out.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, refetchOnWindowFocus: true, retry: 1, gcTime: WEEK },
          mutations: { retry: 1 },
        },
      }),
  );
  const [persister] = useState(() =>
    createAsyncStoragePersister({
      key: "karori.cache",
      storage: typeof window === "undefined" ? undefined : { getItem: (k) => get(k), setItem: (k, v) => set(k, v), removeItem: (k) => del(k) },
      throttleTime: 1500,
    }),
  );

  // Signing out wipes the saved data from this phone.
  const { status } = useAuth();
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (status === "signed-in") wasSignedIn.current = true;
    if (status === "signed-out" && wasSignedIn.current) {
      wasSignedIn.current = false;
      client.clear();
      void persister.removeClient();
    }
  }, [status, client, persister]);

  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister,
        maxAge: WEEK,
        buster: APP_VERSION,
        dehydrateOptions: {
          shouldDehydrateQuery: (q) => q.state.status === "success" && KEEP.has(String(q.queryKey[0])) && !(q.queryKey[0] === "foods" && q.queryKey[1] === "search"),
        },
      }}
    >
      {/* Animations follow the iPhone's Reduce Motion setting. */}
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </PersistQueryClientProvider>
  );
}
