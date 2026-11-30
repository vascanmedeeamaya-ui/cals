/**
 * Adaptive maintenance ("TDEE"): what my body actually burns, worked out from what I
 * ate and how my weight trend moved. Pure and unit-tested (tdee.test.ts).
 *
 *   TDEE ≈ average daily intake (complete days) − (trend change in kg × 7,700 ÷ days)
 *
 * It's only a suggestion: the app shows it on Mondays and never applies it by itself.
 */
import { dayCount, trendOn, weightTrend, type WeightPoint } from "./body";
import { addDays } from "./dates";
import { KCAL_FLOOR, KCAL_PER_KG, type Sex } from "./targets";

export const TDEE_CONFIG = {
  /** Days looked at, ending yesterday. */
  windowDays: 28,
  /** Minimum before any suggestion. */
  minHistoryDays: 14,
  minCompleteDays: 10,
  minWeighIns: 6,
  /** With fewer complete days than this, the estimate leans on the formula. */
  fullTrustDays: 21,
  /** How far a new estimate may move from last week's. */
  maxWeeklyChange: 150,
};

export interface TdeeInput {
  today: string;
  /** Intake per day (any range covering the window); complete = counts as fully logged. */
  days: Array<{ date: string; kcal: number; complete: boolean }>;
  /** The first day anything was logged. */
  firstLogDate: string | null;
  weighIns: WeightPoint[];
  /** What the Mifflin-St Jeor formula says. */
  formulaTdee: number;
  /** Last accepted estimate, for smoothing. */
  previousEstimate: number | null;
  /** My goal's rate (kg a week; negative to lose). */
  rateKgPerWeek: number;
  sex: Sex;
}

export type TdeeResult =
  | {
      status: "need-data";
      /** How many more of each are needed (0 = enough). */
      need: { days: number; completeDays: number; weighIns: number };
    }
  | {
      status: "ok";
      /** From the data alone, before blending and smoothing. */
      rawTdee: number;
      /** The estimate to show (blended with the formula while data is thin, and smoothed). */
      estimate: number;
      formulaTdee: number;
      suggestedKcal: number;
      completeDays: number;
      weighIns: number;
      /** Trend change per week over the window (kg). */
      weeklyChangeKg: number;
      floored: boolean;
      warnings: string[];
    };

const round10 = (n: number) => Math.round(n / 10) * 10;

export function estimateTdee(input: TdeeInput): TdeeResult {
  const c = TDEE_CONFIG;
  const to = addDays(input.today, -1);
  const from = addDays(input.today, -c.windowDays);

  const historyDays = input.firstLogDate && input.firstLogDate <= to ? dayCount(input.firstLogDate, to) : 0;
  const complete = input.days.filter((d) => d.date >= from && d.date <= to && d.complete && d.kcal > 0);
  const series = weightTrend(input.weighIns);
  const windowWeighIns = series.filter((p) => p.date >= from && p.date <= to);

  const need = {
    days: Math.max(0, c.minHistoryDays - historyDays),
    completeDays: Math.max(0, c.minCompleteDays - complete.length),
    weighIns: Math.max(0, c.minWeighIns - windowWeighIns.length),
  };
  const first = windowWeighIns[0];
  const last = windowWeighIns.at(-1);
  const span = first && last ? dayCount(first.date, last.date) - 1 : 0;
  if (need.days || need.completeDays || need.weighIns || !first || !last || span < 7) {
    // Weigh-ins bunched into a few days can't show a trend: ask for more of them.
    return { status: "need-data", need: { ...need, weighIns: Math.max(need.weighIns, span < 7 ? 1 : 0) } };
  }

  const avgIntake = complete.reduce((s, d) => s + d.kcal, 0) / complete.length;
  const change = (trendOn(series, last.date) ?? last.trend) - (trendOn(series, first.date) ?? first.trend);
  const rawTdee = avgIntake - (change * KCAL_PER_KG) / span;

  // Lean on the formula while the data is thin, then trust the data.
  const trust = Math.min(1, complete.length / c.fullTrustDays);
  let estimate = trust * rawTdee + (1 - trust) * input.formulaTdee;
  // Move at most ±150 kcal a week, so one odd week can't swing the target.
  if (input.previousEstimate != null) {
    estimate = input.previousEstimate + Math.max(-c.maxWeeklyChange, Math.min(c.maxWeeklyChange, estimate - input.previousEstimate));
  }
  estimate = round10(Math.min(6000, Math.max(1000, estimate)));

  const raw = round10(estimate + (input.rateKgPerWeek * KCAL_PER_KG) / 7);
  const floor = KCAL_FLOOR[input.sex];
  const suggestedKcal = Math.max(raw, floor);
  const weeklyChangeKg = (change / span) * 7;
  const warnings: string[] = [];
  if (suggestedKcal > raw) warnings.push(`We kept the suggestion at ${floor.toLocaleString("en")} kcal, the lowest we recommend.`);
  if (weeklyChangeKg < -0.01 * last.trend) {
    warnings.push(`You're losing about ${Math.abs(weeklyChangeKg).toFixed(1)} kg a week, more than 1% of your weight. Eating a little more would be kinder.`);
  }

  return {
    status: "ok",
    rawTdee: Math.round(rawTdee),
    estimate,
    formulaTdee: round10(input.formulaTdee),
    suggestedKcal,
    completeDays: complete.length,
    weighIns: windowWeighIns.length,
    weeklyChangeKg,
    floored: suggestedKcal > raw,
    warnings,
  };
}
