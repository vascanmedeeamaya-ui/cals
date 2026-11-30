/**
 * Daily calorie and macro targets.
 *
 *   BMR  (energy at rest)   = Mifflin-St Jeor: 10 × kg + 6.25 × cm − 5 × age + 5 (men) / − 161 (women)
 *   TDEE (energy per day)   = BMR × activity factor
 *   Target                  = TDEE + goal adjustment (1 kg of body weight ≈ 7,700 kcal)
 *   Protein 2.0 g per kg · fat ~27% of calories (at least 0.6 g per kg) · carbs = the rest
 *
 * Everything here is a starting point: I can override any number.
 */

export type Sex = "female" | "male";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type GoalType = "cut" | "maintain" | "bulk";

export const ACTIVITY: Record<ActivityLevel, { factor: number; label: string; detail: string }> = {
  sedentary: { factor: 1.2, label: "Mostly sitting", detail: "Desk job, little or no exercise" },
  light: { factor: 1.375, label: "Lightly active", detail: "Exercise 1–3 days a week" },
  moderate: { factor: 1.55, label: "Moderately active", detail: "Exercise 3–5 days a week" },
  active: { factor: 1.725, label: "Very active", detail: "Hard exercise 6–7 days a week" },
  very_active: { factor: 1.9, label: "Athlete", detail: "Physical job plus daily training" },
};

export const GOALS: Record<GoalType, { label: string; jp: string; rates: number[]; defaultRate: number }> = {
  cut: { label: "Lose fat", jp: "減量", rates: [-0.25, -0.5, -0.75], defaultRate: -0.5 },
  maintain: { label: "Maintain", jp: "維持", rates: [0], defaultRate: 0 },
  bulk: { label: "Build muscle", jp: "増量", rates: [0.25, 0.5], defaultRate: 0.25 },
};

export const KCAL_PER_KG = 7700;
/** Never suggest less than this per day. */
export const KCAL_FLOOR: Record<Sex, number> = { female: 1200, male: 1500 };

export interface ProfileInput {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
}

export interface Targets {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface TargetPlan {
  bmr: number;
  tdee: number;
  /** Daily kcal change for the chosen rate (negative for losing). */
  adjustment: number;
  targets: Targets;
  /** True when the safety floor raised the target. */
  floored: boolean;
  /** Weekly change as a share of body weight (0.005 = 0.5%). */
  weeklyChangePct: number;
}

/** Whole years between a birthdate and a day (both "YYYY-MM-DD"). */
export function ageOn(birthdate: string, today: string): number {
  const [by, bm, bd] = birthdate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

export function bmr({ sex, age, heightCm, weightKg }: Pick<ProfileInput, "sex" | "age" | "heightCm" | "weightKg">): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);
}

const round = (n: number, step: number) => Math.round(n / step) * step;

/** Splits calories into protein, fat and carbs (grams, whole numbers). */
export function macroSplit(kcal: number, weightKg: number): Omit<Targets, "kcal"> {
  const protein = Math.min(Math.round(2.0 * weightKg), 250);
  let fat = Math.round(Math.max(0.6 * weightKg, (kcal * 0.27) / 9));
  let carbs = (kcal - protein * 4 - fat * 9) / 4;
  if (carbs < 0) {
    // Very low targets: lower fat to its minimum first, then carbs bottom out at 0.
    fat = Math.round(0.6 * weightKg);
    carbs = Math.max(0, (kcal - protein * 4 - fat * 9) / 4);
  }
  return { protein, fat, carbs: Math.round(carbs) };
}

export function planTargets(profile: ProfileInput, rateKgPerWeek: number): TargetPlan {
  const base = bmr(profile);
  const tdee = base * ACTIVITY[profile.activity].factor;
  const adjustment = (rateKgPerWeek * KCAL_PER_KG) / 7;
  const raw = round(tdee + adjustment, 10);
  const floor = KCAL_FLOOR[profile.sex];
  const kcal = Math.max(raw, floor);
  return {
    bmr: Math.round(base),
    tdee: Math.round(tdee),
    adjustment: Math.round(adjustment),
    targets: { kcal, ...macroSplit(kcal, profile.weightKg) },
    floored: kcal > raw,
    weeklyChangePct: rateKgPerWeek / profile.weightKg,
  };
}

/** kcal from macros, to check that typed-in numbers add up. */
export function kcalOfMacros(t: Omit<Targets, "kcal">): number {
  return t.protein * 4 + t.carbs * 4 + t.fat * 9;
}

/** Friendly warnings about a plan (empty when all is well). */
export function planWarnings(plan: TargetPlan, sex: Sex): string[] {
  const warnings: string[] = [];
  if (plan.floored) {
    warnings.push(`We kept your target at ${KCAL_FLOOR[sex].toLocaleString("en")} kcal, the lowest we suggest. A slower rate is kinder to your body.`);
  }
  if (plan.weeklyChangePct < -0.01) {
    warnings.push("Losing more than 1% of your body weight a week is fast. Consider a slower rate.");
  }
  return warnings;
}
