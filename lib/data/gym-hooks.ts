"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/AuthProvider";
import type { SaveRows } from "@/lib/gym-draft";
import type { Equipment, ExerciseKind, MuscleGroup } from "@/lib/gym";
import { getSupabase } from "@/lib/supabase/client";
import { goalKeys } from "./goal-hooks";
import * as api from "./gym";

export const gymKeys = {
  exercises: ["exercises"] as const,
  routines: ["routines"] as const,
  workouts: ["workouts"] as const,
  history: ["set_history"] as const,
  workout: (id: string) => ["workouts", "detail", id] as const,
};

function sb() {
  const client = getSupabase();
  if (!client) throw new Error("The app isn't connected to its database yet.");
  return client;
}

function useReady() {
  return useAuth().status === "signed-in";
}

export function useExercises() {
  return useQuery({ queryKey: gymKeys.exercises, queryFn: () => api.fetchExercises(sb()), enabled: useReady(), staleTime: 30 * 60_000, retry: 1 });
}

export function useRoutines() {
  return useQuery({ queryKey: gymKeys.routines, queryFn: () => api.fetchRoutines(sb()), enabled: useReady(), staleTime: 5 * 60_000 });
}

export function useWorkouts() {
  return useQuery({ queryKey: gymKeys.workouts, queryFn: () => api.fetchWorkouts(sb()), enabled: useReady(), staleTime: 60_000 });
}

export function useSetHistory() {
  return useQuery({ queryKey: gymKeys.history, queryFn: () => api.fetchSetHistory(sb()), enabled: useReady(), staleTime: 60_000 });
}

export function useWorkoutRows(id: string | null) {
  return useQuery({ queryKey: gymKeys.workout(id ?? ""), queryFn: () => api.fetchWorkoutRows(sb(), id!), enabled: useReady() && !!id });
}

export function useGymActions() {
  const qc = useQueryClient();
  const workoutsChanged = () => {
    void qc.invalidateQueries({ queryKey: ["workouts"] });
    void qc.invalidateQueries({ queryKey: gymKeys.history });
  };
  const routinesChanged = () => void qc.invalidateQueries({ queryKey: gymKeys.routines });

  const saveWorkout = useMutation({ mutationFn: (rows: SaveRows) => api.saveWorkout(sb(), rows), onSuccess: workoutsChanged });
  const deleteWorkout = useMutation({ mutationFn: (id: string) => api.deleteWorkout(sb(), id), onSuccess: workoutsChanged });
  const checkIn = useMutation({ mutationFn: ({ date, id }: { date: string; id: string }) => api.checkIn(sb(), date, id), onSuccess: workoutsChanged });
  const saveRoutine = useMutation({
    mutationFn: (r: { routine: { id: string; name: string; notes: string | null }; items: Parameters<typeof api.saveRoutine>[2] }) => api.saveRoutine(sb(), r.routine, r.items),
    onSuccess: routinesChanged,
  });
  const deleteRoutine = useMutation({ mutationFn: (id: string) => api.deleteRoutine(sb(), id), onSuccess: routinesChanged });
  const createExercise = useMutation({
    mutationFn: (e: { name: string; muscle_group: MuscleGroup; equipment: Equipment; kind: ExerciseKind }) => api.createExercise(sb(), e),
    onSuccess: () => void qc.invalidateQueries({ queryKey: gymKeys.exercises }),
  });
  const deleteExercise = useMutation({
    mutationFn: (id: string) => api.deleteExercise(sb(), id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: gymKeys.exercises });
      routinesChanged();
    },
  });
  const restTimer = useMutation({ mutationFn: (s: number) => api.saveRestTimer(sb(), s), onSuccess: () => void qc.invalidateQueries({ queryKey: goalKeys.profile }) });

  return {
    saveWorkout: saveWorkout.mutateAsync,
    deleteWorkout: deleteWorkout.mutateAsync,
    checkIn: checkIn.mutateAsync,
    saveRoutine: saveRoutine.mutateAsync,
    deleteRoutine: deleteRoutine.mutateAsync,
    createExercise: createExercise.mutateAsync,
    deleteExercise: deleteExercise.mutateAsync,
    saveRestTimer: restTimer.mutateAsync,
  };
}
