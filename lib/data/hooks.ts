"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import type { LogEntry } from "@/lib/food/entries";
import type { Food, FoodData, FoodHit } from "@/lib/food/types";
import { getSupabase } from "@/lib/supabase/client";
import { enqueue, isNetworkError, outboxFor, readOutbox, subscribeOutbox, withPending, type OutboxOp } from "@/lib/offline/outbox";
import * as api from "./foods";

export const keys = {
  meals: ["meal_slots"] as const,
  day: (date: string) => ["log", date] as const,
  recent: ["foods", "recent"] as const,
  favorites: ["foods", "favorites"] as const,
  myFoods: (q: string) => ["foods", "search", q] as const,
  savedMeals: ["saved_meals"] as const,
  off: (q: string) => ["off", q] as const,
  usda: (q: string) => ["usda", q] as const,
};

function sb() {
  const client = getSupabase();
  if (!client) throw new Error("The app isn't connected to its database yet.");
  return client;
}

/** True when I'm signed in (queries only run then). */
function useReady(): boolean {
  return useAuth().status === "signed-in";
}

export function useMealSlots() {
  return useQuery({ queryKey: keys.meals, queryFn: () => api.fetchMealSlots(sb()), enabled: useReady(), staleTime: Infinity });
}

const NO_OPS: OutboxOp[] = [];

export function useDayEntries(date: string | null) {
  const userId = useAuth().user?.id;
  const qc = useQueryClient();
  // My changes still waiting to sync (made without signal) are always shown on top of
  // what the server (or the saved copy) has, so nothing logged offline ever disappears.
  const all = useSyncExternalStore(subscribeOutbox, readOutbox, () => NO_OPS);
  const mine = useMemo(() => (userId ? all.filter((o) => o.userId === userId) : NO_OPS), [all, userId]);
  const select = useCallback((data: LogEntry[]) => withPending(data, mine, date ?? ""), [mine, date]);
  return useQuery({
    queryKey: keys.day(date ?? ""),
    queryFn: async () => {
      try {
        return await api.fetchDayEntries(sb(), date!);
      } catch (e) {
        // With no signal: keep what was last shown.
        if (!isNetworkError(e)) throw e;
        return qc.getQueryData<LogEntry[]>(keys.day(date!)) ?? [];
      }
    },
    select,
    // Runs even when the phone says it's offline (the fallback above handles it).
    networkMode: "always",
    enabled: useReady() && !!date,
  });
}

export function useRecentFoods() {
  return useQuery({ queryKey: keys.recent, queryFn: () => api.fetchRecentFoods(sb()), enabled: useReady() });
}

export function useFavoriteFoods() {
  return useQuery({ queryKey: keys.favorites, queryFn: () => api.fetchFavoriteFoods(sb()), enabled: useReady() });
}

export function useMyFoodSearch(q: string) {
  return useQuery({ queryKey: keys.myFoods(q), queryFn: () => api.searchMyFoods(sb(), q), enabled: useReady() && q.length >= 2 });
}

export function useSavedMeals() {
  return useQuery({ queryKey: keys.savedMeals, queryFn: () => api.fetchSavedMeals(sb()), enabled: useReady() });
}

/** Calls one of the app's /api/food routes. */
async function foodApi<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { signal, credentials: "same-origin" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Couldn't reach the food database.");
  return body as T;
}

export function useOffSearch(q: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.off(q),
    queryFn: ({ signal }) => foodApi<{ foods: FoodHit[] }>(`/api/food/off?q=${encodeURIComponent(q)}`, signal).then((b) => b.foods),
    enabled: useReady() && enabled && q.length >= 3,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}

