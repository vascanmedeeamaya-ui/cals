"use client";

import { ChevronRight, CircleCheck, Dumbbell, Play } from "lucide-react";
import { useState } from "react";
import { EnsoRing } from "@/components/ui/EnsoRing";
import { Jp } from "@/components/ui/Jp";
import { useSetHistory, useWorkouts } from "@/lib/data/gym-hooks";
import { formatDuration } from "@/lib/gym";
import { WorkoutDetailSheet } from "./Details";
import { useGym } from "./GymProvider";

/** Today's training: what I did, the workout in progress, or a quick Start / Check in. */
export function GymCard({ date, today }: { date: string; today: string }) {
  const gym = useGym();
  const workouts = useWorkouts();
  const history = useSetHistory();
  const [detail, setDetail] = useState<string | null>(null);
  const onDay = (workouts.data ?? []).filter((w) => w.workout_date === date);
  const done = onDay.length > 0;
  const first = onDay[0];
  const sets = first ? (history.data ?? []).filter((h) => h.workout_id === first.id).length : 0;
  const running = gym.draft && gym.draft.mode === "new" && date === today;

  let text: string;
  if (running) text = gym.draft!.name || "Workout in progress";
  else if (first?.kind === "checkin") text = "Trained ✓";
  else if (first) text = `${first.name || "Workout"}${first.ended_at ? ` · ${formatDuration((Date.parse(first.ended_at) - Date.parse(first.started_at)) / 1000)}` : ""}`;
  else text = date > today ? "—" : "No workout";

  return (
    <div className="flex items-center gap-3 rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline" data-testid="gym-card">
      <EnsoRing progress={done ? 1 : running ? 0.5 : 0} size={48} width={7} seed={9} color="var(--color-gym)" trackOpacity={0.3} label={done ? "Trained" : "No workout yet"}>
        <Dumbbell size={17} strokeWidth={1.8} className="text-gym" aria-hidden />
      </EnsoRing>
      <button type="button" disabled={!first} onClick={() => first && setDetail(first.id)} className="min-w-0 flex-1 text-left">
        <span className="block text-[13px] font-semibold text-label-2">
          Gym <Jp>稽古</Jp>
        </span>
        <span className="block truncate text-[16px] font-semibold" data-testid="gym-card-text">
          {text}
        </span>
        {first && first.kind === "full" && sets > 0 && (
          <span className="block text-[12px] text-label-3">
            {sets} sets{onDay.length > 1 ? ` · +${onDay.length - 1} more` : ""}
          </span>
        )}
      </button>
      {running ? (
        <button type="button" onClick={gym.openWorkout} className="flex h-10 items-center gap-1.5 rounded-full bg-gym px-3.5 text-[14px] font-semibold text-on-accent">
          <Play size={15} aria-hidden /> Resume
        </button>
      ) : done ? (
        <ChevronRight size={18} className="text-label-3" aria-hidden />
      ) : date <= today ? (
        <div className="flex gap-1.5">
          <button type="button" onClick={() => void gym.checkIn(date)} aria-label="Quick check-in: trained, no details" className="grid size-10 place-items-center rounded-full bg-surface-2 text-steps active:bg-surface-3" data-testid="gym-card-check-in">
            <CircleCheck size={19} aria-hidden />
          </button>
          {date === today && (
            <button type="button" onClick={gym.openStart} className="flex h-10 items-center gap-1.5 rounded-full bg-gym px-3.5 text-[14px] font-semibold text-on-accent" data-testid="gym-card-start">
              <Play size={15} aria-hidden /> Start
            </button>
          )}
        </div>
      ) : null}
      <WorkoutDetailSheet workoutId={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
