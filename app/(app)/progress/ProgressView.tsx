"use client";

import { Dumbbell } from "lucide-react";
import { useState } from "react";
import { useLog } from "@/components/food/LogProvider";
import { NutritionSection } from "@/components/progress/NutritionSection";
import { RangePicker } from "@/components/progress/RangePicker";
import { StepsSection } from "@/components/progress/StepsSection";
import { WeightSection } from "@/components/progress/WeightSection";
import { ScoreHistory } from "@/components/score/ScoreHistory";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { type Range } from "@/lib/body";
import { cn } from "@/lib/cn";
import { useScoreData } from "@/lib/data/goal-hooks";

const SEGMENTS = [
  { id: "weight", label: "Weight" },
  { id: "nutrition", label: "Nutrition" },
  { id: "steps", label: "Steps" },
  { id: "gym", label: "Gym" },
  { id: "scores", label: "Scores" },
] as const;
type Segment = (typeof SEGMENTS)[number]["id"];

/** Sections that use the time range (it's shared, so switching keeps the same period). */
const RANGED: Segment[] = ["weight", "nutrition", "steps"];

export function ProgressView() {
  const [active, setActive] = useState<Segment>("weight");
  const [range, setRange] = useState<Range>("1M");
  const { today } = useLog();
  const scoreData = useScoreData(today);

  return (
    <>
      <PageHeader title="Progress" kanji="記録" />
      <div role="tablist" aria-label="Progress sections" className="mb-3 flex gap-1 overflow-x-auto rounded-xl bg-surface p-1 [scrollbar-width:none]">
        {SEGMENTS.map((s) => (
          <button
            key={s.id}
            role="tab"
            type="button"
            aria-selected={s.id === active}
            onClick={() => setActive(s.id)}
            className={cn("h-8 flex-1 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold transition-colors", s.id === active ? "bg-surface-3 text-label" : "text-label-2")}
          >
            {s.label}
          </button>
        ))}
      </div>
      {RANGED.includes(active) && <RangePicker value={range} onChange={setRange} />}
      <div role="tabpanel">
        {!today ? (
          <div className="h-72 animate-pulse rounded-[var(--radius-card)] bg-surface" />
        ) : active === "weight" ? (
          <WeightSection range={range} today={today} />
        ) : active === "nutrition" ? (
          <NutritionSection range={range} today={today} />
        ) : active === "steps" ? (
          <StepsSection range={range} today={today} />
        ) : active === "gym" ? (
          <EmptyState icon={Dumbbell} color="var(--color-gym)" title="Training" jp="稽古">
            Sessions per week, volume and PRs. Arrives in stage 4.
          </EmptyState>
        ) : (
          <ScoreHistory data={scoreData} />
        )}
      </div>
    </>
  );
}
