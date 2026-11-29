"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Jp } from "@/components/ui/Jp";
import { formatGrams, formatKcal } from "@/lib/food/nutrition";
import type { Amounts } from "@/lib/food/types";

const MACROS = [
  { key: "protein", label: "Protein", jp: "たんぱく質", color: "var(--color-protein)" },
  { key: "carbs", label: "Carbs", jp: "炭水化物", color: "var(--color-carbs)" },
  { key: "fat", label: "Fat", jp: "脂質", color: "var(--color-fat)" },
] as const;

/** kcal + P/C/F for an amount, with fiber/sugar/sat fat/sodium under "More". */
export function NutritionSummary({ amounts }: { amounts: Amounts }) {
  const [more, setMore] = useState(false);
  const extras = [
    { label: "Fiber", value: amounts.fiber, unit: "g" },
    { label: "Sugars", value: amounts.sugar, unit: "g" },
    { label: "Saturated fat", value: amounts.satfat, unit: "g" },
    { label: "Sodium", value: amounts.sodiumMg, unit: "mg" },
  ];
  return (
    <div className="rounded-2xl bg-surface-2 p-4">
      <div className="flex items-baseline gap-2">
        <span data-testid="portion-kcal" className="tabular font-serif text-[34px] font-semibold leading-none">
          {formatKcal(amounts.kcal)}
        </span>
        <span className="text-[13px] uppercase tracking-[0.16em] text-label-2">kcal</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {MACROS.map((m) => (
          <div key={m.key}>
            <div className="flex items-center gap-1.5 text-[13px]">
              <span className="size-2 rounded-full" style={{ background: m.color }} aria-hidden />
              <span style={{ color: m.color }}>{m.label}</span>
            </div>
            <div className="tabular mt-0.5 text-[17px] font-semibold">{formatGrams(amounts[m.key])} g</div>
            <Jp className="text-[11px]">{m.jp}</Jp>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => setMore((v) => !v)} className="mt-3 flex items-center gap-1 text-[13px] text-label-2" aria-expanded={more}>
        More <ChevronDown size={14} className={more ? "rotate-180 transition-transform" : "transition-transform"} aria-hidden />
      </button>
      {more && (
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[14px]">
          {extras.map((x) => (
            <div key={x.label} className="flex justify-between gap-2">
              <dt className="text-label-2">{x.label}</dt>
              <dd className="tabular">{x.value == null ? "—" : `${x.unit === "mg" ? formatKcal(x.value) : formatGrams(x.value)} ${x.unit}`}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
