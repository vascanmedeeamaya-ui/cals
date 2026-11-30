"use client";

import { Flame, Trophy, Zap } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Jp } from "@/components/ui/Jp";
import type { ScoreData } from "@/lib/data/goal-hooks";
import type { WeekScore } from "@/lib/score";
import { gradeColor, weekRange } from "./format";
import { RecapSheet } from "./RecapSheet";

/** Progress → Scores: streaks, a bar per week, and every week's score (tap for the recap). */
export function ScoreHistory({ data }: { data: ScoreData }) {
  const [open, setOpen] = useState<WeekScore | null>(null);
  if (data.isLoading) return <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-surface" />;

  const scored = data.weeks.filter((w) => w.score != null);
  if (scored.length === 0) {
    return (
      <EmptyState icon={Trophy} color="var(--color-carbs)" title="Weekly scores" jp="週の成績">
        Each Monday-to-Sunday week gets a score out of 100. Your first one appears after your first complete day.
      </EmptyState>
    );
  }

  const newestFirst = [...data.weeks].reverse();

  return (
    <div className="space-y-4" data-testid="score-history">
      <div className="grid grid-cols-2 gap-3">
        <Streak icon={Flame} color="var(--color-gym)" label="Logging streak" jp="連続記録" days={data.streaks.logging} />
        <Streak icon={Zap} color="var(--color-protein)" label="Protein streak" jp="たんぱく質" days={data.streaks.protein} />
      </div>

      <section aria-label="Scores by week" className="rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline">
        <div className="flex h-36 items-end gap-1.5">
          {data.weeks.map((w) => (
            <button key={w.weekStart} type="button" onClick={() => w.score != null && setOpen(w)} className="flex h-full flex-1 flex-col items-center justify-end gap-1" aria-label={`${weekRange(w.weekStart, w.weekEnd)}: ${w.score ?? "no score"}`}>
              <span className="tabular text-[10px] text-label-3">{w.score ?? ""}</span>
              <span
                className="w-full rounded-t-md"
                style={{ height: `${Math.max(w.score ?? 0, 2)}%`, background: gradeColor(w.grade), opacity: w.finished ? 0.9 : 0.45 }}
              />
            </button>
          ))}
        </div>
        <p className="mt-2 text-center text-[12px] text-label-3">Last {data.weeks.length} weeks · this week is lighter until it ends</p>
      </section>

      <ul className="divide-y divide-separator overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-hairline">
        {newestFirst.map((w) => (
          <li key={w.weekStart}>
            <button type="button" disabled={w.score == null} onClick={() => setOpen(w)} className="flex w-full items-center gap-3 px-4 py-3 text-left disabled:opacity-60" data-testid="week-row">
              <span className="min-w-0 flex-1">
                <span className="block text-[16px]">{weekRange(w.weekStart, w.weekEnd)}</span>
                <span className="block text-[13px] text-label-3">
                  {w.score == null ? "No complete days" : `${w.countedDays} ${w.countedDays === 1 ? "day" : "days"} · on target ${w.onTargetDays}`}
                  {!w.finished && " · so far"}
                </span>
              </span>
              {w.score != null && (
                <>
                  <span className="tabular text-[17px] font-semibold">{w.score}</span>
                  <span className="w-9 rounded-full py-0.5 text-center font-serif text-[14px] font-semibold" style={{ color: gradeColor(w.grade), background: `color-mix(in srgb, ${gradeColor(w.grade)} 15%, transparent)` }}>
                    {w.grade}
                  </span>
                </>
              )}
            </button>
          </li>
        ))}
      </ul>

      <RecapSheet week={open} open={!!open} onClose={() => setOpen(null)} />
    </div>
  );
}

function Streak({ icon: Icon, color, label, jp, days }: { icon: typeof Flame; color: string; label: string; jp: string; days: number }) {
  return (
    <div className="rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline">
      <p className="flex items-center gap-1.5 text-[13px]" style={{ color }}>
        <Icon size={15} aria-hidden /> {label}
      </p>
      <p className="mt-1 text-[22px] font-semibold">
        <span className="tabular">{days}</span> <span className="text-[14px] font-normal text-label-2">{days === 1 ? "day" : "days"}</span>
      </p>
      <Jp className="text-[11px]">{jp}</Jp>
    </div>
  );
}
