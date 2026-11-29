"use client";

import { ChartLine, Dumbbell, Footprints, Scale, Trophy, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { cn } from "@/lib/cn";

const SEGMENTS: Array<{ id: string; label: string; icon: LucideIcon; color: string; title: string; jp: string; body: string }> = [
  { id: "weight", label: "Weight", icon: Scale, color: "var(--color-steps)", title: "Your weight trend", jp: "体重", body: "Weigh in any day and see a smoothed trend line. Arrives in stage 3." },
  { id: "nutrition", label: "Nutrition", icon: ChartLine, color: "var(--color-kcal)", title: "Calories & macros", jp: "栄養", body: "Daily intake against your targets. Arrives once you're logging food (stages 1–3)." },
  { id: "steps", label: "Steps", icon: Footprints, color: "var(--color-steps)", title: "Daily steps", jp: "歩数", body: "Sent automatically from Apple Health every night. Arrives in stage 3." },
  { id: "gym", label: "Gym", icon: Dumbbell, color: "var(--color-gym)", title: "Training", jp: "稽古", body: "Sessions per week, volume and PRs. Arrives in stage 4." },
  { id: "scores", label: "Scores", icon: Trophy, color: "var(--color-carbs)", title: "Weekly scores", jp: "週の成績", body: "Every Monday–Sunday week scored out of 100. Arrives in stage 2." },
];

export function ProgressView() {
  const [active, setActive] = useState(SEGMENTS[0].id);
  const segment = SEGMENTS.find((s) => s.id === active) ?? SEGMENTS[0];

  return (
    <>
      <PageHeader title="Progress" kanji="記録" />
      <div role="tablist" aria-label="Progress sections" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-surface p-1 [scrollbar-width:none]">
        {SEGMENTS.map((s) => (
          <button
            key={s.id}
            role="tab"
            type="button"
            aria-selected={s.id === active}
            onClick={() => setActive(s.id)}
            className={cn(
              "h-8 flex-1 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold transition-colors",
              s.id === active ? "bg-surface-3 text-label" : "text-label-2",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        <EmptyState icon={segment.icon} color={segment.color} title={segment.title} jp={segment.jp}>
          {segment.body}
        </EmptyState>
      </div>
    </>
  );
}
