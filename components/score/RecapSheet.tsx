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
import { shortDay, WEEK_WORDS, weekdayJp, weekdayName, weekRange } from "./format";

/** How a week went: a kind word (no grades), then what happened, in plain words. */
export function RecapSheet({ week, open, onClose, celebrateIfGreat = false }: { week: WeekScore | null; open: boolean; onClose: () => void; celebrateIfGreat?: boolean }) {
  return (
    <Sheet open={open && !!week} onClose={onClose} title={week ? `Week of ${weekRange(week.weekStart, week.weekEnd)}` : ""} jp="振り返り" testId="recap-sheet">
      {week && <Recap week={week} celebrateIfGreat={celebrateIfGreat} />}
    </Sheet>
  );
}

function Recap({ week, celebrateIfGreat }: { week: WeekScore; celebrateIfGreat: boolean }) {
  const fired = useRef(false);
  useEffect(() => {
    if (celebrateIfGreat && !fired.current && week.finished && week.word === "great") {
      fired.current = true;
      const t = setTimeout(celebrate, 350);
      return () => clearTimeout(t);
    }
  }, [celebrateIfGreat, week]);

  if (week.word == null) {
    return (
      <div className="space-y-5">
        <p className="rounded-2xl bg-surface-2 p-4 text-[15px] leading-snug text-label-2" data-testid="recap-empty">
          No complete days {week.finished ? "that week" : "yet this week"}. A day counts once it&apos;s over (with food logged), or when you mark it complete.
        </p>
        {week.days.some((d) => d.ended) && <DayTotals days={week.days} />}
      </div>
    );
  }

  const word = WEEK_WORDS[week.word];
  const diff = week.actual - week.budget;
  const pct = week.deviation != null ? Math.round(week.deviation * 100) : 0;
  const goal = week.goalType ? GOAL_PHRASE[week.goalType] : "";
  const band = week.goalType ? SCORE_CONFIG.bands[week.goalType] : null;
  const proteinDays = week.days.filter((d) => d.proteinHit).length;
  const denominator = week.finished ? 7 : week.elapsedDays;

  return (
    <div className="space-y-5" data-testid="recap">
      <div className="flex flex-col items-center pt-1">
        <EnsoRing progress={1} size={150} width={15} color={word.color} trackOpacity={0.16} label={word.label}>
          <span className="font-serif text-[54px] font-semibold leading-none" style={{ color: word.color }} aria-hidden>
            {word.kanji}
          </span>
        </EnsoRing>
        <p className="mt-3 font-serif text-[24px] font-semibold" data-testid="recap-word">
          {word.label}
        </p>
        <p className="mt-0.5 text-[13px] uppercase tracking-[0.16em] text-label-3">{week.finished ? "How the week went" : "So far this week"}</p>
      </div>

      <div className="space-y-3">
        <Part label="Calories" jp="カロリー" color="var(--color-kcal)">
          {formatKcal(Math.abs(diff))} kcal {diff <= 0 ? "under" : "over"} your plan ({pct > 0 ? "+" : pct < 0 ? "−" : ""}
          {Math.abs(pct)}%) over {week.countedDays} complete {week.countedDays === 1 ? "day" : "days"}.
          {band && (
            <>
              {" "}
              For {goal}, anywhere {band.fullFrom * 100 === -band.fullTo * 100 ? `within ±${Math.round(band.fullTo * 100)}%` : `from ${Math.round(-band.fullFrom * 100)}% under to ${Math.round(band.fullTo * 100)}% over`} is right on track.
            </>
          )}
        </Part>
        <Part label="Protein" jp="たんぱく質" color="var(--color-protein)">
          Target hit on {proteinDays} of {week.countedDays} {week.countedDays === 1 ? "day" : "days"}.
        </Part>
        <Part label="Logging" jp="記録" color="var(--color-steps)">
          {week.countedDays} of {denominator} days fully logged{week.finished ? "" : " so far"}.
        </Part>
      </div>

      <DayTotals days={week.days} />

      <div className="flex flex-wrap gap-2" aria-label="Highlights">
        <Badge>
          On track <b className="text-label">{week.onTargetDays}</b> {week.onTargetDays === 1 ? "day" : "days"}
        </Badge>
        {week.bestDay && (
          <Badge>
            Best day <b className="text-label">{weekdayName(week.bestDay.date)}</b>
          </Badge>
        )}
      </div>
      <p className="px-1 text-[12px] leading-snug text-label-3">On track: within 10% of the day&apos;s calories. No grades here: a roughly on-track week is a great week.</p>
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

function Part({ label, jp, color, children }: { label: string; jp: string; color: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-surface-2 p-4">
      <p className="text-[15px] font-semibold" style={{ color }}>
        {label} <Jp className="ml-1">{jp}</Jp>
      </p>
      <p className="mt-1.5 text-[14px] leading-snug text-label-2">{children}</p>
    </div>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-surface-2 px-3 py-1.5 text-[13px] text-label-2">{children}</span>;
}
