"use client";

import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import { useLog } from "@/components/food/LogProvider";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { useBodyActions, useSteps, useWeighIns } from "@/lib/data/body-hooks";
import { useProfile } from "@/lib/data/goal-hooks";
import { dayTitle } from "@/lib/dates";
import { STEPS_MAX, WEIGHT_MAX, WEIGHT_MIN } from "@/lib/ingest";
import { NumberForm } from "./NumberSheet";

interface BodyContextValue {
  /** Opens "Log weight" for a day (default: the day shown on Today). */
  openWeight: (date?: string) => void;
  /** Opens the steps editor for a day (default: the day shown on Today). */
  openSteps: (date?: string) => void;
}

const BodyContext = createContext<BodyContextValue | null>(null);

type Open = { kind: "weight" | "steps"; date: string; key: number } | null;

/** The weight and steps sheets, openable from anywhere (＋, Today, Progress). */
export function BodyProvider({ children }: { children: ReactNode }) {
  const { date: logDate, today } = useLog();
  const [open, setOpen] = useState<Open>(null);

  const openWeight = useCallback((d?: string) => {
    const date = d ?? logDate ?? today;
    if (date) setOpen({ kind: "weight", date: today && date > today ? today : date, key: Date.now() });
  }, [logDate, today]);
  const openSteps = useCallback((d?: string) => {
    const date = d ?? logDate ?? today;
    if (date) setOpen({ kind: "steps", date: today && date > today ? today : date, key: Date.now() });
  }, [logDate, today]);
  const value = useMemo(() => ({ openWeight, openSteps }), [openWeight, openSteps]);
  const close = useCallback(() => setOpen(null), []);
  const setDate = (date: string) => setOpen((o) => (o ? { ...o, date } : o));

  return (
    <BodyContext value={value}>
      {children}
      <Sheet open={open?.kind === "weight"} onClose={close} title="Log weight" jp="体重" testId="weight-sheet">
        {open?.kind === "weight" && today && <WeightForm key={`${open.key}-${open.date}`} date={open.date} today={today} onDate={setDate} onDone={close} />}
      </Sheet>
      <Sheet open={open?.kind === "steps"} onClose={close} title="Steps" jp="歩数" testId="steps-sheet">
        {open?.kind === "steps" && today && <StepsForm key={`${open.key}-${open.date}`} date={open.date} today={today} onDate={setDate} onDone={close} />}
      </Sheet>
    </BodyContext>
  );
}

export function useBody(): BodyContextValue {
  const value = use(BodyContext);
  if (!value) throw new Error("useBody must be used inside <BodyProvider>");
  return value;
}

interface FormProps {
  date: string;
  today: string;
  onDate: (date: string) => void;
  onDone: () => void;
}

function WeightForm({ date, today, onDate, onDone }: FormProps) {
  const weighIns = useWeighIns();
  const { saveWeight, removeWeight } = useBodyActions();
  const toast = useToast();
  const rows = weighIns.data ?? [];
  const existing = rows.find((r) => r.measured_on === date) ?? null;
  const previous = [...rows].reverse().find((r) => r.measured_on < date) ?? null;

  return (
    <NumberForm
      label="Weight"
      unit="kg"
      initial={existing?.weight_kg ?? previous?.weight_kg ?? null}
      whole={false}
      step={0.1}
      min={WEIGHT_MIN}
      max={WEIGHT_MAX}
      date={date}
      today={today}
      onDateChange={onDate}
      note={
        existing
          ? `Replaces ${existing.weight_kg} kg${existing.source === "shortcut" ? " from Apple Health" : ""}.`
          : previous
            ? `Last time: ${previous.weight_kg} kg (${dayTitle(previous.measured_on, today)}).`
            : "Weigh in at the same time each day (say, after waking up) for the clearest trend."
      }
      invalidMessage={`Enter your weight in kg (${WEIGHT_MIN}–${WEIGHT_MAX}).`}
      canDelete={!!existing}
      onSave={async (kg) => {
        await saveWeight({ date, kg });
        toast(`Saved ${kg} kg`);
        onDone();
      }}
      onDelete={async () => {
        await removeWeight(date);
        toast("Weigh-in deleted");
        onDone();
      }}
      testId="weight-form"
    />
  );
}

function StepsForm({ date, today, onDate, onDone }: FormProps) {
  const steps = useSteps();
  const profile = useProfile();
  const { saveSteps, removeSteps } = useBodyActions();
  const toast = useToast();
  const existing = (steps.data ?? []).find((r) => r.day === date) ?? null;
  const goal = profile.data?.step_goal ?? 10000;

  return (
    <NumberForm
      label="Steps"
      unit="steps"
      initial={existing?.steps ?? null}
      whole
      step={500}
      min={0}
      max={STEPS_MAX}
      date={date}
      today={today}
      onDateChange={onDate}
      note={
        existing?.source === "shortcut"
          ? "From Apple Health. You can change it; the Shortcut will update it again next time it runs."
          : `Your daily goal is ${goal.toLocaleString("en")} steps.`
      }
      invalidMessage={`Enter a number of steps (0–${STEPS_MAX.toLocaleString("en")}).`}
      canDelete={!!existing}
      onSave={async (n) => {
        await saveSteps({ date, steps: n });
        toast(`Saved ${n.toLocaleString("en")} steps`);
        onDone();
      }}
      onDelete={async () => {
        await removeSteps(date);
        toast("Steps deleted");
        onDone();
      }}
      testId="steps-form"
    />
  );
}
