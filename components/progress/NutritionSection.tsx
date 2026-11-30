"use client";

import { ChartLine } from "lucide-react";
import { BarChart } from "@/components/charts/BarChart";
import { EmptyState } from "@/components/ui/EmptyState";
import { Jp } from "@/components/ui/Jp";
import { daysBetween, dayCount, nutritionStats, rangeStart, type NutritionDay, type Range } from "@/lib/body";
import { bucketFor, toBars } from "@/lib/chart";
import { useDailyTotals, useDayStatuses, useGoals } from "@/lib/data/goal-hooks";
import { goalFor } from "@/lib/data/goals";
import { formatKcal } from "@/lib/food/nutrition";
import { isComplete } from "@/lib/score";
import { Stat } from "./Stat";

const MACROS = [
  { key: "protein", label: "Protein", jp: "たんぱく質", color: "var(--color-protein)" },
  { key: "carbs", label: "Carbs", jp: "炭水化物", color: "var(--color-carbs)" },
  { key: "fat", label: "Fat", jp: "脂質", color: "var(--color-fat)" },
] as const;

/** For "All": far enough back to include everything ever logged. */
const BEGINNING = "2000-01-01";

/** Progress → Nutrition: calories per day against the target, and average macros. */
export function NutritionSection({ range, today }: { range: Range; today: string }) {
  const fetchFrom = range === "All" ? BEGINNING : rangeStart(range, today, null);
  const totals = useDailyTotals(fetchFrom, today);
  const statuses = useDayStatuses(fetchFrom, today);
  const goals = useGoals();

  if (!totals.data || !statuses.data || !goals.data) return <div className="h-72 animate-pulse rounded-[var(--radius-card)] bg-surface" />;

  const logged = totals.data.filter((t) => t.entries > 0).map((t) => t.log_date).sort();
  if (logged.length === 0) {
    return (
      <EmptyState icon={ChartLine} color="var(--color-kcal)" title="Calories & macros" jp="栄養">
        {range === "All" ? "Log some food and your days show up here, against your targets." : "Nothing logged in this period yet."}
      </EmptyState>
    );
  }

  const from = rangeStart(range, today, logged[0]);
  const byDate = new Map(totals.data.map((t) => [t.log_date, t]));
  const statusBy = new Map(statuses.data.map((s) => [s.log_date, s.status]));
  const days: NutritionDay[] = daysBetween(from, today).map((date) => {
    const t = byDate.get(date);
    const g = goalFor(goals.data, date);
    return {
      date,
      kcal: t?.kcal ?? 0,
      protein: t?.protein_g ?? 0,
      carbs: t?.carbs_g ?? 0,
      fat: t?.fat_g ?? 0,
      entries: t?.entries ?? 0,
      status: statusBy.get(date) ?? null,
      target: g ? { kcal: g.kcal, protein: g.protein_g, carbs: g.carbs_g, fat: g.fat_g } : null,
    };
  });
  const n = dayCount(from, today);
  const bucket = bucketFor(n);
  const bars = toBars(
    days.map((d) => ({ date: d.date, value: d.entries > 0 ? d.kcal : null, target: d.target?.kcal ?? null, partial: d.entries > 0 && !isComplete(d, today) })),
    bucket,
  );
  const stats = nutritionStats(days, today);

  return (
    <div className="space-y-3" data-testid="nutrition-section">
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Average a day" value={stats ? `${formatKcal(stats.kcal.actual)} kcal` : "—"} sub={stats ? `over ${stats.days} complete ${stats.days === 1 ? "day" : "days"}` : "no complete days yet"} testId="kcal-average" />
        <Stat
          label="Against target"
          value={stats?.kcal.target ? `${stats.kcal.actual >= stats.kcal.target ? "+" : "−"}${formatKcal(Math.abs(stats.kcal.actual - stats.kcal.target))}` : "—"}
          sub={stats?.kcal.target ? `kcal a day vs ${formatKcal(stats.kcal.target)}` : "no target yet"}
          testId="kcal-vs-target"
        />
      </div>

      <section aria-label="Calories chart" className="rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline">
        <BarChart
          bars={bars}
          bucket={bucket}
          dayCount={n}
          color="var(--color-kcal)"
          targetName="Target"
          unit="kcal"
          title={bucket === "day" ? "Calories per day" : `Average calories per day, by ${bucket}`}
          testId="kcal-chart"
          summary={
            <p className="text-[13px] text-label-2">
              {bucket === "day" ? "Calories per day" : `Average per day, each ${bucket}`}
              <span className="block text-label-3">Lighter bars: days still being logged. Tap a bar to read it.</span>
            </p>
          }
        />
      </section>

      {stats && (
        <section aria-label="Average macros" className="space-y-3 rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline">
          <h3 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-label-2">Average macros a day</h3>
          {MACROS.map((m) => {
            const a = stats[m.key];
            const pct = a.target ? Math.min(100, (a.actual / a.target) * 100) : 0;
            return (
              <div key={m.key}>
                <div className="flex items-baseline justify-between text-[15px]">
                  <span className="flex items-center gap-2">
                    <span className="inline-block size-2 rounded-full" style={{ background: m.color }} aria-hidden />
                    {m.label} <Jp>{m.jp}</Jp>
                  </span>
                  <span className="tabular" data-testid={`avg-${m.key}`}>
                    <b>{Math.round(a.actual)} g</b>
                    {a.target != null && <span className="text-label-3"> / {Math.round(a.target)}</span>}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ background: `color-mix(in srgb, ${m.color} 18%, transparent)` }}>
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: m.color }} />
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
