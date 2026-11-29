"use client";

import { LoaderCircle, Star } from "lucide-react";
import { useState } from "react";
import { formatKcal } from "@/lib/food/nutrition";
import type { FoodData, FoodHit } from "@/lib/food/types";

export const SOURCE_LABEL: Record<FoodData["source"], string> = {
  off: "Open Food Facts",
  usda: "USDA",
  custom: "My food",
  ai: "AI estimate",
};

/** What one serving (or 100 g/ml) of a food comes to, for the list. */
export function kcalHint(food: FoodData): string {
  if (food.servingG) return `${formatKcal((food.per100.kcal * food.servingG) / 100)} kcal per serving`;
  return `${formatKcal(food.per100.kcal)} kcal per 100 ${food.basis}`;
}

/** A food in a list: picture (or initial), name, brand and calories. */
export function FoodRow({
  food,
  onSelect,
  loading = false,
  favorite = false,
  testId,
}: {
  food: FoodHit;
  onSelect: () => void;
  loading?: boolean;
  favorite?: boolean;
  testId?: string;
}) {
  const sub = [food.brand, food.needsLookup ? "Tap for nutrition" : kcalHint(food)].filter(Boolean).join(" · ");
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        disabled={loading}
        data-testid={testId}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-surface-2 disabled:opacity-70"
      >
        <FoodThumb name={food.name} imageUrl={food.imageUrl} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px]">{food.name}</span>
          <span className="block truncate text-[13px] text-label-3">{sub}</span>
        </span>
        {favorite && <Star size={15} className="shrink-0 fill-carbs text-carbs" aria-label="Favorite" />}
        {loading && <LoaderCircle size={18} className="shrink-0 animate-spin text-label-3" aria-label="Loading" />}
      </button>
    </li>
  );
}

/** Product photo, or the food's first letter when there's no photo (or it can't load, e.g. offline). */
export function FoodThumb({ name, imageUrl, size = "size-11" }: { name: string; imageUrl: string | null; size?: string }) {
  const [failed, setFailed] = useState(false);
  if (imageUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote product photos, shown small
      <img src={imageUrl} alt="" loading="lazy" onError={() => setFailed(true)} className={`${size} shrink-0 rounded-xl bg-surface-2 object-cover`} />
    );
  }
  return (
    <span aria-hidden className={`kanji grid ${size} shrink-0 place-items-center rounded-xl bg-surface-2 text-[17px] text-label-2`}>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}
