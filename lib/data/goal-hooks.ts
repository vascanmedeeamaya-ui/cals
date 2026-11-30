"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/AuthProvider";
import { addDays } from "@/lib/dates";
import { scoreWeek, streaks, weekDates, weekStartOf, type DayStatus, type WeekScore } from "@/lib/score";
import { getSupabase } from "@/lib/supabase/client";
import * as api from "./goals";

export const goalKeys = {
  profile: ["profile"] as const,
  goals: ["goals"] as const,
  latestWeight: ["weigh_ins", "latest"] as const,
  totals: (from: string, to: string) => ["totals", from, to] as const,
  statuses: (from: string, to: string) => ["day_status", from, to] as const,
};

/** How many weeks of history the score screens look at. */
export const HISTORY_WEEKS = 12;

function sb() {
  const client = getSupabase();
  if (!client) throw new Error("The app isn't connected to its database yet.");
  return client;
}

function useReady() {
  return useAuth().status === "signed-in";
}

export function useProfile() {
  return useQuery({ queryKey: goalKeys.profile, queryFn: () => api.fetchProfile(sb()), enabled: useReady(), staleTime: 5 * 60_000, retry: 1 });
}

export function useGoals() {
  return useQuery({ queryKey: goalKeys.goals, queryFn: () => api.fetchGoals(sb()), enabled: useReady(), staleTime: 5 * 60_000 });
}

export function useLatestWeight() {
  return useQuery({ queryKey: goalKeys.latestWeight, queryFn: () => api.fetchLatestWeight(sb()), enabled: useReady() });
}

export function useDayStatuses(from: string | null, to: string | null) {
  return useQuery({
    queryKey: goalKeys.statuses(from ?? "", to ?? ""),
    queryFn: () => api.fetchDayStatuses(sb(), from!, to!),
    enabled: useReady() && !!from && !!to,
  });
}

/** What I ate per day (from the daily_totals view), for a range of days. */
export function useDailyTotals(from: string | null, to: string | null) {
  return useQuery({
    queryKey: goalKeys.totals(from ?? "", to ?? ""),
    queryFn: () => api.fetchDailyTotals(sb(), from!, to!),
    enabled: useReady() && !!from && !!to,
    placeholderData: (previous) => previous,
  });
}

export interface ScoreData {
  /** Weekly scores, oldest first; the last one is this week (so far). */
  weeks: WeekScore[];
  thisWeek: WeekScore | null;
  lastWeek: WeekScore | null;
  streaks: { logging: number; protein: number };
  isLoading: boolean;
  error: Error | null;
}

/** The last 12 weeks of scores (and streaks), computed from my log, day marks and goals. */
export function useScoreData(today: string | null): ScoreData {
  const ready = useReady();
  const thisWeekStart = today ? weekStartOf(today) : null;
  const from = thisWeekStart ? addDays(thisWeekStart, -7 * (HISTORY_WEEKS - 1)) : "";
  const to = thisWeekStart ? addDays(thisWeekStart, 6) : "";
  const totals = useQuery({ queryKey: goalKeys.totals(from, to), queryFn: () => api.fetchDailyTotals(sb(), from, to), enabled: ready && !!today });
  const statuses = useDayStatuses(today ? from : null, today ? to : null);
  const goals = useGoals();

  const empty: ScoreData = { weeks: [], thisWeek: null, lastWeek: null, streaks: { logging: 0, protein: 0 }, isLoading: totals.isLoading || statuses.isLoading || goals.isLoading, error: (totals.error || statuses.error || goals.error) as Error | null };
  if (!today || !thisWeekStart || !totals.data || !statuses.data || !goals.data) return empty;

  const starts = api.recentWeekStarts(thisWeekStart, HISTORY_WEEKS);
  const firstGoal = goals.data[0]?.effective_from ?? null;
  const allDays = api.buildDays(
    starts.flatMap((s) => weekDates(s)),
    totals.data,
    statuses.data,
    goals.data,
  );
  const weeks = starts
    // Only weeks that had a goal on (or after) some day of them.
    .filter((s) => firstGoal != null && addDays(s, 6) >= firstGoal)
    .map((s) => scoreWeek(allDays.filter((d) => d.date >= s && d.date <= addDays(s, 6)), today));
  return {
    weeks,
    thisWeek: weeks.find((w) => w.weekStart === thisWeekStart) ?? null,
    lastWeek: weeks.find((w) => w.weekStart === addDays(thisWeekStart, -7)) ?? null,
    streaks: streaks(allDays, today),
    isLoading: false,
    error: null,
  };
}

export function useGoalActions() {
  const qc = useQueryClient();
  const refreshAll = () => {
    for (const key of [goalKeys.profile, goalKeys.goals, ["weigh_ins"], ["totals"], ["day_status"]]) void qc.invalidateQueries({ queryKey: key });
  };

  const onboarding = useMutation({ mutationFn: (s: api.OnboardingSave) => api.saveOnboarding(sb(), s), onSuccess: refreshAll });
  const goal = useMutation({ mutationFn: (g: api.Goal) => api.saveGoal(sb(), g), onSuccess: refreshAll });
  const dayStatus = useMutation({
    mutationFn: ({ date, status }: { date: string; status: DayStatus | null }) => api.setDayStatus(sb(), date, status),
    onMutate: ({ date, status }) => {
      // Update every cached range that includes this day, right away.
      for (const [key, rows] of qc.getQueriesData<api.DayStatusRow[]>({ queryKey: ["day_status"] })) {
        const [, from, to] = key as [string, string, string];
        if (!rows || date < from || date > to) continue;
        const others = rows.filter((r) => r.log_date !== date);
        qc.setQueryData(key, status ? [...others, { log_date: date, status }] : others);
      }
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ["day_status"] }),
  });

  return { saveOnboarding: onboarding.mutateAsync, saveGoal: goal.mutateAsync, setDayStatus: dayStatus.mutateAsync };
}
