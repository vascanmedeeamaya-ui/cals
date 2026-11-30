"use client";

import { ArrowLeft, Check, X } from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { useScrollLock } from "@/components/hooks/useScrollLock";
import { overlayStyle, useVisualViewport } from "@/components/hooks/useVisualViewport";
import { EnsoRing } from "@/components/ui/EnsoRing";
import { Field, FormError, PrimaryButton } from "@/components/ui/Form";
import { Jp } from "@/components/ui/Jp";
import { useGoalActions } from "@/lib/data/goal-hooks";
import type { Goal, Profile } from "@/lib/data/goals";
import { countryList, guessCountry } from "@/lib/countries";
import { cn } from "@/lib/cn";
import { formatKcal } from "@/lib/food/nutrition";
import { ACTIVITY, GOALS, ageOn, kcalOfMacros, planTargets, planWarnings, type ActivityLevel, type GoalType, type Sex, type Targets } from "@/lib/targets";

type Step = "welcome" | "sex" | "birthdate" | "body" | "activity" | "goal" | "country" | "results";

export interface OnboardingInitial {
  profile: Profile | null;
  weightKg: number | null;
  goal: Goal | null;
}

const num = (t: string) => {
  const v = Number.parseFloat(t.replace(",", "."));
  return Number.isFinite(v) ? v : null;
};

/**
 * The short setup that turns my details into daily targets. Shown once at the start,
 * and again from Me → "Update goals & profile" (then everything is pre-filled).
 */
