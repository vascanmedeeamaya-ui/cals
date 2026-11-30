/**
 * The weekly score (Monday → Sunday), out of 100:
 *
 *   Calories     60  how close the week's total is to the week's budget (sum of daily targets),
 *                    over the days that count. What "close" means depends on the goal:
 *                    losing fat is happy a bit under, building muscle a bit over.
 *   Protein      25  average share of the protein target reached (95% counts as hit)
 *   Consistency  15  how many days were fully logged
 *
 * A day counts when it's complete: I marked it complete, or it's in the past, has food
 * logged and I didn't mark it incomplete. Today only counts once I mark it complete.
 * All thresholds live in SCORE_CONFIG so they're easy to tune.
 */
import { addDays, fromIsoDate } from "./dates";
import type { GoalType } from "./targets";

export type DayStatus = "complete" | "incomplete";

export interface DayTarget {
  kcal: number;
  protein: number;
  goalType: GoalType;
}

export interface DayInput {
  date: string;
  kcal: number;
  protein: number;
  entries: number;
  status: DayStatus | null;
  target: DayTarget | null;
}

interface Band {
  /** Full points between these deviations (−0.10 = 10% under budget). */
  fullFrom: number;
  fullTo: number;
  /** Zero points at (or beyond) these deviations; straight line in between. */
  zeroBelow: number;
  zeroAbove: number;
}

export const SCORE_CONFIG = {
  points: { calories: 60, protein: 25, consistency: 15 },
  bands: {
    cut: { fullFrom: -0.1, fullTo: 0.02, zeroBelow: -0.35, zeroAbove: 0.15 },
    maintain: { fullFrom: -0.05, fullTo: 0.05, zeroBelow: -0.2, zeroAbove: 0.2 },
    bulk: { fullFrom: -0.02, fullTo: 0.08, zeroBelow: -0.15, zeroAbove: 0.3 },
  } satisfies Record<GoalType, Band>,
  proteinFullAt: 0.95,
  onTargetTolerance: 0.1,
  grades: [
    [97, "A+"],
    [93, "A"],
    [90, "A−"],
    [87, "B+"],
    [83, "B"],
    [80, "B−"],
    [77, "C+"],
    [73, "C"],
    [70, "C−"],
    [60, "D"],
    [0, "F"],
  ] as Array<[number, string]>,
};

export type ScoreConfig = typeof SCORE_CONFIG;

/** 1 inside the full-points band, falling in a straight line to 0 at the edges. */
export function bandFactor(deviation: number, band: Band): number {
  if (deviation >= band.fullFrom && deviation <= band.fullTo) return 1;
  if (deviation < band.fullFrom) return Math.max(0, (deviation - band.zeroBelow) / (band.fullFrom - band.zeroBelow));
  return Math.max(0, (band.zeroAbove - deviation) / (band.zeroAbove - band.fullTo));
}

export function gradeFor(score: number, config: ScoreConfig = SCORE_CONFIG): string {
  return config.grades.find(([min]) => score >= min)![1];
}

/** Monday of the week containing `date`. */
export function weekStartOf(date: string): string {
  const day = fromIsoDate(date).getDay(); // 0 = Sunday
  return addDays(date, -((day + 6) % 7));
}

export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

/** Complete = marked complete, or a past day with food that wasn't marked incomplete. */
export function isComplete(day: Pick<DayInput, "date" | "entries" | "status">, today: string): boolean {
  if (day.status === "complete") return day.date <= today;
  if (day.status === "incomplete") return false;
  return day.date < today && day.entries > 0;
}

/** A day counts toward the score when it's complete and has a target. */
export function isCounted(day: DayInput, today: string): boolean {
  return day.target != null && isComplete(day, today);
}

function proteinShare(day: DayInput, config: ScoreConfig): number {
  if (!day.target || day.target.protein <= 0) return 1;
  const ratio = day.protein / day.target.protein;
  return ratio >= config.proteinFullAt ? 1 : Math.max(0, Math.min(1, ratio));
}

export interface ScoredDay extends DayInput {
  /** The day is over (or I said I'm done logging it), so its total is final. */
  ended: boolean;
  counted: boolean;
  /** Within ±10% of the day's calorie target. */
  onTarget: boolean;
  proteinHit: boolean;
  /** Calories in the goal's full-points band and protein hit. */
  perfect: boolean;
}

export interface WeekScore {
  weekStart: string;
  weekEnd: string;
  /** The week is over (today is after Sunday). */
  finished: boolean;
  goalType: GoalType | null;
  countedDays: number;
  /** Days so far that could have counted (7 once the week is over). */
  elapsedDays: number;
  budget: number;
  actual: number;
  /** (actual − budget) / budget over counted days. */
  deviation: number | null;
  parts: { calories: number; protein: number; consistency: number };
  score: number | null;
  grade: string | null;
  onTargetDays: number;
  perfectDays: number;
  /** The counted day closest to its calorie target. */
  bestDay: ScoredDay | null;
  days: ScoredDay[];
}

