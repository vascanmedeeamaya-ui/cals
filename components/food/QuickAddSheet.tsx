"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Field, FormError, PrimaryButton } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Sheet";
import type { QuickAddInput } from "@/lib/food/entries";
import type { MealSlot } from "@/lib/meals";
import { MealChips } from "./MealChips";
import { errorText } from "@/lib/offline/outbox";

const num = (t: string) => {
  const v = Number.parseFloat(t.replace(",", "."));
  return Number.isFinite(v) && v >= 0 ? v : null;
};

/** Log just calories (and optional macros), e.g. something eaten out. */
export function QuickAddSheet({
  open,
  onClose,
  initial,
  mealSlots,
  mealSlotId,
  onMealChange,
  submitLabel,
  onSubmit,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  initial?: QuickAddInput;
  mealSlots: MealSlot[];
  mealSlotId: string | null;
  onMealChange: (id: string) => void;
  submitLabel: string;
  onSubmit: (input: QuickAddInput) => Promise<void>;
  onDelete?: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Quick add" jp="簡単追加" testId="quick-add-sheet">
      <QuickAddForm
        key={initial ? `${initial.name}-${initial.kcal}` : "new"}
        initial={initial}
        mealSlots={mealSlots}
        mealSlotId={mealSlotId}
        onMealChange={onMealChange}
        submitLabel={submitLabel}
        onSubmit={onSubmit}
        onDelete={onDelete}
      />
    </Sheet>
  );
}

function QuickAddForm({
  initial,
  mealSlots,
  mealSlotId,
  onMealChange,
  submitLabel,
  onSubmit,
  onDelete,
}: Omit<Parameters<typeof QuickAddSheet>[0], "open" | "onClose">) {
  const fmt = (v: number | null | undefined) => (v ? String(v) : "");
  const [name, setName] = useState(initial?.name ?? "");
  const [kcal, setKcal] = useState(fmt(initial?.kcal));
  const [protein, setProtein] = useState(fmt(initial?.protein));
  const [carbs, setCarbs] = useState(fmt(initial?.carbs));
  const [fat, setFat] = useState(fmt(initial?.fat));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const k = num(kcal);
    if (k == null || k <= 0) {
      setError("Enter the calories.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ name, kcal: k, protein: num(protein), carbs: num(carbs), fat: num(fat) });
    } catch (e) {
      setError(errorText(e, "Couldn't save. Try again."));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Field label="Calories (kcal)" id="quick-kcal" inputMode="decimal" placeholder="e.g. 450" value={kcal} onChange={(e) => setKcal(e.target.value)} />
      <div className="grid grid-cols-3 gap-2">
        <Field label="Protein g" id="quick-protein" inputMode="decimal" placeholder="—" value={protein} onChange={(e) => setProtein(e.target.value)} />
        <Field label="Carbs g" id="quick-carbs" inputMode="decimal" placeholder="—" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
        <Field label="Fat g" id="quick-fat" inputMode="decimal" placeholder="—" value={fat} onChange={(e) => setFat(e.target.value)} />
      </div>
      <Field label="Name (optional)" id="quick-name" placeholder="e.g. Ramen at Ichiran" value={name} onChange={(e) => setName(e.target.value)} />
      <MealChips slots={mealSlots} value={mealSlotId} onChange={onMealChange} />
      <FormError error={error} />
      <PrimaryButton type="button" disabled={busy} onClick={submit}>
        {busy ? "Saving…" : submitLabel}
      </PrimaryButton>
      {onDelete && (
        <button type="button" onClick={onDelete} className="mx-auto flex h-11 items-center gap-1.5 text-[15px] text-danger">
          <Trash2 size={16} aria-hidden /> Delete
        </button>
      )}
    </div>
  );
}
