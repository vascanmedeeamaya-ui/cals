"use client";

import { BookmarkPlus, CopyPlus } from "lucide-react";
import { useState } from "react";
import { Field, FormError, PrimaryButton } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Sheet";
import { formatKcal } from "@/lib/food/nutrition";
import { errorText } from "@/lib/offline/outbox";

/** "⋯" on a meal: copy yesterday's version of it, or save it as a reusable meal. */
export function MealMenuSheet({
  mealName,
  open,
  onClose,
  yesterdayCount,
  yesterdayKcal,
  canSave,
  onCopyYesterday,
  onSave,
}: {
  mealName: string;
  open: boolean;
  onClose: () => void;
  yesterdayCount: number;
  yesterdayKcal: number;
  canSave: boolean;
  onCopyYesterday: () => Promise<void>;
  onSave: (name: string) => Promise<void>;
}) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setNaming(false);
    setName("");
    setError(null);
    setBusy(false);
    onClose();
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      close();
    } catch (e) {
      setError(errorText(e, "Something went wrong. Try again."));
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={close} title={mealName} testId="meal-menu">
      {naming ? (
        <div className="space-y-4">
          <Field label="Name this meal" id="saved-meal-name" autoFocus placeholder={`My usual ${mealName.toLowerCase()}`} value={name} onChange={(e) => setName(e.target.value)} />
          <FormError error={error} />
          <PrimaryButton type="button" disabled={busy} onClick={() => run(() => onSave(name.trim() || `My usual ${mealName.toLowerCase()}`))}>
            {busy ? "Saving…" : "Save meal"}
          </PrimaryButton>
          <p className="px-1 text-center text-[13px] text-label-3">It appears under &quot;Saved meals&quot; when you add food, so you can log it all in one tap.</p>
        </div>
      ) : (
        <ul className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface-2">
          <li>
            <button type="button" disabled={yesterdayCount === 0 || busy} onClick={() => run(onCopyYesterday)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left disabled:opacity-40">
              <CopyPlus size={20} className="text-steps" aria-hidden />
              <span className="flex-1">
                <span className="block text-[16px]">Copy yesterday&apos;s {mealName.toLowerCase()}</span>
                <span className="block text-[13px] text-label-3">
                  {yesterdayCount === 0 ? "Nothing logged yesterday" : `${yesterdayCount} ${yesterdayCount === 1 ? "item" : "items"} · ${formatKcal(yesterdayKcal)} kcal`}
                </span>
              </span>
            </button>
          </li>
          <li>
            <button type="button" disabled={!canSave} onClick={() => setNaming(true)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left disabled:opacity-40">
              <BookmarkPlus size={20} className="text-carbs" aria-hidden />
              <span className="flex-1">
                <span className="block text-[16px]">Save as a meal</span>
                <span className="block text-[13px] text-label-3">{canSave ? "Log these items together in one tap next time" : "Add some food first"}</span>
              </span>
            </button>
          </li>
        </ul>
      )}
      {!naming && <FormError error={error} />}
    </Sheet>
  );
}
