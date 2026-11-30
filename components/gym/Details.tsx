"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { LineChart } from "@/components/charts/LineChart";
import { Jp } from "@/components/ui/Jp";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { useExercises, useGymActions, useSetHistory, useWorkoutRows } from "@/lib/data/gym-hooks";
import { fromIsoDate } from "@/lib/dates";
import { bests, describeSet, EQUIPMENT, formatClock, formatDuration, fromHistory, kg, MUSCLES, sessionPoints, volume } from "@/lib/gym";
import { useGym } from "./GymProvider";

const longDate = (iso: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(fromIsoDate(iso));

/** A saved workout: what I did, with Edit and Delete. */
export function WorkoutDetailSheet({ workoutId, onClose }: { workoutId: string | null; onClose: () => void }) {
  const rows = useWorkoutRows(workoutId);
  const exercises = useExercises();
  const { deleteWorkout } = useGymActions();
  const { editWorkout } = useGym();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const byId = new Map((exercises.data ?? []).map((e) => [e.id, e]));
  const w = rows.data?.workout;
  const checkin = w?.kind === "checkin";
  const sets = rows.data?.sets ?? [];

  const remove = async () => {
    if (!workoutId) return;
    try {
      await deleteWorkout(workoutId);
      toast(checkin ? "Check-in removed" : "Workout deleted");
      onClose();
    } catch {
      toast("Couldn't delete. Check your connection.", { tone: "error" });
    }
  };

  return (
    <Sheet open={!!workoutId} onClose={onClose} title={w ? (checkin ? "Gym ✓ check-in" : w.name || "Workout") : "Workout"} jp="記録" testId="workout-detail">
      {!w ? (
        <div className="h-40 animate-pulse rounded-2xl bg-surface-2" />
      ) : (
        <div className="space-y-4">
          <p className="text-[15px] text-label-2">
            {longDate(w.workout_date)}
            {!checkin && w.ended_at && ` · ${formatDuration((Date.parse(w.ended_at) - Date.parse(w.started_at)) / 1000)}`}
            {!checkin && ` · ${sets.length} sets · ${Math.round(volume(sets.map((s) => ({ weight: s.weight_kg, reps: s.reps })))).toLocaleString("en")} kg`}
          </p>
          {w.notes && <p className="rounded-2xl bg-surface-2 px-4 py-3 text-[15px]">{w.notes}</p>}
          {rows.data!.exercises.map((e) => {
            const ex = byId.get(e.exercise_id);
            const exSets = sets.filter((s) => s.workout_exercise_id === e.id);
            return (
              <section key={e.id} className="rounded-2xl bg-surface-2 p-4" data-testid="detail-exercise">
                <h3 className="text-[16px] font-semibold">
                  {ex?.name ?? "Exercise"} {ex && <Jp className="ml-1">{MUSCLES[ex.muscle_group].jp}</Jp>}
                </h3>
                {e.notes && <p className="text-[13px] text-label-2">{e.notes}</p>}
                <ol className="mt-2 space-y-1 text-[15px]">
                  {exSets.map((s, i) => (
                    <li key={s.id} className="tabular flex gap-3">
                      <span className="w-5 text-label-3">{i + 1}</span>
                      <span>{describeSet({ weight: s.weight_kg, reps: s.reps, durationS: s.duration_s, distanceM: s.distance_m }, ex?.kind ?? "weight_reps")}</span>
                      {s.rpe != null && <span className="text-label-3">RPE {s.rpe}</span>}
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
          {checkin && <p className="text-[15px] text-label-2">Trained, details not logged. It counts toward your gym sessions.</p>}
          <div className="flex gap-2">
            {!checkin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  void editWorkout(w.id);
                }}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-surface-2 text-[16px] font-semibold text-brand active:bg-surface-3"
                data-testid="edit-workout"
              >
                <Pencil size={17} aria-hidden /> Edit
              </button>
            )}
            <button type="button" onClick={() => (confirm ? void remove() : setConfirm(true))} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-surface-2 text-[16px] font-semibold text-danger active:bg-surface-3" data-testid="delete-workout">
              <Trash2 size={17} aria-hidden /> {confirm ? "Tap again" : "Delete"}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/** One exercise: its bests, a chart over time, and recent sessions. */
export function ExerciseDetailSheet({ exerciseId, onClose }: { exerciseId: string | null; onClose: () => void }) {
  const exercises = useExercises();
  const history = useSetHistory();
  const { deleteExercise } = useGymActions();
  const toast = useToast();
  const ex = (exercises.data ?? []).find((e) => e.id === exerciseId) ?? null;
  const mine = (history.data ?? []).filter((h) => h.exercise_id === exerciseId);
  const b = bests(mine.map(fromHistory));
  const points = exerciseId ? sessionPoints(history.data ?? [], exerciseId) : [];
  const timed = ex?.kind === "timed";
  const weighted = !timed && points.some((p) => p.e1rm != null);

  const chartPoints = timed
    ? Object.values(
        mine.reduce<Record<string, { date: string; value: number }>>((acc, h) => {
          const cur = acc[h.workout_id];
          if (h.duration_s && (!cur || h.duration_s / 60 > cur.value)) acc[h.workout_id] = { date: h.workout_date, value: h.duration_s / 60 };
          return acc;
        }, {}),
      ).sort((a, c) => (a.date < c.date ? -1 : 1))
    : weighted
      ? points.filter((p) => p.e1rm != null).map((p) => ({ date: p.date, value: p.e1rm!, detail: p.topWeight != null ? `top set ${Number(p.topWeight)} × ${p.topReps}` : undefined }))
      : points.map((p) => ({ date: p.date, value: Math.max(...mine.filter((h) => h.workout_id === p.workoutId).map((h) => h.reps ?? 0)) }));

  const recent = [...points].reverse().slice(0, 8);
  const topWeights = [...b.repsAtWeight.entries()].sort((a, c) => c[0] - a[0]).slice(0, 5);

  const remove = async () => {
    if (!ex) return;
    try {
      await deleteExercise(ex.id);
      toast(`${ex.name} deleted`);
      onClose();
    } catch (e) {
      toast((e as { code?: string }).code === "23503" ? "It's in past workouts, so it stays (your history needs it)." : "Couldn't delete. Check your connection.", { tone: "error" });
    }
  };

  return (
    <Sheet open={!!exerciseId} onClose={onClose} title={ex?.name ?? "Exercise"} jp={ex ? MUSCLES[ex.muscle_group].jp : undefined} testId="exercise-detail">
      {ex && (
        <div className="space-y-4">
          <p className="text-[14px] text-label-2">
            {MUSCLES[ex.muscle_group].label} · {EQUIPMENT[ex.equipment]}
            {ex.user_id && " · my exercise"}
          </p>
          {mine.length === 0 ? (
            <p className="rounded-2xl bg-surface-2 px-4 py-6 text-center text-[15px] text-label-2">No sets logged yet. Your bests and a chart appear after your first workout with it.</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 text-center">
                {timed ? (
                  <Best label="Longest" value={b.longestS != null ? formatClock(b.longestS) : "—"} />
                ) : (
                  <>
                    {weighted && <Best label="Best e1RM" value={b.bestE1rm != null ? kg(Math.round(b.bestE1rm * 10) / 10) : "—"} testId="best-e1rm" />}
                    {weighted && <Best label="Heaviest" value={b.heaviest != null ? kg(b.heaviest) : "—"} testId="best-weight" />}
                    <Best label="Most reps" value={b.mostReps != null ? String(b.mostReps) : "—"} />
                  </>
                )}
                <Best label="Sessions" value={String(points.length)} />
              </div>
              <section className="rounded-2xl bg-surface-2 p-4">
                <LineChart
                  points={chartPoints}
                  color="var(--color-gym)"
                  unit={timed ? "min" : weighted ? "kg" : "reps"}
                  title={timed ? "Longest time per session" : weighted ? "Estimated one-rep max per session" : "Most reps per session"}
                  testId="exercise-chart"
                  summary={
                    <p className="text-[13px] text-label-2">
                      {timed ? "Longest time each session (minutes)" : weighted ? "Estimated 1RM each session" : "Most reps each session"}
                      {weighted && <span className="block text-label-3">e1RM = weight × (1 + reps ÷ 30)</span>}
                    </p>
                  }
                />
              </section>
              {weighted && topWeights.length > 0 && (
                <section aria-label="Most reps at each weight">
                  <h3 className="mb-1.5 px-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-3">Most reps at each weight</h3>
                  <ul className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface-2">
                    {topWeights.map(([w, reps]) => (
                      <li key={w} className="tabular flex justify-between px-4 py-2.5 text-[15px]">
                        <span>{kg(w)}</span>
                        <span className="font-semibold">{reps} reps</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <section aria-label="Recent sessions">
                <h3 className="mb-1.5 px-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-3">Recent sessions</h3>
                <ul className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface-2">
                  {recent.map((p) => (
                    <li key={p.workoutId} className="px-4 py-2.5">
                      <span className="block text-[14px] text-label-2">{longDate(p.date)}</span>
                      <span className="tabular block text-[15px]">
                        {mine
                          .filter((h) => h.workout_id === p.workoutId)
                          .sort((a, c) => a.sort_order - c.sort_order)
                          .map((h) => describeSet(fromHistory(h), ex.kind))
                          .join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
          {ex.user_id && (
            <button type="button" onClick={() => void remove()} className="mx-auto flex h-11 items-center gap-1.5 text-[15px] text-danger">
              <Trash2 size={16} aria-hidden /> Delete this exercise
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}

function Best({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 px-2 py-3">
      <p className="text-[12px] text-label-2">{label}</p>
      <p className="mt-0.5 truncate text-[17px] font-semibold" data-testid={testId}>
        {value}
      </p>
    </div>
  );
}
