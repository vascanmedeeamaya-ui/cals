"use client";

import { ChevronRight, Flame } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Card } from "@/components/ui/Card";
import { EnsoRing } from "@/components/ui/EnsoRing";
import { Jp } from "@/components/ui/Jp";
import type { ScoreData } from "@/lib/data/goal-hooks";
import type { WeekScore } from "@/lib/score";
import { gradeColor } from "./format";
import { RecapSheet } from "./RecapSheet";

const SEEN_KEY = "karori.recapSeen";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};

/**
 * On Today: this week's score so far, and (after a week ends) last week's recap until I've seen it.
 */
export function WeekCard({ data }: { data: ScoreData }) {
  const seenStored = useSyncExternalStore(subscribe, () => localStorage.getItem(SEEN_KEY), () => null);
  const [seenNow, setSeenNow] = useState<string | null>(null);
  const [open, setOpen] = useState<{ week: WeekScore; celebrate: boolean } | null>(null);
  const { thisWeek, lastWeek, streaks } = data;
  if (data.isLoading || data.error || !thisWeek) return null;

  const showRecap = lastWeek?.finished && lastWeek.score != null && (seenNow ?? seenStored) !== lastWeek.weekStart;

  const openRecap = (week: WeekScore) => {
    localStorage.setItem(SEEN_KEY, week.weekStart);
    setSeenNow(week.weekStart);
    setOpen({ week, celebrate: true });
  };

  return (
    <>
      {showRecap && lastWeek && (
        <button type="button" onClick={() => openRecap(lastWeek)} className="w-full text-left" data-testid="last-week-card">
          <Card className="flex items-center gap-4 ring-brand/40">
            <EnsoRing progress={lastWeek.score! / 100} size={52} width={7} seed={11} color={gradeColor(lastWeek.grade)} trackOpacity={0.2} label="">
              <span className="font-serif text-[15px] font-semibold">{lastWeek.grade}</span>
            </EnsoRing>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold uppercase tracking-[0.12em] text-label-2">
                Last week <Jp className="ml-1 normal-case">先週</Jp>
              </span>
              <span className="block text-[17px]">
                <b className="tabular">{lastWeek.score}</b> out of 100 · see your recap
              </span>
            </span>
            <ChevronRight size={20} className="text-label-3" aria-hidden />
          </Card>
        </button>
      )}

      <button type="button" onClick={() => setOpen({ week: thisWeek, celebrate: false })} className="w-full text-left" data-testid="week-card">
        <Card className="flex items-center gap-4">
          <EnsoRing progress={(thisWeek.score ?? 0) / 100} size={52} width={7} seed={13} color={gradeColor(thisWeek.grade)} trackOpacity={0.2} label="">
            <span className="font-serif text-[15px] font-semibold" data-testid="week-grade">
              {thisWeek.grade ?? "—"}
            </span>
          </EnsoRing>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold uppercase tracking-[0.12em] text-label-2">
              This week <Jp className="ml-1 normal-case">今週</Jp>
            </span>
            {thisWeek.score == null ? (
              <span className="block text-[15px] leading-snug text-label-2">Your score starts once a day is complete.</span>
            ) : (
              <span className="block text-[17px]" data-testid="week-score">
                <b className="tabular">{thisWeek.score}</b> so far · {thisWeek.countedDays} {thisWeek.countedDays === 1 ? "day" : "days"}
              </span>
            )}
          </span>
          {streaks.logging >= 2 && (
            <span className="flex items-center gap-1 rounded-full bg-gym/15 px-2.5 py-1 text-[13px] text-gym" title="Days in a row fully logged" data-testid="streak">
              <Flame size={14} aria-hidden /> {streaks.logging}
            </span>
          )}
          <ChevronRight size={20} className="text-label-3" aria-hidden />
        </Card>
      </button>

      <RecapSheet week={open?.week ?? null} open={!!open} onClose={() => setOpen(null)} celebrateIfGreat={open?.celebrate} />
    </>
  );
}
