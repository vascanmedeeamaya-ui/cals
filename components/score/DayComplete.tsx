"use client";

import { CircleCheck } from "lucide-react";
import { Jp } from "@/components/ui/Jp";
import { celebrate } from "@/lib/celebrate";
import { isComplete, type DayStatus } from "@/lib/score";

/**
 * "Done logging today" — complete days count toward the weekly score.
 * Past days with food count automatically; this lets me say otherwise.
 */
export function DayComplete({ date, today, entries, status, onChange }: { date: string; today: string; entries: number; status: DayStatus | null; onChange: (status: DayStatus | null) => void }) {
  if (date > today) return null;
  const complete = isComplete({ date, entries, status }, today);
  const autoCounts = date < today && entries > 0;

  if (complete) {
    return (
      <div className="flex items-center gap-3 rounded-[var(--radius-card)] bg-steps/10 px-4 py-3 ring-1 ring-steps/25" data-testid="day-complete">
        <CircleCheck size={22} className="shrink-0 text-steps" aria-hidden />
        <p className="min-w-0 flex-1 text-[15px]">
          Day complete <Jp className="ml-1">完了</Jp>
          <span className="block text-[13px] text-label-2">Counts toward this week&apos;s score.</span>
        </p>
        <button type="button" onClick={() => onChange(autoCounts ? "incomplete" : null)} className="h-10 shrink-0 rounded-full px-3 text-[14px] text-label-2 active:bg-surface-2">
          {autoCounts ? "Not complete" : "Undo"}
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        onChange(autoCounts ? null : "complete");
        celebrate("small"); // a few petals for a completed day
      }}
      className="flex w-full items-center gap-3 rounded-[var(--radius-card)] bg-surface px-4 py-3.5 text-left ring-1 ring-hairline active:bg-surface-2"
      data-testid="mark-complete"
    >
      <CircleCheck size={22} className="shrink-0 text-label-3" aria-hidden />
      <span className="flex-1 text-[15px]">
        {date === today ? "I'm done logging today" : "Mark this day complete"}
        <span className="block text-[13px] text-label-3">
          {status === "incomplete" ? "Marked as not fully logged, so it doesn't count." : "Complete days count toward your weekly score."}
        </span>
      </span>
    </button>
  );
}
