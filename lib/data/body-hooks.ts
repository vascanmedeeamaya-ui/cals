"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/AuthProvider";
import { getSupabase } from "@/lib/supabase/client";
import * as api from "./body";
import { goalKeys } from "./goal-hooks";

export const bodyKeys = {
  weighIns: ["weigh_ins", "all"] as const,
  steps: ["steps", "all"] as const,
  tokens: ["api_tokens"] as const,
};

function sb() {
  const client = getSupabase();
  if (!client) throw new Error("The app isn't connected to its database yet.");
  return client;
}

function useReady() {
  return useAuth().status === "signed-in";
}

export function useWeighIns() {
  return useQuery({ queryKey: bodyKeys.weighIns, queryFn: () => api.fetchWeighIns(sb()), enabled: useReady() });
}

export function useSteps() {
  // Steps can arrive from the Shortcut at any time, so look again when the app comes back.
  return useQuery({ queryKey: bodyKeys.steps, queryFn: () => api.fetchSteps(sb()), enabled: useReady(), refetchOnWindowFocus: true, staleTime: 60_000, retry: 1 });
}

export function useTokens(enabled = true) {
  return useQuery({ queryKey: bodyKeys.tokens, queryFn: () => api.fetchTokens(sb()), enabled: useReady() && enabled });
}

export function useBodyActions() {
  const qc = useQueryClient();
  const weightChanged = () => void qc.invalidateQueries({ queryKey: ["weigh_ins"] });
  const stepsChanged = () => void qc.invalidateQueries({ queryKey: bodyKeys.steps });

  /** Shows a change right away; the server's answer replaces it a moment later. */
  const optimistic = <T,>(key: readonly unknown[], update: (rows: T[]) => T[]) => {
    const before = qc.getQueryData<T[]>(key);
    if (before) qc.setQueryData<T[]>(key, update(before));
    return () => qc.setQueryData(key, before);
  };

  const saveWeight = useMutation({
    mutationFn: ({ date, kg }: { date: string; kg: number }) => api.saveWeighIn(sb(), date, kg),
    onMutate: ({ date, kg }) =>
      optimistic<api.WeighInRow>(bodyKeys.weighIns, (rows) =>
        [...rows.filter((r) => r.measured_on !== date), { measured_on: date, weight_kg: kg, source: "manual" as const }].sort((a, b) => (a.measured_on < b.measured_on ? -1 : 1)),
      ),
    onError: (_e, _v, undo) => undo?.(),
    onSettled: weightChanged,
  });
  const removeWeight = useMutation({
    mutationFn: (date: string) => api.deleteWeighIn(sb(), date),
    onMutate: (date) => optimistic<api.WeighInRow>(bodyKeys.weighIns, (rows) => rows.filter((r) => r.measured_on !== date)),
    onError: (_e, _v, undo) => undo?.(),
    onSettled: weightChanged,
  });
  const saveSteps = useMutation({
    mutationFn: ({ date, steps }: { date: string; steps: number }) => api.saveSteps(sb(), date, steps),
    onMutate: ({ date, steps }) =>
      optimistic<api.StepsRow>(bodyKeys.steps, (rows) =>
        [...rows.filter((r) => r.day !== date), { day: date, steps, source: "manual" as const, updated_at: new Date().toISOString() }].sort((a, b) => (a.day < b.day ? -1 : 1)),
      ),
    onError: (_e, _v, undo) => undo?.(),
    onSettled: stepsChanged,
  });
  const removeSteps = useMutation({
    mutationFn: (date: string) => api.deleteSteps(sb(), date),
    onMutate: (date) => optimistic<api.StepsRow>(bodyKeys.steps, (rows) => rows.filter((r) => r.day !== date)),
    onError: (_e, _v, undo) => undo?.(),
    onSettled: stepsChanged,
  });
  const stepGoal = useMutation({ mutationFn: (goal: number) => api.saveStepGoal(sb(), goal), onSettled: () => void qc.invalidateQueries({ queryKey: goalKeys.profile }) });
  const createToken = useMutation({ mutationFn: (label: string) => api.createToken(sb(), label), onSettled: () => void qc.invalidateQueries({ queryKey: bodyKeys.tokens }) });
  const revokeToken = useMutation({ mutationFn: (id: string) => api.revokeToken(sb(), id), onSettled: () => void qc.invalidateQueries({ queryKey: bodyKeys.tokens }) });

  return {
    saveWeight: saveWeight.mutateAsync,
    removeWeight: removeWeight.mutateAsync,
    saveSteps: saveSteps.mutateAsync,
    removeSteps: removeSteps.mutateAsync,
    saveStepGoal: stepGoal.mutateAsync,
    createToken: createToken.mutateAsync,
    revokeToken: revokeToken.mutateAsync,
  };
}
