"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/AuthProvider";
import type { LogEntry } from "@/lib/food/entries";
import type { FoodData, FoodHit } from "@/lib/food/types";
import { getSupabase } from "@/lib/supabase/client";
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

export function useDayEntries(date: string | null) {
  return useQuery({ queryKey: keys.day(date ?? ""), queryFn: () => api.fetchDayEntries(sb(), date!), enabled: useReady() && !!date });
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

/** Everything that changes my log, with instant (optimistic) updates on screen. */
export function useLogActions() {
  const qc = useQueryClient();

  const refreshFoods = () => {
    void qc.invalidateQueries({ queryKey: ["foods"] });
    // Daily totals feed the weekly score.
    void qc.invalidateQueries({ queryKey: ["totals"] });
  };

  const add = useMutation({
    mutationFn: (entries: LogEntry[]) => api.insertEntries(sb(), entries),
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
    onSettled: (_d, _e, entries) => {
      for (const d of new Set(entries.map((e) => e.log_date))) void qc.invalidateQueries({ queryKey: keys.day(d) });
      refreshFoods();
    },
  });

  const remove = useMutation({
    mutationFn: (entries: LogEntry[]) => api.deleteEntries(sb(), entries.map((e) => e.id)),
    onMutate: (entries) => {
      for (const d of new Set(entries.map((e) => e.log_date))) {
        qc.setQueryData<LogEntry[]>(keys.day(d), (old = []) => old.filter((o) => !entries.some((e) => e.id === o.id)));
      }
    },
    onSettled: (_d, _e, entries) => {
      for (const d of new Set(entries.map((e) => e.log_date))) void qc.invalidateQueries({ queryKey: keys.day(d) });
      void qc.invalidateQueries({ queryKey: ["totals"] });
    },
  });

  const update = useMutation({
    mutationFn: (entry: LogEntry) => api.updateEntry(sb(), entry),
    onMutate: (entry) => {
      qc.setQueryData<LogEntry[]>(keys.day(entry.log_date), (old = []) => old.map((o) => (o.id === entry.id ? entry : o)));
    },
    onSettled: (_d, _e, entry) => {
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
    fetchFood: (id: string) => api.fetchFood(sb(), id),
  };
}
