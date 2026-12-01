"use client";

import { Footprints, Pencil } from "lucide-react";
import { useState } from "react";
import { AppleHealthSheet } from "@/components/body/AppleHealthSheet";
import { useBody } from "@/components/body/BodyProvider";
import { StepGoalSheet } from "@/components/body/StepGoalSheet";
import { BarChart } from "@/components/charts/BarChart";
import { EmptyState } from "@/components/ui/EmptyState";
import { PrimaryButton } from "@/components/ui/Form";
import { dayCount, daysBetween, rangeStart, stepStats, type Range } from "@/lib/body";
import { bucketFor, periodName, toBars } from "@/lib/chart";
import { useSteps } from "@/lib/data/body-hooks";
import { useProfile } from "@/lib/data/goal-hooks";
import { Stat } from "./Stat";

const when = (iso: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Progress → Steps: daily steps against the goal, and where they come from. */
export function StepsSection({ range, today }: { range: Range; today: string }) {
  const steps = useSteps();
  const profile = useProfile();
  const { openSteps } = useBody();
  const [health, setHealth] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const goal = profile.data?.step_goal ?? 10000;

  if (steps.isLoading) return <div className="h-72 animate-pulse rounded-[var(--radius-card)] bg-surface" />;
  const rows = steps.data ?? [];
  const lastSync = rows.filter((r) => r.source === "shortcut").sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))[0] ?? null;

  const sheets = (
    <>
      <AppleHealthSheet open={health} onClose={() => setHealth(false)} />
      <StepGoalSheet open={goalOpen} onClose={() => setGoalOpen(false)} />
    </>
  );

  if (rows.length === 0) {
    return (
      <>
        <EmptyState
          icon={Footprints}
          color="var(--color-steps)"
          title="Daily steps"
          jp="歩数"
          footer={
            <div className="w-full space-y-2">
              <PrimaryButton type="button" onClick={() => setHealth(true)}>
                Connect Apple Health
              </PrimaryButton>
              <button type="button" onClick={() => openSteps(today)} className="h-11 w-full text-[15px] text-brand">
                Or type today&apos;s steps
              </button>
            </div>
          }
        >
          A small iPhone Shortcut can send your steps from Apple Health automatically.
        </EmptyState>
        {sheets}
      </>
    );
  }

  const from = rangeStart(range, today, rows[0].day);
  const byDay = new Map(rows.map((r) => [r.day, r.steps]));
  const days = daysBetween(from, today).map((date) => ({ date, steps: byDay.get(date) ?? 0 }));
  const n = dayCount(from, today);
  const bucket = bucketFor(n);
  const bars = toBars(
    days.map((d) => ({ date: d.date, value: byDay.has(d.date) ? d.steps : null, target: goal, partial: d.date === today })),
    bucket,
  );
  const stats = stepStats(days, goal);

  return (
    <div className="space-y-3" data-testid="steps-section">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Average a day" value={stats.average == null ? "—" : stats.average.toLocaleString("en")} testId="steps-average" />
        <Stat label="Goal reached" value={`${stats.goalDays} ${stats.goalDays === 1 ? "day" : "days"}`} sub={`of ${stats.daysWithData}`} testId="steps-goal-days" />
        <Stat label="Best day" value={stats.best ? stats.best.steps.toLocaleString("en") : "—"} sub={stats.best ? periodName({ key: stats.best.date, from: stats.best.date }, "day") : undefined} />
      </div>

      <section aria-label="Steps chart" className="rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline">
        <BarChart
          bars={bars}
          bucket={bucket}
          dayCount={n}
          color="var(--color-steps)"
          targetName="Goal"
          unit="steps"
          title={bucket === "day" ? "Steps per day" : `Average steps per day, by ${bucket}`}
          testId="steps-chart"
          selectedAction={
            bucket === "day"
              ? (bar) => (
                  <button type="button" onClick={() => openSteps(bar.key)} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-[14px] font-semibold text-brand active:bg-surface-3">
                    <Pencil size={14} aria-hidden /> Edit
                  </button>
                )
              : undefined
          }
          summary={
            <p className="text-[13px] text-label-2">
              {bucket === "day" ? "Steps per day" : `Average per day, each ${bucket}`}
              <span className="block text-label-3">Tap a bar to read or edit it.</span>
            </p>
          }
        />
      </section>

      <div className="divide-y divide-separator overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-hairline">
        <button type="button" onClick={() => setGoalOpen(true)} className="flex w-full items-center justify-between px-4 py-3 text-left text-[16px] active:bg-surface-2">
          <span>Daily goal</span>
          <span className="tabular text-label-2" data-testid="step-goal">
            {goal.toLocaleString("en")}
          </span>
        </button>
        <button type="button" onClick={() => setHealth(true)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-[16px] active:bg-surface-2">
          <span>Apple Health</span>
          <span className="truncate text-[14px] text-label-2">{lastSync ? `Last update ${when(lastSync.updated_at)}` : "Not connected"}</span>
        </button>
      </div>
      {sheets}
    </div>
  );
}
