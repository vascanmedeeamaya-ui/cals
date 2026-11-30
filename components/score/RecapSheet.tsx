"use client";

import { useEffect, useRef } from "react";
import { EnsoRing } from "@/components/ui/EnsoRing";
import { Jp } from "@/components/ui/Jp";
import { Sheet } from "@/components/ui/Sheet";
import { celebrate } from "@/lib/celebrate";
import { formatKcal } from "@/lib/food/nutrition";
import { SCORE_CONFIG, type ScoredDay, type WeekScore } from "@/lib/score";
import type { GoalType } from "@/lib/targets";

const GOAL_PHRASE: Record<GoalType, string> = { cut: "losing fat", maintain: "maintaining", bulk: "building muscle" };
import { gradeColor, shortDay, weekdayJp, weekdayName, weekRange } from "./format";

/** A week's score with its breakdown, explained in plain words. */
export function RecapSheet({ week, open, onClose, celebrateIfGreat = false }: { week: WeekScore | null; open: boolean; onClose: () => void; celebrateIfGreat?: boolean }) {
  return (
    <Sheet open={open && !!week} onClose={onClose} title={week ? `Week of ${weekRange(week.weekStart, week.weekEnd)}` : ""} jp="週の成績" testId="recap-sheet">
      {week && <Recap week={week} celebrateIfGreat={celebrateIfGreat} />}
    </Sheet>
  );
}

function Recap({ week, celebrateIfGreat }: { week: WeekScore; celebrateIfGreat: boolean }) {
  const fired = useRef(false);
  useEffect(() => {
    if (celebrateIfGreat && !fired.current && week.finished && (week.score ?? 0) >= 90) {
      fired.current = true;
      const t = setTimeout(celebrate, 350);
      return () => clearTimeout(t);
    }
  }, [celebrateIfGreat, week]);

  if (week.score == null) {
    return (
      <div className="space-y-5">
        <p className="rounded-2xl bg-surface-2 p-4 text-[15px] leading-snug text-label-2" data-testid="recap-empty">
          No complete days {week.finished ? "that week" : "yet this week"}. A day counts once it&apos;s over (with food logged), or when you mark it complete.
        </p>
        {week.days.some((d) => d.ended) && <DayTotals days={week.days} />}
      </div>
    );
  }

  const max = SCORE_CONFIG.points;
  const diff = week.actual - week.budget;
  const pct = week.deviation != null ? Math.round(week.deviation * 100) : 0;
  const goal = week.goalType ? GOAL_PHRASE[week.goalType] : "";
  const band = week.goalType ? SCORE_CONFIG.bands[week.goalType] : null;
  const proteinDays = week.days.filter((d) => d.proteinHit).length;
  const denominator = week.finished ? 7 : week.elapsedDays;

  return (
    <div className="space-y-5" data-testid="recap">
      <div className="flex flex-col items-center pt-1">
        <EnsoRing progress={week.score / 100} size={168} width={17} color={gradeColor(week.grade)} trackOpacity={0.16} label={`Score ${week.score} out of 100, grade ${week.grade}`}>
          <div>
            <p className="tabular font-serif text-[46px] font-semibold leading-none" data-testid="recap-score">
              {week.score}
            </p>
            <p className="mt-1 font-serif text-[20px] font-semibold" style={{ color: gradeColor(week.grade) }} data-testid="recap-grade">
              {week.grade}
            </p>
          </div>
        </EnsoRing>
        <p className="mt-2 text-[13px] uppercase tracking-[0.16em] text-label-3">{week.finished ? "Final score" : "So far this week"}</p>
      </div>

      <div className="space-y-3">
        <Part label="Calories" jp="カロリー" points={week.parts.calories} max={max.calories} color="var(--color-kcal)">
          {formatKcal(Math.abs(diff))} kcal {diff <= 0 ? "under" : "over"} your budget ({pct > 0 ? "+" : pct < 0 ? "−" : ""}
          {Math.abs(pct)}%) over {week.countedDays} counted {week.countedDays === 1 ? "day" : "days"}.
          {band && (
            <>
              {" "}
              For {goal}, {band.fullFrom * 100 === -band.fullTo * 100 ? `within ±${Math.round(band.fullTo * 100)}%` : `${Math.round(-band.fullFrom * 100)}% under to ${Math.round(band.fullTo * 100)}% over`} scores full points.
            </>
          )}
        </Part>
        <Part label="Protein" jp="たんぱく質" points={week.parts.protein} max={max.protein} color="var(--color-protein)">
          Target hit on {proteinDays} of {week.countedDays} counted {week.countedDays === 1 ? "day" : "days"}.
        </Part>
        <Part label="Consistency" jp="継続" points={week.parts.consistency} max={max.consistency} color="var(--color-steps)">
          {week.countedDays} of {denominator} days fully logged{week.finished ? "" : " so far"}.
        </Part>
      </div>

      <DayTotals days={week.days} />

      <div className="flex flex-wrap gap-2" aria-label="Highlights">
        <Badge>
          On target <b className="text-label">{week.onTargetDays}</b> {week.onTargetDays === 1 ? "day" : "days"}
        </Badge>
        <Badge>
          Perfect <b className="text-label">{week.perfectDays}</b> {week.perfectDays === 1 ? "day" : "days"}
        </Badge>
        {week.bestDay && (
          <Badge>
            Best day <b className="text-label">{weekdayName(week.bestDay.date)}</b>
          </Badge>
        )}
      </div>
      <p className="px-1 text-[12px] leading-snug text-label-3">
        On target: within 10% of the day&apos;s calories. Perfect: calories right for your goal and protein hit.
      </p>
    </div>
  );
}

/** Each day's calories, shown once the day is over (or marked complete). */
function DayTotals({ days }: { days: ScoredDay[] }) {
  return (
    <section aria-label="Calories each day">
      <h3 className="mb-1.5 flex items-baseline gap-2 px-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-2">
        Each day <Jp className="normal-case">日々</Jp>
      </h3>
      <ul className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface-2">
        {days.map((d) => (
          <li key={d.date} className="flex h-11 items-center gap-3 px-4" data-testid="day-total">
            <span className={d.ended ? "w-14 text-[15px]" : "w-14 text-[15px] text-label-3"}>{shortDay(d.date)}</span>
            <Jp className="text-[11px]">{weekdayJp(d.date)}</Jp>
            <span className="flex-1 text-right text-[15px]" data-testid="day-total-kcal">
              {!d.ended ? (
                <span className="text-label-3" aria-label="Not over yet">
                  —
                </span>
              ) : d.entries === 0 && d.status !== "complete" ? (
                <span className="text-label-3">Nothing logged</span>
              ) : (
                <>
                  <b className="tabular font-semibold">{formatKcal(d.kcal)}</b> <span className="text-label-2">kcal</span>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Part({ label, jp, points, max, color, children }: { label: string; jp: string; points: number; max: number; color: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-surface-2 p-4">
      <div className="flex items-baseline justify-between">
        <p className="text-[15px] font-semibold" style={{ color }}>
          {label} <Jp className="ml-1">{jp}</Jp>
        </p>
        <p className="tabular text-[15px]">
          <b>{Math.round(points)}</b>
          <span className="text-label-3"> / {max}</span>
        </p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)` }}>
        <div className="h-full rounded-full" style={{ width: `${(points / max) * 100}%`, background: color }} />
      </div>
      <p className="mt-2 text-[13px] leading-snug text-label-2">{children}</p>
    </div>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-surface-2 px-3 py-1.5 text-[13px] text-label-2">{children}</span>;
}
