"use client";

import { Dumbbell } from "lucide-react";
import { BarChart } from "@/components/charts/BarChart";
import { useGym } from "@/components/gym/GymProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { PrimaryButton } from "@/components/ui/Form";
import { dayCount, rangeStart, type Range } from "@/lib/body";
import type { BarDatum, Bucket } from "@/lib/chart";
import { useSetHistory, useWorkouts } from "@/lib/data/gym-hooks";
import { addDays } from "@/lib/dates";
import { volume } from "@/lib/gym";
import { weekStartOf } from "@/lib/score";
import { Stat } from "./Stat";

/** Progress → Gym: sessions per week (or month), and how much I lifted. */
export function GymSection({ range, today }: { range: Range; today: string }) {
  const workouts = useWorkouts();
  const history = useSetHistory();
  const gym = useGym();

  if (workouts.isLoading) return <div className="h-72 animate-pulse rounded-[var(--radius-card)] bg-surface" />;
  const all = workouts.data ?? [];
  if (all.length === 0) {
    return (
      <EmptyState icon={Dumbbell} color="var(--color-gym)" title="Training" jp="稽古" footer={<PrimaryButton onClick={gym.openStart}>Start a workout</PrimaryButton>}>
        Your sessions per week show up here, with how much you lifted.
      </EmptyState>
    );
  }

  const earliest = all.reduce((m, w) => (w.workout_date < m ? w.workout_date : m), today);
  const from = rangeStart(range, today, earliest);
  const inRange = all.filter((w) => w.workout_date >= from && w.workout_date <= today);
  const n = dayCount(from, today);
  const bucket: Bucket = n > 190 ? "month" : "week";

  // One bar per week (or month) in the range, counting sessions.
  const bars: BarDatum[] = [];
  for (let start = bucket === "week" ? weekStartOf(from) : `${from.slice(0, 7)}-01`; start <= today; ) {
    const end = bucket === "week" ? addDays(start, 6) : (() => {
      const [y, m] = start.split("-").map(Number);
      return addDays(`${m === 12 ? y + 1 : y}-${String((m % 12) + 1).padStart(2, "0")}-01`, -1);
    })();
    const count = inRange.filter((w) => w.workout_date >= start && w.workout_date <= end).length;
    bars.push({ key: bucket === "week" ? start : start.slice(0, 7), from: start, to: end, value: count || null, target: null, days: count, partial: end >= today });
    start = addDays(end, 1);
  }
  const weeks = Math.max(1, n / 7);
  const ids = new Set(inRange.map((w) => w.id));
  const lifted = volume((history.data ?? []).filter((h) => ids.has(h.workout_id)).map((h) => ({ weight: h.weight_kg, reps: h.reps })));

  return (
    <div className="space-y-3" data-testid="gym-section">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Sessions" value={String(inRange.length)} testId="gym-sessions" />
        <Stat label="Per week" value={(inRange.length / weeks).toFixed(1)} testId="gym-per-week" />
        <Stat label="Lifted" value={lifted >= 10000 ? `${(lifted / 1000).toFixed(1)} t` : `${Math.round(lifted).toLocaleString("en")} kg`} sub="weight × reps" />
      </div>
      <section aria-label="Sessions chart" className="rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline">
        <BarChart
          bars={bars}
          bucket={bucket}
          dayCount={n}
          color="var(--color-gym)"
          targetName="Goal"
          unit="sessions"
          aggregate="sum"
          formatValue={(v) => `${v} ${v === 1 ? "session" : "sessions"}`}
          title={`Gym sessions per ${bucket}`}
          testId="gym-chart"
          summary={
            <p className="text-[13px] text-label-2">
              Sessions per {bucket} (check-ins count too)
              <span className="block text-label-3">Tap a bar to read it.</span>
            </p>
          }
        />
      </section>
    </div>
  );
}
