"use client";

import { Flame, Flower2, Zap } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Jp } from "@/components/ui/Jp";
import type { ScoreData } from "@/lib/data/goal-hooks";
import { fromIsoDate } from "@/lib/dates";
import type { WeekScore } from "@/lib/score";
import { WEEK_WORDS, weekFacts, weekRange } from "./format";
import { RecapSheet } from "./RecapSheet";

/** Progress → Weeks: streaks, a calm row of weeks, and each week's kind word (tap for the recap). */
export function ScoreHistory({ data }: { data: ScoreData }) {
  const [open, setOpen] = useState<WeekScore | null>(null);
  if (data.isLoading) return <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-surface" />;

  const scored = data.weeks.filter((w) => w.word != null);
  if (scored.length === 0) {
    return (
      <EmptyState icon={Flower2} color="var(--color-brand)" title="Your weeks" jp="振り返り">
        Each Monday-to-Sunday week gets a kind word: Great, Good or Steady. No grades. Your first one appears after your first complete day.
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

      <section aria-label="Your weeks" className="rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline">
        <div className="flex gap-1">
          {data.weeks.map((w) => {
            const word = w.word ? WEEK_WORDS[w.word] : null;
            return (
              <button
                key={w.weekStart}
                type="button"
                disabled={!word}
                onClick={() => setOpen(w)}
                className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
                aria-label={`${weekRange(w.weekStart, w.weekEnd)}: ${word ? word.label : "no complete days"}`}
                data-testid="week-dot"
              >
                <span
                  className="grid aspect-square w-full max-w-9 place-items-center rounded-full font-serif text-[13px] font-semibold"
                  style={word ? { color: word.color, background: `color-mix(in srgb, ${word.color} 16%, transparent)`, opacity: w.finished ? 1 : 0.6 } : { boxShadow: "inset 0 0 0 1.5px var(--color-surface-3)" }}
                >
                  {word?.kanji ?? ""}
                </span>
                <span className="tabular text-[10px] text-label-3">{fromIsoDate(w.weekStart).getDate()}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-center text-[12px] text-label-3">
          <span style={{ color: WEEK_WORDS.great.color }}>花 Great</span> · <span style={{ color: WEEK_WORDS.good.color }}>良 Good</span> · <span style={{ color: WEEK_WORDS.steady.color }}>歩 Steady</span>
        </p>
      </section>

      <ul className="divide-y divide-separator overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-hairline">
        {newestFirst.map((w) => {
          const word = w.word ? WEEK_WORDS[w.word] : null;
          return (
            <li key={w.weekStart}>
              <button type="button" disabled={!word} onClick={() => setOpen(w)} className="flex w-full items-center gap-3 px-4 py-3 text-left disabled:opacity-60" data-testid="week-row">
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px]">{weekRange(w.weekStart, w.weekEnd)}</span>
                  <span className="block truncate text-[13px] text-label-3">
                    {word ? weekFacts(w) : "No complete days"}
                    {!w.finished && " · so far"}
                  </span>
                </span>
                {word && (
                  <span className="shrink-0 rounded-full px-2.5 py-1 text-[13px] font-semibold" style={{ color: word.color, background: `color-mix(in srgb, ${word.color} 15%, transparent)` }}>
                    {word.kanji} {word.label.replace(" week", "")}
                  </span>
                )}
              </button>
            </li>
          );
        })}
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