export function useUsdaSearch(q: string) {
  return useQuery({
    queryKey: keys.usda(q),
    queryFn: ({ signal }) => foodApi<{ foods: FoodData[] }>(`/api/food/usda?q=${encodeURIComponent(q)}`, signal).then((b) => b.foods),
    enabled: useReady() && q.length >= 2,
    staleTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
}

export function lookupBarcode(code: string): Promise<FoodData | null> {
  return foodApi<{ food: FoodData | null }>(`/api/food/barcode/${encodeURIComponent(code)}`).then((b) => b.food);
}

/**
 * Runs a change to my log, or keeps it in the outbox (on the phone) when there's no
 * connection; it's sent later by the SyncProvider. Changes go in order: while anything
 * is waiting, new changes wait behind it.
 */
async function sendOrQueue(userId: string | undefined, kind: OutboxOp["kind"], entries: LogEntry[], send: () => Promise<void>): Promise<"sent" | "queued"> {
  // Waiting changes go first (order matters); and with no signal there's no point trying.
  if (userId && (outboxFor(userId).length > 0 || (typeof navigator !== "undefined" && navigator.onLine === false))) {
    enqueue({ kind, entries, userId });
    return "queued";
  }
  try {
    await send();
    return "sent";
  } catch (e) {
    if (userId && isNetworkError(e)) {
      enqueue({ kind, entries, userId });
      return "queued";
    }
    throw e;
  }
}

/** Everything that changes my log, with instant (optimistic) updates on screen. */
export function useLogActions() {
  const qc = useQueryClient();
  const userId = useAuth().user?.id;

  const refreshFoods = () => {
    void qc.invalidateQueries({ queryKey: ["foods"] });
    // Daily totals feed the weekly score.
    void qc.invalidateQueries({ queryKey: ["totals"] });
  };

  const add = useMutation({
    networkMode: "always", // runs offline too: the outbox takes over
    mutationFn: (entries: LogEntry[]) => sendOrQueue(userId, "add", entries, () => api.insertEntries(sb(), entries)),
    onMutate: async (entries) => {
      const dates = [...new Set(entries.map((e) => e.log_date))];
      await Promise.all(dates.map((d) => qc.cancelQueries({ queryKey: keys.day(d) })));
      for (const d of dates) {
        qc.setQueryData<LogEntry[]>(keys.day(d), (old = []) => [...old.filter((o) => !entries.some((e) => e.id === o.id)), ...entries.filter((e) => e.log_date === d)]);
      }
      return { dates };
    },
    onError: (_e, entries) => {
      for (const d of new Set(entries.map((e) => e.log_date))) {
        qc.setQueryData<LogEntry[]>(keys.day(d), (old = []) => old.filter((o) => !entries.some((e) => e.id === o.id)));
      }
    },
    onSettled: (result, _e, entries) => {
      if (result === "queued") return; // shown already; refreshed after it syncs
      for (const d of new Set(entries.map((e) => e.log_date))) void qc.invalidateQueries({ queryKey: keys.day(d) });
      refreshFoods();
    },
  });

  const remove = useMutation({
    networkMode: "always",
    mutationFn: (entries: LogEntry[]) => sendOrQueue(userId, "remove", entries, () => api.deleteEntries(sb(), entries.map((e) => e.id))),
    onMutate: (entries) => {
      for (const d of new Set(entries.map((e) => e.log_date))) {
        qc.setQueryData<LogEntry[]>(keys.day(d), (old = []) => old.filter((o) => !entries.some((e) => e.id === o.id)));
      }
    },
    onSettled: (result, _e, entries) => {
      if (result === "queued") return;
      for (const d of new Set(entries.map((e) => e.log_date))) void qc.invalidateQueries({ queryKey: keys.day(d) });
      void qc.invalidateQueries({ queryKey: ["totals"] });
    },
  });

  const update = useMutation({
    networkMode: "always",
    mutationFn: (entry: LogEntry) => sendOrQueue(userId, "update", [entry], () => api.updateEntry(sb(), entry)),
    onMutate: (entry) => {
      qc.setQueryData<LogEntry[]>(keys.day(entry.log_date), (old = []) => old.map((o) => (o.id === entry.id ? entry : o)));
    },
    onSettled: (result, _e, entry) => {
      if (result === "queued") return;
      void qc.invalidateQueries({ queryKey: keys.day(entry.log_date) });
      refreshFoods();
    },
  });

  const favorite = useMutation({
    mutationFn: ({ foodId, value }: { foodId: string; value: boolean }) => api.setFavorite(sb(), foodId, value),
    onSettled: refreshFoods,
  });

  const saveMeal = useMutation({
    mutationFn: ({ name, entries }: { name: string; entries: LogEntry[] }) => api.createSavedMeal(sb(), crypto.randomUUID(), name, entries),
    onSettled: () => void qc.invalidateQueries({ queryKey: keys.savedMeals }),
  });

  const deleteSavedMeal = useMutation({
    mutationFn: (id: string) => api.deleteSavedMeal(sb(), id),
    onSettled: () => void qc.invalidateQueries({ queryKey: keys.savedMeals }),
  });

  return {
    add: add.mutateAsync,
    remove: remove.mutateAsync,
    update: update.mutateAsync,
    setFavorite: favorite.mutateAsync,
    saveMeal: saveMeal.mutateAsync,
    deleteSavedMeal: deleteSavedMeal.mutateAsync,
    /** Saves a food in my database (or finds my copy) so it can be logged and starred. */
    ensureFood: async (food: FoodData, copiedFromId: string | null = null) => {
      const saved = await api.ensureFood(sb(), food, copiedFromId);
      refreshFoods();
      return saved;
    },
    findFoodByBarcode: (codes: string[]) => api.findFoodByBarcode(sb(), codes),
    /** With no signal: a food of mine with this barcode that the phone already has (recents, favorites…). */
    cachedFoodByBarcode: (codes: string[]): Food | null => {
      for (const [, data] of qc.getQueriesData<Food[]>({ queryKey: ["foods"] })) {
        const hit = Array.isArray(data) ? data.find((f) => f.barcode && codes.includes(f.barcode)) : undefined;
        if (hit) return hit;
      }
      return null;
    },
    fetchFood: (id: string) => api.fetchFood(sb(), id),
  };
}
