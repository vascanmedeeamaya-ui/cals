"use client";

import { Pencil, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { FormError, PrimaryButton } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import { portionNutrients } from "@/lib/food/entries";
import { defaultAmount, findUnit, unitOptions, type UnitOption } from "@/lib/food/nutrition";
import type { FoodData } from "@/lib/food/types";
import type { MealSlot } from "@/lib/meals";
import { MealChips } from "./MealChips";
import { NutritionSummary } from "./NutritionSummary";
import { FoodThumb, SOURCE_LABEL } from "./FoodRow";
import { errorText } from "@/lib/offline/outbox";

export interface PortionSheetProps {
  open: boolean;
  onClose: () => void;
  food: (FoodData & { lastAmount?: number | null; lastUnit?: string | null }) | null;
  initial?: { amount: number; unitId: string };
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  mealSlots?: MealSlot[];
  mealSlotId?: string | null;
  onMealChange?: (id: string) => void;
  submitLabel: string;
  onSubmit: (amount: number, unitId: string) => Promise<void>;
  onDelete?: () => void;
  onEditValues?: () => void;
}

/** Choose how much: amount + unit, live calories and macros, then Log. */
export function PortionSheet(props: PortionSheetProps) {
  const { open, onClose, food } = props;
  return (
    <Sheet open={open && !!food} onClose={onClose} title={food?.name ?? ""} testId="portion-sheet">
      {/* Keyed by food so the amount resets for each new food. */}
      {food && <PortionForm key={`${food.source}:${food.externalId ?? food.name}`} {...props} food={food} />}
    </Sheet>
  );
}

const parseAmount = (text: string) => {
  const v = Number.parseFloat(text.replace(",", "."));
  return Number.isFinite(v) && v > 0 && v < 100000 ? v : null;
};

function quickAmounts(unit: UnitOption): number[] {
  return unit.id === "g" || unit.id === "ml" ? [50, 100, 150, 200] : [0.5, 1, 1.5, 2];
}

function PortionForm({ food, initial, isFavorite, onToggleFavorite, mealSlots, mealSlotId, onMealChange, submitLabel, onSubmit, onDelete, onEditValues }: PortionSheetProps & { food: NonNullable<PortionSheetProps["food"]> }) {
  const options = unitOptions(food);
  const start = initial ?? defaultAmount(food);
  const [amountText, setAmountText] = useState(String(start.amount));
  const [unitId, setUnitId] = useState(findUnit(options, start.unitId).id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = parseAmount(amountText);
  const unit = findUnit(options, unitId);
  const preview = portionNutrients(food, amount ?? 0, unit.id);

  const changeUnit = (next: UnitOption) => {
    // Picking a serving or portion ("banana", "cup") starts at 1 of it.
    // Picking g/ml keeps the same quantity (1 banana → 126 g), so I can fine-tune it.
    const grams = Math.round((amount ?? 0) * unit.grams);
    setUnitId(next.id);
    setAmountText(String(next.grams === 1 ? grams || 100 : 1));
  };

  const submit = async () => {
    if (amount == null) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(amount, unit.id);
    } catch (e) {
      setError(errorText(e, "Couldn't save. Try again."));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        {food.imageUrl && <FoodThumb name={food.name} imageUrl={food.imageUrl} size="size-14" />}
        <p className="min-w-0 flex-1 text-[14px] text-label-2">
          {[food.brand, SOURCE_LABEL[food.source]].filter(Boolean).join(" · ")}
        </p>
        {onToggleFavorite && (
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={!!isFavorite}
            aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"}
            className="grid size-11 place-items-center rounded-full active:bg-surface-2"
          >
            <Star size={22} className={isFavorite ? "fill-carbs text-carbs" : "text-label-3"} />
          </button>
        )}
      </div>

      <div className="space-y-2">
        <label htmlFor="portion-amount" className="block px-1 text-[13px] font-semibold uppercase tracking-wide text-label-2">
          Amount
        </label>
        <div className="flex gap-2">
          <input
            id="portion-amount"
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="tabular h-13 w-28 rounded-2xl bg-surface-2 px-4 text-[20px] font-semibold outline-none focus:ring-2 focus:ring-brand"
          />
          <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none]" role="radiogroup" aria-label="Unit">
            {options.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={o.id === unit.id}
                onClick={() => changeUnit(o)}
                className={cn(
                  "h-13 shrink-0 rounded-2xl px-4 text-[15px]",
                  o.id === unit.id ? "bg-brand font-semibold text-on-accent" : "bg-surface-2 text-label-2",
                )}
              >
                {o.label}
                {o.grams !== 1 && <span className="ml-1 text-[12px] opacity-70">{Math.round(o.grams)} {food.basis}</span>}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          {quickAmounts(unit).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setAmountText(String(q))}
              className={cn("h-9 flex-1 rounded-full text-[14px]", amount === q ? "bg-surface-3 text-label" : "bg-surface-2 text-label-2")}
            >
              {q === 0.5 ? "½" : q === 1.5 ? "1½" : q}
            </button>
          ))}
        </div>
      </div>

      <NutritionSummary amounts={preview} />

      {mealSlots && onMealChange && <MealChips slots={mealSlots} value={mealSlotId ?? null} onChange={onMealChange} />}

      <FormError error={error} />
      <PrimaryButton type="button" disabled={busy || amount == null} onClick={submit}>
        {busy ? "Saving…" : submitLabel}
      </PrimaryButton>

      <div className="flex items-center justify-between">
        {onEditValues ? (
          <button type="button" onClick={onEditValues} className="flex h-11 items-center gap-1.5 text-[14px] text-label-2">
            <Pencil size={14} aria-hidden /> {food.source === "custom" ? "Edit values" : "Values wrong? Make my own copy"}
          </button>
        ) : (
          <span />
        )}
        {onDelete && (
          <button type="button" onClick={onDelete} className="flex h-11 items-center gap-1.5 text-[15px] text-danger">
            <Trash2 size={16} aria-hidden /> Delete
          </button>
        )}
      </div>
    </div>
  );
}
