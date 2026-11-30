"use client";

import { Footprints, Scale } from "lucide-react";
import { EnsoRing } from "@/components/ui/EnsoRing";
import { Jp } from "@/components/ui/Jp";
import { useSteps, useWeighIns } from "@/lib/data/body-hooks";
import { useProfile } from "@/lib/data/goal-hooks";
import { trendOn, weightTrend } from "@/lib/body";
import { useBody } from "./BodyProvider";

const tile = "flex min-w-0 items-center gap-3 rounded-[var(--radius-card)] bg-surface p-4 text-left ring-1 ring-hairline active:bg-surface-2";

/** Today's steps (a ring toward the goal) and weight; tap either to log or edit. */
export function BodyTiles({ date, today }: { date: string; today: string }) {
  const { openSteps, openWeight } = useBody();
  const steps = useSteps();
  const weighIns = useWeighIns();
  const profile = useProfile();
  const goal = profile.data?.step_goal ?? 10000;
  const daySteps = steps.data?.find((r) => r.day === date) ?? null;
  const rows = weighIns.data ?? [];
  const weighIn = rows.find((r) => r.measured_on === date) ?? null;
  const trend = trendOn(weightTrend(rows.map((r) => ({ date: r.measured_on, kg: r.weight_kg }))), date);
  const future = date > today;

  return (
    <div className="grid grid-cols-2 gap-3">
      <button type="button" disabled={future} onClick={() => openSteps(date)} className={tile} data-testid="steps-tile">
        <EnsoRing
          progress={daySteps ? daySteps.steps / goal : 0}
          size={48}
          width={7}
          seed={5}
          color="var(--color-steps)"
          trackOpacity={0.3}
          label={daySteps ? `Steps: ${daySteps.steps.toLocaleString("en")} of ${goal.toLocaleString("en")}` : "Steps: none yet"}
        >
          <Footprints size={17} strokeWidth={1.8} className="text-steps" aria-hidden />
        </EnsoRing>
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-label-2">
            Steps <Jp>歩数</Jp>
          </span>
          <span className="block text-[17px] font-semibold" data-testid="day-steps">
            {daySteps ? daySteps.steps.toLocaleString("en") : "—"}
          </span>
          <span className="block truncate text-[12px] text-label-3">{daySteps ? `of ${goal.toLocaleString("en")}` : future ? " " : "Tap to add"}</span>
        </span>
      </button>

      <button type="button" disabled={future} onClick={() => openWeight(date)} className={tile} data-testid="weight-tile">
        <EnsoRing progress={weighIn ? 1 : 0} size={48} width={7} seed={9} color="var(--color-label)" trackOpacity={0.22} label={weighIn ? `Weighed in: ${weighIn.weight_kg} kg` : "Not weighed in"}>
          <Scale size={17} strokeWidth={1.8} className="text-label-2" aria-hidden />
        </EnsoRing>
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-label-2">
            Weight <Jp>体重</Jp>
          </span>
          <span className="block text-[17px] font-semibold" data-testid="day-weight">
            {weighIn ? `${weighIn.weight_kg} kg` : "—"}
          </span>
          <span className="block truncate text-[12px] text-label-3">{trend != null ? `trend ${trend.toFixed(1)}` : future ? " " : "Tap to weigh in"}</span>
        </span>
      </button>
    </div>
  );
}
