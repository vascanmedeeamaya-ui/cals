"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Field, FormError, PrimaryButton } from "@/components/ui/Form";
import { LabelScan } from "@/components/ai/LabelScan";
import { useAiEnabled } from "@/lib/data/ai";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import { kcalFromMacros } from "@/lib/food/nutrition";
import type { Basis, FoodData } from "@/lib/food/types";
import { errorText } from "@/lib/offline/outbox";

export interface CustomFoodPrefill {
  name?: string;
  brand?: string | null;
  barcode?: string | null;
  basis?: Basis;
  per100?: FoodData["per100"];
  servingG?: number | null;
  servingLabel?: string | null;
}

const num = (t: string): number | null => {
  if (t.trim() === "") return null;
  const v = Number.parseFloat(t.replace(",", "."));
  return Number.isFinite(v) && v >= 0 ? v : NaN;
};
const show = (v: number | null | undefined) => (v == null ? "" : String(Math.round(v * 100) / 100));

/** Add my own food (or my own corrected copy of one), straight from the label. */
export function CustomFoodSheet({
  open,
  onClose,
  prefill,
  note,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  prefill: CustomFoodPrefill | null;
  note?: string | null;
  onSave: (food: FoodData) => Promise<void>;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Add a food" jp="食品を追加" testId="custom-food-sheet">
      {open && <ScannableForm prefill={prefill ?? {}} note={note} onSave={onSave} />}
    </Sheet>
  );
}

/** The form, plus "Scan the label with AI", which fills it in for me to check. */
function ScannableForm({ prefill, note, onSave }: { prefill: CustomFoodPrefill; note?: string | null; onSave: (food: FoodData) => Promise<void> }) {
  const [scanned, setScanned] = useState<{ prefill: CustomFoodPrefill; key: number } | null>(null);
  const aiEnabled = useAiEnabled();
  return (
    <div className="space-y-4">
      {aiEnabled && <LabelScan onRead={(p) => setScanned({ prefill: p, key: Date.now() })} />}
      {scanned && (
        <p className="rounded-2xl bg-protein/12 p-3 text-[14px] leading-snug text-label-2" data-testid="label-filled">
          Filled in from the label. Check the numbers, then save.
        </p>
      )}
      <CustomFoodForm
        key={scanned?.key ?? "typed"}
        prefill={scanned ? { ...prefill, ...Object.fromEntries(Object.entries(scanned.prefill).filter(([, v]) => v != null)), barcode: prefill.barcode } : prefill}
        note={note}
        onSave={onSave}
      />
    </div>
  );
}

