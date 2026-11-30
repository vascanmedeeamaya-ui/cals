"use client";

import { RANGES, type Range } from "@/lib/body";
import { cn } from "@/lib/cn";

/** 1W · 1M · 3M · 6M · 1Y · All — one row, above every chart it applies to. */
export function RangePicker({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return (
    <div role="radiogroup" aria-label="Time range" className="mb-4 flex gap-1">
      {RANGES.map((r) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={r === value}
          onClick={() => onChange(r)}
          className={cn("h-8 flex-1 rounded-full text-[13px] font-semibold tabular", r === value ? "bg-label text-on-accent" : "text-label-2 active:bg-surface")}
        >
          {r}
        </button>
      ))}
    </div>
  );
}
