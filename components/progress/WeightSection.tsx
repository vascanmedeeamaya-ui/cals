"use client";

import { Scale } from "lucide-react";
import { useBody } from "@/components/body/BodyProvider";
import { WeightChart } from "@/components/charts/WeightChart";
import { EmptyState } from "@/components/ui/EmptyState";
import { PrimaryButton } from "@/components/ui/Form";
import { formatChange, rangeStart, trendChange, weightTrend, type Range } from "@/lib/body";
import { useWeighIns } from "@/lib/data/body-hooks";
import { useGoals } from "@/lib/data/goal-hooks";
import { goalFor } from "@/lib/data/goals";
import { dayTitle } from "@/lib/dates";
import { Stat } from "./Stat";

/** Progress → Weight: trend, weekly change, the chart and every weigh-in. */
export function WeightSection({ range, today }: { range: Range; today: string }) {
  const weighIns = useWeighIns();
  const goals = useGoals();
  const { openWeight } = useBody();

  if (weighIns.isLoading) return <div className="h-72 animate-pulse rounded-[var(--radius-card)] bg-surface" />;
  const rows = weighIns.data ?? [];
  if (rows.length === 0) {
    return (
      <EmptyState icon={Scale} color="var(--color-label)" title="Your weight trend" jp="体重" footer={<PrimaryButton onClick={() => openWeight(today)}>Log weight</PrimaryButton>}>
        Weigh in any day. Karori draws a smoothed trend so daily water swings don&apos;t hide where you&apos;re really heading.
      </EmptyState>
    );
  }

  const series = weightTrend(rows.map((r) => ({ date: r.measured_on, kg: r.weight_kg })));
  const from = rangeStart(range, today, series[0].date);
  const last = series.at(-1)!;
  const week = trendChange(series, 7);
  const goal = goalFor(goals.data ?? [], today);
  const inRange = rows.filter((r) => r.measured_on >= from);
  const newestFirst = [...inRange].reverse();

  return (
    <div className="space-y-3" data-testid="weight-section">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Trend" value={`${last.trend.toFixed(1)} kg`} testId="weight-trend" />
        <Stat label="Last 7 days" value={week == null ? "—" : formatChange(week)} sub={week == null ? "needs a week" : "trend"} testId="weight-change" />
        <Stat label="Goal pace" value={!goal ? "—" : goal.rate_kg_per_week ? formatChange(goal.rate_kg_per_week, 2) : "Maintain"} sub="a week" />
      </div>

      <section aria-label="Weight chart" className="rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline">
        <WeightChart
          series={series}
          from={from}
          to={today}
          summary={
            <p className="text-[13px] text-label-2">
              {inRange.length} {inRange.length === 1 ? "weigh-in" : "weigh-ins"} · latest {last.kg} kg ({dayTitle(last.date, today)})
              <span className="block text-label-3">Tap the chart to read a day</span>
            </p>
          }
        />
      </section>

      <PrimaryButton type="button" onClick={() => openWeight(today)}>
        <Scale size={18} aria-hidden /> Log weight
      </PrimaryButton>

      {newestFirst.length > 0 && (
        <ul aria-label="Weigh-ins" className="divide-y divide-separator overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-hairline">
          {newestFirst.slice(0, 60).map((r) => (
            <li key={r.measured_on}>
              <button type="button" onClick={() => openWeight(r.measured_on)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2" data-testid="weigh-in-row">
                <span className="flex-1 text-[16px]">{dayTitle(r.measured_on, today)}</span>
                {r.source === "shortcut" && <span className="text-[12px] text-label-3">Apple Health</span>}
                <span className="tabular text-[16px] font-semibold">{r.weight_kg} kg</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
