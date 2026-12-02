"use client";

import { ChevronRight, Flame } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Card } from "@/components/ui/Card";
import { EnsoRing } from "@/components/ui/EnsoRing";
import { Jp } from "@/components/ui/Jp";
import type { ScoreData } from "@/lib/data/goal-hooks";
import type { WeekScore, WeekWord } from "@/lib/score";
import { WEEK_WORDS, weekFacts } from "./format";
import { RecapSheet } from "./RecapSheet";

const SEEN_KEY = "karori.recapSeen";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};

/**
 * On Today: how this week is going, in a kind word (no grades), and (after a week ends)
 * last week's recap until I've seen it.
 */
export function WeekCard({ data }: { data: ScoreData }) {
  const seenStored = useSyncExternalStore(subscribe, () => localStorage.getItem(SEEN_KEY), () => null);
  const [seenNow, setSeenNow] = useState<string | null>(null);
  const [open, setOpen] = useState<{ week: WeekScore; celebrate: boolean } | null>(null);
  const { thisWeek, lastWeek, streaks } = data;
  if (data.isLoading || data.error || !thisWeek) return null;

  const showRecap = lastWeek?.finished && lastWeek.word != null && (seenNow ?? seenStored) !== lastWeek.weekStart;

  const openRecap = (week: WeekScore) => {
    localStorage.setItem(SEEN_KEY, week.weekStart);
    setSeenNow(week.weekStart);
    setOpen({ week, celebrate: true });
  };

  return (
    <>
      {showRecap && lastWeek?.word && (
        <button type="button" onClick={() => openRecap(lastWeek)} className="w-full text-left" data-testid="last-week-card">
          <Card className="flex items-center gap-4 ring-brand/40">
            <WordRing word={lastWeek.word} seed={11} />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold uppercase tracking-[0.12em] text-label-2">
                Last week <Jp className="ml-1 normal-case">先週</Jp>
              </span>
              <span className="block text-[17px]">
                <b>{WEEK_WORDS[lastWeek.word].label}</b> · see your recap
              </span>
            </span>
            <ChevronRight size={20} className="text-label-3" aria-hidden />
          </Card>
        </button>
      )}

      <button type="button" onClick={() => setOpen({ week: thisWeek, celebrate: false })} className="w-full text-left" data-testid="week-card">
        <Card className="flex items-center gap-4">
          {thisWeek.word ? (
            <WordRing word={thisWeek.word} seed={13} />
          ) : (
            <EnsoRing progress={0} size={52} width={7} seed={13} color="var(--color-label-3)" trackOpacity={0.2} label="">
              <span className="font-serif text-[15px] text-label-3">—</span>
            </EnsoRing>
          )}
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold uppercase tracking-[0.12em] text-label-2">
              This week <Jp className="ml-1 normal-case">今週</Jp>
            </span>
            {thisWeek.word == null ? (
              <span className="block text-[15px] leading-snug text-label-2">Your week starts once a day is complete.</span>
            ) : (
              <>
                <span className="block text-[17px]" data-testid="week-word">
                  <b>{WEEK_WORDS[thisWeek.word].label}</b> so far
                </span>
                <span className="block truncate text-[13px] text-label-2" data-testid="week-facts">
                  {weekFacts(thisWeek)}
                </span>
              </>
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

/** A whole ensō in the week's calm color, with its kanji inside. */
function WordRing({ word, seed }: { word: WeekWord; seed: number }) {
  const w = WEEK_WORDS[word];
  return (
    <EnsoRing progress={1} size={52} width={7} seed={seed} color={w.color} trackOpacity={0.2} label="">
      <span className="font-serif text-[19px] font-semibold" style={{ color: w.color }} aria-hidden>
        {w.kanji}
      </span>
    </EnsoRing>
  );
}
