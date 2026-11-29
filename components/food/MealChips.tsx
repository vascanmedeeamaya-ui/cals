"use client";

import { cn } from "@/lib/cn";
import type { MealSlot } from "@/lib/meals";

/** Pick a meal: Breakfast · Lunch · Dinner · Snacks. */
export function MealChips({ slots, value, onChange }: { slots: MealSlot[]; value: string | null; onChange: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Meal" className="-mx-1 flex gap-2 overflow-x-auto px-1 py-0.5 [scrollbar-width:none]">
      {slots.map((s) => (
        <button
          key={s.id}
          type="button"
          role="radio"
          aria-checked={s.id === value}
          onClick={() => onChange(s.id)}
          className={cn(
            "h-9 shrink-0 rounded-full px-4 text-[15px] font-medium transition-colors",
            s.id === value ? "bg-brand text-on-accent" : "bg-surface-2 text-label-2",
          )}
        >
          {s.name}
        </button>
      ))}
    </div>
  );
}
