"use client";

import { ChevronDown, Scale, TriangleAlert } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Jp } from "@/components/ui/Jp";
import { useToast } from "@/components/ui/Toast";
import { trendOn, weightTrend } from "@/lib/body";
import { useAiActions, useCheckIns } from "@/lib/data/ai";
import { useWeighIns } from "@/lib/data/body-hooks";
import { useDailyTotals, useDayStatuses, useGoalActions, useGoals, useProfile } from "@/lib/data/goal-hooks";
import { goalFor } from "@/lib/data/goals";
import { addDays } from "@/lib/dates";
import { formatKcal } from "@/lib/food/nutrition";
import { isComplete, weekStartOf } from "@/lib/score";
import { ageOn, macroSplit, planTargets } from "@/lib/targets";
import { estimateTdee, TDEE_CONFIG, type TdeeResult } from "@/lib/tdee";

const DISMISS_KEY = (week: string) => `karori.checkin.${week}`;
const noop = () => () => {};

/**
 * The weekly check-in: what my maintenance really looks like from my logs and weight
 * trend, and a suggested target. Never applied without my tap.
 */
export function CheckInCard({ today }: { today: string }) {
  const week = weekStartOf(today);
  const from = addDays(today, -(TDEE_CONFIG.windowDays + 7));
  const totals = useDailyTotals(from, addDays(today, -1));
  const statuses = useDayStatuses(from, today);
  const weighIns = useWeighIns();
  const goals = useGoals();
  const profile = useProfile();
  const checkIns = useCheckIns();
  const { saveGoal } = useGoalActions();
  const { saveCheckIn } = useAiActions();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState(false);
  const [hidden, setHidden] = useState(false);
  const dismissed = useSyncExternalStore(noop, () => localStorage.getItem(DISMISS_KEY(week)) === "1", () => true);

  const goal = goalFor(goals.data ?? [], today);
  const p = profile.data;
  const thisWeek = checkIns.data?.find((c) => c.week_start === week);
  if (hidden || !goal || !p?.sex || !p.birthdate || !p.height_cm || !p.activity_level || !totals.data || !statuses.data || !weighIns.data || !checkIns.data) return null;
  if (thisWeek && thisWeek.decision !== "pending") return null;

  const statusBy = new Map(statuses.data.map((s) => [s.log_date, s.status]));
  const days = totals.data.map((t) => ({ date: t.log_date, kcal: t.kcal, complete: isComplete({ date: t.log_date, entries: t.entries, status: statusBy.get(t.log_date) ?? null }, today) }));
  const logged = totals.data.filter((t) => t.entries > 0).map((t) => t.log_date).sort();
  const points = weighIns.data.map((w) => ({ date: w.measured_on, kg: w.weight_kg }));
  const weight = trendOn(weightTrend(points), today) ?? points.at(-1)?.kg ?? null;
  if (weight == null) return null;
  const formula = planTargets({ sex: p.sex, age: ageOn(p.birthdate, today), heightCm: p.height_cm, weightKg: weight, activity: p.activity_level }, goal.rate_kg_per_week).tdee;
  const previous = [...checkIns.data].reverse().find((c) => c.week_start < week)?.est_tdee ?? null;
  const result: TdeeResult = estimateTdee({ today, days, firstLogDate: logged[0] ?? null, weighIns: points, formulaTdee: formula, previousEstimate: previous, rateKgPerWeek: goal.rate_kg_per_week, sex: p.sex });

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY(week), "1");
    setHidden(true);
  };

  // Not enough data yet: a gentle note on Mondays only.
  if (result.status === "need-data") {
    if (dismissed || today !== week) return null;
    const parts = [
      result.need.days ? `${result.need.days} more ${result.need.days === 1 ? "day" : "days"} of history` : null,
      result.need.completeDays ? `${result.need.completeDays} more complete ${result.need.completeDays === 1 ? "day" : "days"}` : null,
      result.need.weighIns ? `${result.need.weighIns} more ${result.need.weighIns === 1 ? "weigh-in" : "weigh-ins"}` : null,
    ].filter(Boolean);
    return (
      <section className="rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline" data-testid="checkin-card">
        <h2 className="flex items-baseline gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-2">
          Weekly check-in <Jp className="normal-case">週の見直し</Jp>
        </h2>
        <p className="mt-2 text-[15px] leading-snug" data-testid="checkin-need">
          To work out your real maintenance, Karori needs {parts.join(", ")}.
        </p>
        <button type="button" onClick={dismiss} className="mt-2 h-10 rounded-full px-1 text-[15px] font-semibold text-brand">
          OK
        </button>
      </section>
    );
  }

  const r = result;
  const fits = Math.abs(r.suggestedKcal - goal.kcal) < 30;
  const decide = async (decision: "applied" | "kept") => {
    setBusy(true);
    try {
      if (decision === "applied") {
        await saveGoal({ effective_from: today, goal_type: goal.goal_type, rate_kg_per_week: goal.rate_kg_per_week, kcal: r.suggestedKcal, ...renameMacros(macroSplit(r.suggestedKcal, weight)), source: "adaptive" });
      }
      await saveCheckIn({ week_start: week, est_tdee: r.estimate, formula_tdee: r.formulaTdee, suggested_kcal: r.suggestedKcal, data_days: r.completeDays, decision });
      toast(decision === "applied" ? `New target: ${formatKcal(r.suggestedKcal)} kcal from today` : "Kept your current target");
    } catch {
      toast("Couldn't save that. Check your connection.", { tone: "error" });
      setBusy(false);
    }
  };

  return (
    <section className="rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline" data-testid="checkin-card">
      <h2 className="flex items-baseline gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-2">
        Weekly check-in <Jp className="normal-case">週の見直し</Jp>
      </h2>
      <p className="mt-2 text-[15px] leading-snug">
        From the last 4 weeks, your real maintenance looks like <b data-testid="checkin-tdee">~{formatKcal(r.estimate)} kcal</b>
        <span className="text-label-2"> (the formula said {formatKcal(r.formulaTdee)}).</span>
      </p>
      {fits ? (
        <p className="mt-2 text-[15px] leading-snug text-label-2">Your target of {formatKcal(goal.kcal)} kcal already fits. Nothing to change.</p>
      ) : (
        <p className="mt-2 text-[15px] leading-snug">
          Suggested target: <b data-testid="checkin-suggested">{formatKcal(r.suggestedKcal)} kcal</b>
          <span className="text-label-2"> (now {formatKcal(goal.kcal)}).</span>
        </p>
      )}
      {r.warnings.map((w) => (
        <p key={w} className="mt-2 flex gap-2 text-[14px] leading-snug text-warn">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> {w}
        </p>
      ))}

      <button type="button" onClick={() => setWhy((v) => !v)} aria-expanded={why} className="mt-2 flex h-9 items-center gap-1 text-[14px] text-label-2">
        How is this worked out? <ChevronDown size={15} className={why ? "rotate-180" : ""} aria-hidden />
      </button>
      {why && (
        <div className="space-y-1 rounded-2xl bg-surface-2 p-3 text-[13px] leading-snug text-label-2">
          <p>
            <Scale size={13} className="mr-1 inline" aria-hidden />
            Your weight trend moved {r.weeklyChangeKg >= 0 ? "+" : "−"}
            {Math.abs(r.weeklyChangeKg).toFixed(2)} kg a week, over {r.completeDays} complete days and {r.weighIns} weigh-ins.
          </p>
          <p>Maintenance = what you ate on complete days − the weight change × 7,700 kcal per kg. While data is thin it leans on the formula, and it moves at most 150 kcal a week.</p>
          <p>Your goal pace adds {Math.round((goal.rate_kg_per_week * 7700) / 7)} kcal a day.</p>
        </div>
      )}

      <div className="mt-3 flex gap-2">
        {fits ? (
          <button type="button" disabled={busy} onClick={() => void decide("kept")} className="h-11 flex-1 rounded-full bg-surface-2 text-[15px] font-semibold text-brand active:bg-surface-3">
            OK
          </button>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => void decide("applied")} className="h-11 flex-1 rounded-full bg-brand text-[15px] font-semibold text-on-accent active:opacity-80 disabled:opacity-50" data-testid="checkin-apply">
              Apply
            </button>
            <button type="button" disabled={busy} onClick={() => void decide("kept")} className="h-11 flex-1 rounded-full bg-surface-2 text-[15px] font-semibold text-label-2 active:bg-surface-3" data-testid="checkin-keep">
              Keep current
            </button>
          </>
        )}
      </div>
    </section>
  );
}

function renameMacros(m: { protein: number; carbs: number; fat: number }) {
  return { protein_g: m.protein, carbs_g: m.carbs, fat_g: m.fat };
}