/** The goal type active for most of the week's days (on a tie, the later one). */
function weekGoalType(days: DayInput[]): GoalType | null {
  const counts = new Map<GoalType, { n: number; last: number }>();
  days.forEach((d, i) => {
    if (!d.target) return;
    const c = counts.get(d.target.goalType) ?? { n: 0, last: -1 };
    counts.set(d.target.goalType, { n: c.n + 1, last: i });
  });
  let best: GoalType | null = null;
  let bestC = { n: 0, last: -1 };
  for (const [type, c] of counts) {
    if (c.n > bestC.n || (c.n === bestC.n && c.last > bestC.last)) {
      best = type;
      bestC = c;
    }
  }
  return best;
}

/** Scores one Monday→Sunday week. `days` are that week's 7 days, Monday first. */
export function scoreWeek(days: DayInput[], today: string, config: ScoreConfig = SCORE_CONFIG): WeekScore {
  const weekStart = days[0].date;
  const weekEnd = days[days.length - 1].date;
  const finished = today > weekEnd;
  const goalType = weekGoalType(days);

  const scored: ScoredDay[] = days.map((d) => {
    const counted = isCounted(d, today);
    const dayDev = d.target && d.target.kcal > 0 ? (d.kcal - d.target.kcal) / d.target.kcal : null;
    const proteinHit = !!d.target && proteinShare(d, config) === 1;
    const inBand = dayDev != null && d.target != null && bandFactor(dayDev, config.bands[d.target.goalType]) === 1;
    return {
      ...d,
      ended: d.date < today || (d.date === today && d.status === "complete"),
      counted,
      onTarget: counted && dayDev != null && Math.abs(dayDev) <= config.onTargetTolerance,
      proteinHit: counted && proteinHit,
      perfect: counted && inBand && proteinHit,
    };
  });

  const counted = scored.filter((d) => d.counted);
  const elapsedDays = finished ? days.length : days.filter((d) => d.date < today).length + (counted.some((d) => d.date === today) ? 1 : 0);
  const budget = counted.reduce((t, d) => t + d.target!.kcal, 0);
  const actual = counted.reduce((t, d) => t + d.kcal, 0);
  const deviation = budget > 0 ? (actual - budget) / budget : null;

  const parts = { calories: 0, protein: 0, consistency: 0 };
  let score: number | null = null;
  if (counted.length > 0 && goalType && deviation != null) {
    parts.calories = config.points.calories * bandFactor(deviation, config.bands[goalType]);
    parts.protein = (config.points.protein * counted.reduce((t, d) => t + proteinShare(d, config), 0)) / counted.length;
    parts.consistency = config.points.consistency * (elapsedDays > 0 ? counted.length / elapsedDays : 1);
    score = Math.round(parts.calories + parts.protein + parts.consistency);
  }

  const bestDay = counted.reduce<ScoredDay | null>((best, d) => {
    const dist = Math.abs(d.kcal - d.target!.kcal) / d.target!.kcal;
    return !best || dist < Math.abs(best.kcal - best.target!.kcal) / best.target!.kcal ? d : best;
  }, null);

  return {
    weekStart,
    weekEnd,
    finished,
    goalType,
    countedDays: counted.length,
    elapsedDays,
    budget,
    actual,
    deviation,
    parts: { calories: Math.round(parts.calories * 10) / 10, protein: Math.round(parts.protein * 10) / 10, consistency: Math.round(parts.consistency * 10) / 10 },
    score,
    grade: score == null ? null : gradeFor(score, config),
    onTargetDays: scored.filter((d) => d.onTarget).length,
    perfectDays: scored.filter((d) => d.perfect).length,
    bestDay,
    days: scored,
  };
}

/**
 * Streaks, counting back from today (or yesterday, if today isn't complete yet):
 * logging = days in a row that count; protein = days in a row with the protein target hit.
 * `days` can be any range of days, in any order.
 */
export function streaks(days: DayInput[], today: string, config: ScoreConfig = SCORE_CONFIG): { logging: number; protein: number } {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const run = (test: (d: DayInput) => boolean) => {
    let date = today;
    const todayDay = byDate.get(today);
    if (!todayDay || !test(todayDay)) date = addDays(today, -1);
    let n = 0;
    for (;;) {
      const d = byDate.get(date);
      if (!d || !test(d)) return n;
      n++;
      date = addDays(date, -1);
    }
  };
  return {
    logging: run((d) => isCounted(d, today)),
    protein: run((d) => isCounted(d, today) && proteinShare(d, config) === 1),
  };
}