function CustomFoodForm({ prefill, note, onSave }: { prefill: CustomFoodPrefill; note?: string | null; onSave: (food: FoodData) => Promise<void> }) {
  const [name, setName] = useState(prefill.name ?? "");
  const [brand, setBrand] = useState(prefill.brand ?? "");
  const [basis, setBasis] = useState<Basis>(prefill.basis ?? "g");
  const [per, setPer] = useState<"100" | "serving">("100");
  const [servingG, setServingG] = useState(show(prefill.servingG));
  const [servingLabel, setServingLabel] = useState(prefill.servingLabel ?? "");
  const p = prefill.per100;
  const [kcal, setKcal] = useState(show(p?.kcal));
  const [protein, setProtein] = useState(show(p?.protein));
  const [carbs, setCarbs] = useState(show(p?.carbs));
  const [fat, setFat] = useState(show(p?.fat));
  const [fiber, setFiber] = useState(show(p?.fiber));
  const [sugar, setSugar] = useState(show(p?.sugar));
  const [satfat, setSatfat] = useState(show(p?.satfat));
  const [salt, setSalt] = useState(p?.sodiumMg == null ? "" : show(p.sodiumMg / 400));
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    if (!name.trim()) return setError("Give the food a name.");
    const values = { kcal: num(kcal), protein: num(protein), carbs: num(carbs), fat: num(fat), fiber: num(fiber), sugar: num(sugar), satfat: num(satfat), salt: num(salt) };
    if (Object.values(values).some((v) => Number.isNaN(v))) return setError("Numbers only, please (use a dot or comma for decimals).");
    const serving = num(servingG);
    if (per === "serving" && (!serving || Number.isNaN(serving))) return setError(`Enter the serving size in ${basis} (it's on the label).`);
    // Calories missing but macros given? Work them out (4/4/9 kcal per gram).
    const kcalValue = values.kcal ?? (values.protein != null || values.carbs != null || values.fat != null ? kcalFromMacros(values.protein ?? 0, values.carbs ?? 0, values.fat ?? 0) : null);
    if (kcalValue == null) return setError("Enter the calories.");

    const factor = per === "100" ? 1 : 100 / serving!;
    const per100 = {
      kcal: kcalValue * factor,
      protein: (values.protein ?? 0) * factor,
      carbs: (values.carbs ?? 0) * factor,
      fat: (values.fat ?? 0) * factor,
      fiber: values.fiber == null ? null : values.fiber * factor,
      sugar: values.sugar == null ? null : values.sugar * factor,
      satfat: values.satfat == null ? null : values.satfat * factor,
      sodiumMg: values.salt == null ? null : values.salt * 400 * factor,
    };
    if (per100.kcal > 950) return setError(`That's over 950 kcal per 100 ${basis}, which isn't possible. Check the label (kJ vs kcal?).`);

    setBusy(true);
    try {
      await onSave({
        source: "custom",
        externalId: null,
        barcode: prefill.barcode ?? null,
        name: name.trim(),
        brand: brand.trim() || null,
        imageUrl: null,
        basis,
        per100,
        servingG: serving && !Number.isNaN(serving) ? serving : null,
        servingLabel: servingLabel.trim() || null,
        portions: [],
      });
    } catch (e) {
      setError(errorText(e, "Couldn't save. Try again.", "No internet right now: a new food needs a connection to save. For now, use Quick add."));
      setBusy(false);
    }
  };

  const perLabel = per === "100" ? `per 100 ${basis}` : "per serving";

  return (
    <div className="space-y-4">
      {note && <p className="rounded-2xl bg-surface-2 p-3 text-[14px] leading-snug text-label-2" data-testid="custom-food-note">{note}</p>}
      <Field label="Name" id="cf-name" placeholder="e.g. Protein bar, chocolate" value={name} onChange={(e) => setName(e.target.value)} />
      <Field label="Brand (optional)" id="cf-brand" value={brand} onChange={(e) => setBrand(e.target.value)} />
      {prefill.barcode && <p className="px-1 text-[13px] text-label-3">Barcode {prefill.barcode}: next time you scan it, it&apos;s found instantly.</p>}

      <Segmented label="Measured in" value={basis} onChange={(v) => setBasis(v as Basis)} options={[{ id: "g", label: "grams (g)" }, { id: "ml", label: "millilitres (ml)" }]} />
      <Segmented label="The label shows values" value={per} onChange={(v) => setPer(v as "100" | "serving")} options={[{ id: "100", label: `per 100 ${basis}` }, { id: "serving", label: "per serving" }]} />

      <div className="grid grid-cols-2 gap-2">
        <Field label={`Serving size (${basis})`} id="cf-serving" inputMode="decimal" placeholder={per === "serving" ? "required" : "optional"} value={servingG} onChange={(e) => setServingG(e.target.value)} />
        <Field label="Serving name" id="cf-serving-label" placeholder="e.g. 1 bar" value={servingLabel} onChange={(e) => setServingLabel(e.target.value)} />
      </div>

      <Field label={`Calories (kcal) ${perLabel}`} id="cf-kcal" inputMode="decimal" value={kcal} onChange={(e) => setKcal(e.target.value)} />
      <div className="grid grid-cols-3 gap-2">
        <Field label="Protein g" id="cf-protein" inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} />
        <Field label="Carbs g" id="cf-carbs" inputMode="decimal" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
        <Field label="Fat g" id="cf-fat" inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} />
      </div>

      <button type="button" onClick={() => setMore((v) => !v)} className="flex items-center gap-1 px-1 text-[14px] text-label-2" aria-expanded={more}>
        Fiber, sugars, saturated fat, salt <ChevronDown size={14} className={more ? "rotate-180" : ""} aria-hidden />
      </button>
      {more && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Fiber g" id="cf-fiber" inputMode="decimal" value={fiber} onChange={(e) => setFiber(e.target.value)} />
          <Field label="Sugars g" id="cf-sugar" inputMode="decimal" value={sugar} onChange={(e) => setSugar(e.target.value)} />
          <Field label="Sat. fat g" id="cf-satfat" inputMode="decimal" value={satfat} onChange={(e) => setSatfat(e.target.value)} />
          <Field label="Salt g" id="cf-salt" inputMode="decimal" value={salt} onChange={(e) => setSalt(e.target.value)} />
        </div>
      )}

      <FormError error={error} />
      <PrimaryButton type="button" disabled={busy} onClick={save}>
        {busy ? "Saving…" : "Save food"}
      </PrimaryButton>
    </div>
  );
}

function Segmented({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Array<{ id: string; label: string }> }) {
  return (
    <div className="space-y-2">
      <p className="px-1 text-[13px] font-semibold uppercase tracking-wide text-label-2">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-2xl bg-surface-2 p-1">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={o.id === value}
            onClick={() => onChange(o.id)}
            className={cn("h-10 flex-1 rounded-xl text-[14px]", o.id === value ? "bg-surface-3 font-semibold text-label" : "text-label-2")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
