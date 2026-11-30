"use client";

import { LoaderCircle, ScanText } from "lucide-react";
import { useRef, useState } from "react";
import type { CustomFoodPrefill } from "@/components/food/CustomFoodForm";
import { readLabel, useAiActions } from "@/lib/data/ai";
import { photoToJpegBase64 } from "@/lib/image";
import { errorText } from "@/lib/offline/outbox";

/** "Scan the label with AI": a photo of the nutrition table fills in the form (to check before saving). */
export function LabelScan({ onRead }: { onRead: (prefill: CustomFoodPrefill) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ai = useAiActions();

  const scan = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const { reading: r } = await readLabel(await photoToJpegBase64(file));
      ai.usedOne();
      onRead({
        name: r.product_name ?? undefined,
        brand: r.brand,
        basis: r.basis,
        per100: { kcal: r.per_100.kcal, protein: r.per_100.protein_g, carbs: r.per_100.carbs_g, fat: r.per_100.fat_g, fiber: r.per_100.fiber_g, sugar: r.per_100.sugar_g, satfat: r.per_100.satfat_g, sodiumMg: r.per_100.sodium_mg },
        servingG: r.serving_size,
        servingLabel: r.serving_label,
      });
    } catch (e) {
      setError(errorText(e, "Couldn't read the label."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Nutrition label photo"
        data-testid="label-photo-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void scan(f);
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-surface-2 text-[16px] font-semibold text-protein active:bg-surface-3 disabled:opacity-60"
        data-testid="label-scan"
      >
        {busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <ScanText size={18} aria-hidden />}
        {busy ? "Reading the label…" : "Scan the label with AI"}
      </button>
      {error && (
        <p className="mt-2 px-1 text-[14px] leading-snug text-warn" role="alert" data-testid="label-error">
          {error}
        </p>
      )}
    </div>
  );
}