export function Onboarding({ today, initial, onDone, onClose }: { today: string; initial?: OnboardingInitial; onDone: () => void; onClose?: () => void }) {
  const editing = !!onClose;
  const viewport = useVisualViewport();
  useScrollLock(true);
  const { saveOnboarding } = useGoalActions();
  const countries = useMemo(() => countryList(), []);

  const p = initial?.profile;
  const steps: Step[] = editing ? ["sex", "birthdate", "body", "activity", "goal", "country", "results"] : ["welcome", "sex", "birthdate", "body", "activity", "goal", "country", "results"];
  const [index, setIndex] = useState(0);
  const step = steps[index];

  const [sex, setSex] = useState<Sex | null>(p?.sex ?? null);
  const [birthdate, setBirthdate] = useState(p?.birthdate ?? "");
  const [height, setHeight] = useState(p?.height_cm ? String(p.height_cm) : "");
  const [weight, setWeight] = useState(initial?.weightKg ? String(initial.weightKg) : "");
  const [activity, setActivity] = useState<ActivityLevel | null>(p?.activity_level ?? null);
  const [goalType, setGoalType] = useState<GoalType>(initial?.goal?.goal_type ?? "cut");
  const [rate, setRate] = useState<number>(initial?.goal?.rate_kg_per_week ?? GOALS.cut.defaultRate);
  const [country, setCountry] = useState(p?.country_code ?? guessCountry() ?? "");
  const [custom, setCustom] = useState<Record<keyof Targets, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const age = birthdate ? ageOn(birthdate, today) : null;
  const heightCm = num(height);
  const weightKg = num(weight);
  const plan = sex && age != null && heightCm && weightKg && activity ? planTargets({ sex, age, heightCm, weightKg, activity }, rate) : null;

  /** Checks the current step; returns an error message or null. */
  function validate(): string | null {
    if (step === "sex" && !sex) return "Choose one to continue.";
    if (step === "birthdate") {
      if (!birthdate || age == null) return "Enter your date of birth.";
      if (age < 13 || age > 100) return "Karori's formulas are made for ages 13 to 100.";
    }
    if (step === "body") {
      if (!heightCm || heightCm < 100 || heightCm > 250) return "Enter your height in centimetres (100–250).";
      if (!weightKg || weightKg < 30 || weightKg > 300) return "Enter your weight in kilograms (30–300).";
    }
    if (step === "activity" && !activity) return "Choose the one closest to a normal week.";
    return null;
  }

  const next = () => {
    const problem = validate();
    setError(problem);
    if (!problem) setIndex((i) => Math.min(i + 1, steps.length - 1));
  };
  const back = () => {
    setError(null);
    setIndex((i) => Math.max(i - 1, 0));
  };

  const finalTargets = (): Targets | null => {
    if (!plan) return null;
    if (!custom) return plan.targets;
    const t = { kcal: num(custom.kcal), protein: num(custom.protein), carbs: num(custom.carbs), fat: num(custom.fat) };
    if (Object.values(t).some((v) => v == null || v < 0)) return null;
    return { kcal: Math.round(t.kcal!), protein: Math.round(t.protein!), carbs: Math.round(t.carbs!), fat: Math.round(t.fat!) };
  };

  const save = async () => {
    const targets = finalTargets();
    if (!plan || !sex || !activity || !weightKg || !heightCm || !targets) return setError("Check the numbers: they need to be whole numbers, 0 or more.");
    if (targets.kcal < 800 || targets.kcal > 6000) return setError("Daily calories need to be between 800 and 6,000.");
    setBusy(true);
    setError(null);
    try {
      await saveOnboarding({
        profile: { sex, birthdate, height_cm: heightCm, activity_level: activity, country_code: country || null, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
        weightKg,
        today,
        goal: {
          effective_from: today,
          goal_type: goalType,
          rate_kg_per_week: rate,
          kcal: targets.kcal,
          protein_g: targets.protein,
          carbs_g: targets.carbs,
          fat_g: targets.fat,
          source: custom ? "manual" : "formula",
        },
      });
      onDone();
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      setError(/relation|does not exist|schema cache/i.test(message) ? "Your database needs the stage 2 update first (SETUP.md, step 6)." : "Couldn't save. Check your connection and try again.");
      setBusy(false);
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col bg-bg"
      style={overlayStyle(viewport)}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      role="dialog"
      aria-label={editing ? "Update goals and profile" : "Set up your targets"}
      data-testid="onboarding"
    >
      <header className="flex items-center gap-2 px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        {index > 0 ? (
          <button type="button" onClick={back} aria-label="Back" className="grid size-10 place-items-center rounded-full bg-surface text-label-2">
            <ArrowLeft size={20} />
          </button>
        ) : (
          <span className="size-10" />
        )}
        <div className="flex flex-1 justify-center gap-1.5" aria-hidden>
          {steps.map((s, i) => (
            <span key={s} className={cn("h-1.5 rounded-full transition-all", i === index ? "w-6 bg-brand" : i < index ? "w-1.5 bg-brand/60" : "w-1.5 bg-surface-3")} />
          ))}
        </div>
        {onClose ? (
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-10 place-items-center rounded-full bg-surface text-label-2">
            <X size={20} />
          </button>
        ) : (
          <span className="size-10" />
        )}
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 pt-4">
        <div className="mx-auto max-w-sm">
          {step === "welcome" && (
            <div className="flex flex-col items-center pt-6 text-center">
              <EnsoRing progress={1} size={120} width={13} color="var(--color-kcal)" trackOpacity={0} label="" />
              <h1 className="mt-6 font-serif text-[30px] font-semibold leading-tight">Let&apos;s set your daily targets</h1>
              <Jp className="mt-2">目標を決めましょう</Jp>
              <p className="mt-4 text-[16px] leading-relaxed text-label-2">
                A few quick questions, about a minute. Karori works out your calories, protein, carbs and fat from them. You can change any number after.
              </p>
            </div>
          )}

          {step === "sex" && (
            <Question title="Sex" jp="性別" hint="Used in the calorie formula, which differs slightly for women and men.">
              <Choices value={sex} onChange={(v) => setSex(v as Sex)} options={[{ id: "female", label: "Female" }, { id: "male", label: "Male" }]} />
            </Question>
          )}

          {step === "birthdate" && (
            <Question title="Date of birth" jp="生年月日" hint="Your age changes how much energy your body uses.">
              <Field label="Date of birth" id="ob-birthdate" type="date" max={today} value={birthdate} onChange={(e) => setBirthdate(e.target.value)} />
              {age != null && age > 0 && <p className="mt-3 px-1 text-[15px] text-label-2">You&apos;re {age}.</p>}
            </Question>
          )}

          {step === "body" && (
            <Question title="Height and weight" jp="身長・体重" hint="Today's weight is saved as your first weigh-in.">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Height (cm)" id="ob-height" inputMode="decimal" placeholder="e.g. 168" value={height} onChange={(e) => setHeight(e.target.value)} />
                <Field label="Weight (kg)" id="ob-weight" inputMode="decimal" placeholder="e.g. 62.5" value={weight} onChange={(e) => setWeight(e.target.value)} />
              </div>
            </Question>
          )}

          {step === "activity" && (
            <Question title="How active is a normal week?" jp="活動量" hint="Count your job and exercise. Don't count steps you'll log later.">
              <Choices
                value={activity}
                onChange={(v) => setActivity(v as ActivityLevel)}
                options={(Object.keys(ACTIVITY) as ActivityLevel[]).map((id) => ({ id, label: ACTIVITY[id].label, detail: ACTIVITY[id].detail }))}
              />
            </Question>
          )}

          {step === "goal" && (
            <Question title="Your goal right now" jp="目標" hint="You can switch goals anytime; the weekly score adapts.">
              <Choices
                value={goalType}
                onChange={(v) => {
                  const g = v as GoalType;
                  setGoalType(g);
                  setRate(GOALS[g].defaultRate);
                }}
                options={(Object.keys(GOALS) as GoalType[]).map((id) => ({ id, label: GOALS[id].label, jpLabel: GOALS[id].jp }))}
              />
              {GOALS[goalType].rates.length > 1 && (
                <div className="mt-5">
                  <p className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-label-2">How fast</p>
                  <div role="radiogroup" aria-label="How fast" className="flex gap-2">
                    {GOALS[goalType].rates.map((r) => (
                      <button
                        key={r}
                        type="button"
                        role="radio"
                        aria-checked={r === rate}
                        onClick={() => setRate(r)}
                        className={cn("h-12 flex-1 rounded-2xl text-[15px]", r === rate ? "bg-brand font-semibold text-on-accent" : "bg-surface text-label-2 ring-1 ring-hairline")}
                      >
                        {r > 0 ? "+" : "−"}
                        {Math.abs(r)} kg/week
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 px-1 text-[13px] text-label-3">{goalType === "cut" ? "0.5 kg a week is a steady, sustainable pace." : "Slow gains keep it mostly muscle."}</p>
                </div>
              )}
            </Question>
          )}

          {step === "country" && (
            <Question title="Where do you shop?" jp="国" hint="Products sold in your country show up first when you search.">
              <label htmlFor="ob-country" className="block px-1 text-[13px] font-semibold uppercase tracking-wide text-label-2">
                Country
              </label>
              <select
                id="ob-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="mt-2 h-13 w-full rounded-2xl bg-surface px-4 text-[17px] text-label outline-none ring-1 ring-hairline focus:ring-2 focus:ring-brand"
              >
                <option value="">Choose…</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Question>
          )}

          {step === "results" && plan && sex && activity && (
            <div data-testid="onboarding-results">
              <h1 className="font-serif text-[28px] font-semibold leading-tight">Your daily targets</h1>
              <Jp className="mt-1 block">一日の目標</Jp>

              <div className="mt-5 rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-hairline">
                {custom ? (
                  <div className="space-y-3">
                    <Field label="Calories (kcal)" id="ob-kcal" inputMode="numeric" value={custom.kcal} onChange={(e) => setCustom({ ...custom, kcal: e.target.value })} />
                    <div className="grid grid-cols-3 gap-2">
                      <Field label="Protein g" id="ob-protein" inputMode="numeric" value={custom.protein} onChange={(e) => setCustom({ ...custom, protein: e.target.value })} />
                      <Field label="Carbs g" id="ob-carbs" inputMode="numeric" value={custom.carbs} onChange={(e) => setCustom({ ...custom, carbs: e.target.value })} />
                      <Field label="Fat g" id="ob-fat" inputMode="numeric" value={custom.fat} onChange={(e) => setCustom({ ...custom, fat: e.target.value })} />
                    </div>
                    {(() => {
                      const t = finalTargets();
                      if (!t) return null;
                      const fromMacros = kcalOfMacros(t);
                      return Math.abs(fromMacros - t.kcal) > 50 ? (
                        <p className="text-[13px] text-warn">Your macros add up to {formatKcal(fromMacros)} kcal, not {formatKcal(t.kcal)}. That&apos;s allowed, just so you know.</p>
                      ) : null;
                    })()}
                    <button type="button" onClick={() => setCustom(null)} className="text-[14px] text-brand">
                      Use the suggested numbers
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-baseline gap-2">
                      <span className="tabular font-serif text-[44px] font-semibold leading-none" data-testid="ob-kcal-value">
                        {formatKcal(plan.targets.kcal)}
                      </span>
                      <span className="text-[13px] uppercase tracking-[0.16em] text-label-2">kcal a day</span>
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-2 text-[15px]">
                      {(
                        [
                          ["Protein", plan.targets.protein, "var(--color-protein)"],
                          ["Carbs", plan.targets.carbs, "var(--color-carbs)"],
                          ["Fat", plan.targets.fat, "var(--color-fat)"],
                        ] as const
                      ).map(([label, value, color]) => (
                        <div key={label}>
                          <p className="text-[13px]" style={{ color }}>
                            {label}
                          </p>
                          <p className="tabular text-[19px] font-semibold">{value} g</p>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCustom({ kcal: String(plan.targets.kcal), protein: String(plan.targets.protein), carbs: String(plan.targets.carbs), fat: String(plan.targets.fat) })}
                      className="mt-4 text-[14px] text-brand"
                    >
                      Adjust the numbers
                    </button>
                  </>
                )}
              </div>

              {planWarnings(plan, sex).map((w) => (
                <p key={w} className="mt-3 rounded-2xl bg-warn-bg p-3 text-[14px] leading-snug text-warn ring-1 ring-warn/20">
                  {w}
                </p>
              ))}

              <section className="mt-5 rounded-[var(--radius-card)] bg-surface p-5 text-[15px] leading-relaxed ring-1 ring-hairline" aria-label="How we got your numbers">
                <h2 className="font-serif text-[18px] font-medium">
                  How we got this <Jp className="ml-1">計算</Jp>
                </h2>
                <ol className="mt-3 space-y-2 text-label-2">
                  <li>
                    <b className="text-label">{formatKcal(plan.bmr)} kcal</b>: what your body uses at rest (the Mifflin-St Jeor formula, from your sex, age {age}, {heightCm} cm and {weightKg} kg).
                  </li>
                  <li>
                    × {ACTIVITY[activity].factor} for &ldquo;{ACTIVITY[activity].label.toLowerCase()}&rdquo; = <b className="text-label">{formatKcal(plan.tdee)} kcal</b> a day to keep your weight.
                  </li>
                  {rate !== 0 && (
                    <li>
                      {plan.adjustment < 0 ? "−" : "+"} {formatKcal(Math.abs(plan.adjustment))} kcal a day to {rate < 0 ? "lose" : "gain"} {Math.abs(rate)} kg a week (1 kg ≈ 7,700 kcal).
                    </li>
                  )}
                  <li>
                    Protein: 2 g per kg of body weight. Fat: about 27% of calories. Carbs: the rest.
                  </li>
                </ol>
                <p className="mt-3 text-[13px] text-label-3">It&apos;s a starting point. Bodies differ, so later Karori can fine-tune it from your real weight trend.</p>
              </section>
            </div>
          )}

          <div className="mt-6">
            <FormError error={error} />
          </div>
        </div>
      </main>

      <footer className="px-6 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-2">
        <div className="mx-auto max-w-sm">
          {step === "results" ? (
            <PrimaryButton type="button" disabled={busy} onClick={save}>
              <Check size={19} aria-hidden /> {busy ? "Saving…" : editing ? "Save" : "Start using Karori"}
            </PrimaryButton>
          ) : (
            <PrimaryButton type="button" onClick={next}>
              {step === "welcome" ? "Let's go" : "Next"}
            </PrimaryButton>
          )}
        </div>
      </footer>
    </motion.div>
  );
}

function Question({ title, jp, hint, children }: { title: string; jp: string; hint: string; children: ReactNode }) {
  return (
    <div>
      <h1 className="font-serif text-[28px] font-semibold leading-tight">{title}</h1>
      <Jp className="mt-1 block">{jp}</Jp>
      <p className="mt-2 text-[15px] leading-snug text-label-2">{hint}</p>
      <div className="mt-6">{children}</div>
    </div>
  );
}

function Choices({ value, onChange, options }: { value: string | null; onChange: (id: string) => void; options: Array<{ id: string; label: string; detail?: string; jpLabel?: string }> }) {
  return (
    <div role="radiogroup" className="space-y-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          onClick={() => onChange(o.id)}
          className={cn(
            "flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left ring-1 transition-colors",
            o.id === value ? "bg-brand/15 ring-brand" : "bg-surface ring-hairline",
          )}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[17px]">
              {o.label}
              {o.jpLabel && <Jp className="ml-2">{o.jpLabel}</Jp>}
            </span>
            {o.detail && <span className="block text-[14px] text-label-2">{o.detail}</span>}
          </span>
          <span className={cn("grid size-6 place-items-center rounded-full ring-1", o.id === value ? "bg-brand text-on-accent ring-brand" : "ring-label-3")} aria-hidden>
            {o.id === value && <Check size={15} strokeWidth={3} />}
          </span>
        </button>
      ))}
    </div>
  );
}
