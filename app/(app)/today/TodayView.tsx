"use client";

import { Dumbbell, Footprints, Plus } from "lucide-react";
import { useHydrated } from "@/components/hooks/useHydrated";
import { InstallHint } from "@/components/pwa/InstallHint";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { Ring } from "@/components/ui/Ring";

const MEALS = ["Breakfast", "Lunch", "Dinner", "Snacks"];
const MACROS = [
  { label: "Protein", color: "var(--color-protein)" },
  { label: "Carbs", color: "var(--color-carbs)" },
  { label: "Fat", color: "var(--color-fat)" },
];

/**
 * Stage 0: the layout of the Today screen with empty values.
 * Real numbers arrive with food logging (stage 1) and targets (stage 2).
 */
export function TodayView() {
  const hydrated = useHydrated();
  const dateLabel = hydrated
    ? new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(new Date())
    : " ";

  return (
    <>
      <PageHeader title="Today" kanji="今日" eyebrow={dateLabel} />

      <div className="space-y-4">
        <InstallHint variant="banner" />

        <Card className="flex flex-col items-center pb-5 pt-6">
          <Ring progress={0} size={204} stroke={14} color="var(--color-kcal)" label="Calories: no target set yet">
            <div>
              <p className="tabular font-serif text-[42px] font-medium leading-none">—</p>
              <p className="mt-2 text-[13px] uppercase tracking-[0.16em] text-label-2">kcal left</p>
            </div>
          </Ring>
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
              </div>
            ))}
          </div>
          <p className="mt-4 text-center text-[13px] text-label-3">Your calorie and macro targets get set up in stage 2.</p>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Card className="flex items-center gap-3">
            <Ring progress={0} size={44} stroke={5} color="var(--color-steps)" label="Steps: none yet" />
            <div>
              <p className="flex items-center gap-1 text-[13px] font-semibold text-steps">
                <Footprints size={14} aria-hidden /> Steps
              </p>
              <p className="tabular text-[17px] font-semibold">—</p>
            </div>
          </Card>
          <Card className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-full bg-gym/15">
              <Dumbbell size={22} className="text-gym" aria-hidden />
            </div>
            <div>
              <p className="text-[13px] font-semibold text-gym">Gym</p>
              <p className="text-[15px] text-label-2">No workout</p>
            </div>
          </Card>
        </div>

        <section aria-label="Meals" className="space-y-3">
          {MEALS.map((meal) => (
            <Card key={meal} className="py-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-[18px] font-medium">{meal}</h2>
                  <p className="text-[13px] text-label-3">Nothing logged yet</p>
                </div>
                <button
                  type="button"
                  disabled
                  aria-label={`Add to ${meal} (arrives in stage 1)`}
                  className="grid size-9 place-items-center rounded-full bg-surface-2 text-brand disabled:opacity-50"
                >
                  <Plus size={20} strokeWidth={2.5} aria-hidden />
                </button>
              </div>
            </Card>
          ))}
        </section>
      </div>
    </>
  );
}
