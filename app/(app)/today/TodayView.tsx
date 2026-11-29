"use client";

import { Dumbbell, Footprints, Plus } from "lucide-react";
import { useHydrated } from "@/components/hooks/useHydrated";
import { InstallHint } from "@/components/pwa/InstallHint";
import { Card } from "@/components/ui/Card";
import { EnsoRing } from "@/components/ui/EnsoRing";
import { Jp } from "@/components/ui/Jp";
import { PageHeader } from "@/components/ui/PageHeader";

const MEALS = [
  { name: "Breakfast", jp: "朝食" },
  { name: "Lunch", jp: "昼食" },
  { name: "Dinner", jp: "夕食" },
  { name: "Snacks", jp: "間食" },
];
const MACROS = [
  { label: "Protein", jp: "たんぱく質", color: "var(--color-protein)" },
  { label: "Carbs", jp: "炭水化物", color: "var(--color-carbs)" },
  { label: "Fat", jp: "脂質", color: "var(--color-fat)" },
];

/**
 * Stage 0: the layout of the Today screen with empty values.
 * Real numbers arrive with food logging (stage 1) and targets (stage 2).
 */
export function TodayView() {
  const hydrated = useHydrated();
  // The date is only read on the phone (never while the page is pre-built on the server).
  const now = hydrated ? new Date() : null;
  const dateLabel = now
    ? new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(now)
    : "\u00a0";
  const jpWeekday = now ? new Intl.DateTimeFormat("ja-JP", { weekday: "long" }).format(now) : "";

  return (
    <>
      <PageHeader
        title="Today"
        kanji="今日"
        eyebrow={
          <span className="flex items-baseline gap-2">
            {dateLabel}
            {jpWeekday && <Jp className="normal-case">{jpWeekday}</Jp>}
          </span>
        }
      />

      <div className="space-y-4">
        <InstallHint variant="banner" />

        <Card className="flex flex-col items-center pb-5 pt-6">
          <EnsoRing progress={0} size={216} width={24} color="var(--color-kcal)" trackOpacity={0.17} label="Calories: no target set yet">
            <div>
              <p className="tabular font-serif text-[42px] font-medium leading-none">—</p>
              <p className="mt-2 text-[12px] uppercase tracking-[0.18em] text-label-2">kcal left</p>
              <Jp className="mt-1 block">残り</Jp>
            </div>
          </EnsoRing>
          <div className="mt-6 grid w-full grid-cols-3 gap-3">
            {MACROS.map((m) => (
              <div key={m.label}>
                <div className="flex items-baseline justify-between text-[13px]">
                  <span className="font-semibold" style={{ color: m.color }}>
                    {m.label}
                  </span>
                  <span className="tabular text-label-2">0 g</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: `color-mix(in srgb, ${m.color} 18%, transparent)` }}>
                  <div className="h-full w-0 rounded-full" style={{ background: m.color }} />
                </div>
                <Jp className="mt-1.5 block text-[11px]">{m.jp}</Jp>
              </div>
            ))}
          </div>
          <p className="mt-4 text-center text-[13px] text-label-3">Your calorie and macro targets get set up in stage 2.</p>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Card className="flex items-center gap-3">
            <EnsoRing progress={0} size={48} width={7} seed={5} color="var(--color-steps)" trackOpacity={0.3} label="Steps: none yet">
              <Footprints size={17} strokeWidth={1.8} className="text-steps" aria-hidden />
            </EnsoRing>
            <div>
              <p className="text-[13px] font-semibold text-steps">
                Steps <Jp>歩数</Jp>
              </p>
              <p className="tabular text-[17px] font-semibold">—</p>
            </div>
          </Card>
          <Card className="flex items-center gap-3">
            <EnsoRing progress={0} size={48} width={7} seed={9} color="var(--color-gym)" trackOpacity={0.3} label="Gym: no workout yet">
              <Dumbbell size={17} strokeWidth={1.8} className="text-gym" aria-hidden />
            </EnsoRing>
            <div>
              <p className="text-[13px] font-semibold text-gym">
                Gym <Jp>稽古</Jp>
              </p>
              <p className="text-[15px] text-label-2">No workout</p>
            </div>
          </Card>
        </div>

        <section aria-label="Meals" className="space-y-3">
          {MEALS.map((meal) => (
            <Card key={meal.name} className="py-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="flex items-baseline gap-2 font-serif text-[18px] font-medium">
                    {meal.name}
                    <Jp>{meal.jp}</Jp>
                  </h2>
                  <p className="text-[13px] text-label-3">Nothing logged yet</p>
                </div>
                <button
                  type="button"
                  disabled
                  aria-label={`Add to ${meal.name} (arrives in stage 1)`}
                  className="grid size-9 place-items-center rounded-full bg-surface-2 text-brand disabled:opacity-50"
                >
                  <Plus size={20} strokeWidth={2.2} aria-hidden />
                </button>
              </div>
            </Card>
          ))}
        </section>
      </div>
    </>
  );
}
