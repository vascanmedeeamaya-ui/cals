"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { FormError, PrimaryButton } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { useBodyActions } from "@/lib/data/body-hooks";
import { useProfile } from "@/lib/data/goal-hooks";

const MIN = 1000;
const MAX = 50000;

/** Change the daily step goal (in steps of 500). */
export function StepGoalSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useProfile();
  return (
    <Sheet open={open} onClose={onClose} title="Daily step goal" jp="目標歩数" testId="step-goal-sheet">
      {open && <GoalForm initial={profile.data?.step_goal ?? 10000} onDone={onClose} />}
    </Sheet>
  );
}

function GoalForm({ initial, onDone }: { initial: number; onDone: () => void }) {
  const [goal, setGoal] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { saveStepGoal } = useBodyActions();
  const toast = useToast();
  const nudge = (d: number) => setGoal((g) => Math.min(MAX, Math.max(MIN, g + d)));

  const save = async () => {
    setBusy(true);
    try {
      await saveStepGoal(goal);
      toast(`Step goal: ${goal.toLocaleString("en")}`);
      onDone();
    } catch {
      setError("Couldn't save. Check your connection.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-center gap-5 py-2">
        <button type="button" aria-label="500 fewer" onClick={() => nudge(-500)} className="grid size-12 place-items-center rounded-full bg-surface-2 text-label-2 active:bg-surface-3">
          <Minus size={22} aria-hidden />
        </button>
        <p className="min-w-[6ch] text-center font-serif text-[44px] font-medium leading-none" data-testid="step-goal-value">
          {goal.toLocaleString("en")}
        </p>
        <button type="button" aria-label="500 more" onClick={() => nudge(500)} className="grid size-12 place-items-center rounded-full bg-surface-2 text-label-2 active:bg-surface-3">
          <Plus size={22} aria-hidden />
        </button>
      </div>
      <p className="text-center text-[13px] text-label-3">Steps a day. 7,000–10,000 is a good everyday aim.</p>
      <FormError error={error} />
      <PrimaryButton type="button" disabled={busy} onClick={save}>
        {busy ? "Saving…" : "Save"}
      </PrimaryButton>
    </div>
  );
}
