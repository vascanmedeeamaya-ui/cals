"use client";

import { Camera, Minus, Plus, Search, Sparkles, X } from "lucide-react";
import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MealChips } from "@/components/food/MealChips";
import { useLog } from "@/components/food/LogProvider";
import { EnsoRing } from "@/components/ui/EnsoRing";
import { PrimaryButton } from "@/components/ui/Form";
import { Jp } from "@/components/ui/Jp";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { buildAiEntries, itemTotals, type ReviewItem } from "@/lib/ai/entries";
import type { MealRequest } from "@/lib/ai/schemas";
import { cn } from "@/lib/cn";
import { AiError, estimateMeal, useAiActions } from "@/lib/data/ai";
import { useLogActions, useMealSlots } from "@/lib/data/hooks";
import { dayTitle } from "@/lib/dates";
import { formatKcal } from "@/lib/food/nutrition";
import { photoToJpegBase64 } from "@/lib/image";
import { pickMealSlot } from "@/lib/meals";

type Mode = "photo" | "text";

interface AiContextValue {
  openAi: (o: { mode: Mode; mealSlotId?: string | null }) => void;
}

const AiContext = createContext<AiContextValue | null>(null);

type Stage =
  | { name: "input" }
  | { name: "loading" }
  | { name: "error"; message: string; code: string }
  | { name: "review"; items: ReviewItem[]; note: string | null; remaining: number };

/** "AI photo" and "Describe a meal": estimate → review → log. Nothing is logged without the review. */
export function AiProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<{ mode: Mode; mealSlotId: string | null; key: number } | null>(null);
  const openAi = useCallback((o: { mode: Mode; mealSlotId?: string | null }) => setOpen({ mode: o.mode, mealSlotId: o.mealSlotId ?? null, key: Date.now() }), []);
  const close = useCallback(() => setOpen(null), []);
  const value = useMemo(() => ({ openAi }), [openAi]);
  const [title, setTitle] = useState<{ text: string; jp: string }>({ text: "", jp: "" });

  return (
    <AiContext value={value}>
      {children}
      <Sheet open={!!open} onClose={close} title={title.text} jp={title.jp} testId="ai-sheet">
        {open && <AiFlow key={open.key} mode={open.mode} presetMeal={open.mealSlotId} onTitle={setTitle} onDone={close} />}
      </Sheet>
    </AiContext>
  );
}

export function useAi(): AiContextValue {
  const value = use(AiContext);
  if (!value) throw new Error("useAi must be used inside <AiProvider>");
  return value;
}

function AiFlow({ mode, presetMeal, onTitle, onDone }: { mode: Mode; presetMeal: string | null; onTitle: (t: { text: string; jp: string }) => void; onDone: () => void }) {
  const { date, today, openAdd } = useLog();
  const slots = useMealSlots();
  const actions = useLogActions();
  const ai = useAiActions();
  const toast = useToast();
  const [stage, setStage] = useState<Stage>({ name: "input" });
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [note, setNote] = useState("");
  const [text, setText] = useState("");
  const [mealId, setMealId] = useState<string | null>(presetMeal);
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textArea = useRef<HTMLTextAreaElement>(null);

  const effectiveMeal = mealId ?? pickMealSlot(slots.data ?? [], new Date())?.id ?? null;

  useEffect(() => {
    onTitle(stage.name === "review" ? { text: "Check the estimate", jp: "確認" } : mode === "photo" ? { text: "AI photo", jp: "写真" } : { text: "Describe a meal", jp: "説明" });
  }, [stage.name, mode, onTitle]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => () => (photo ? URL.revokeObjectURL(photo.url) : undefined), [photo]);

  // Focus right away (still inside the tap) so the iPhone keyboard opens, without scrolling the page.
  useLayoutEffect(() => {
    if (mode === "text") textArea.current?.focus({ preventScroll: true });
  }, [mode]);

  const run = async () => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setStage({ name: "loading" });
    try {
      let req: MealRequest;
      if (mode === "photo") {
        if (!photo) return setStage({ name: "input" });
        req = { kind: "photo", image: await photoToJpegBase64(photo.file), note: note.trim() || undefined };
      } else {
        req = { kind: "text", text: text.trim() };
      }
      const res = await estimateMeal(req, controller.signal);
      ai.usedOne();
      setStage({ name: "review", items: res.items, note: res.note, remaining: res.remaining });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setStage({ name: "error", message: e instanceof Error ? e.message : "Something went wrong.", code: e instanceof AiError ? e.code : "unknown" });
    }
  };

  const log = async (items: ReviewItem[]) => {
    if (!date) return;
    const entries = buildAiEntries(items, { date, mealSlotId: effectiveMeal, source: mode === "photo" ? "ai_photo" : "ai_text" }, () => crypto.randomUUID());
    if (entries.length === 0) return;
    setBusy(true);
    try {
      await actions.add(entries);
      toast(`Logged ${entries.length} ${entries.length === 1 ? "item" : "items"} · AI estimate`);
      onDone();
    } catch {
      toast("Couldn't log that. Check your connection.", { tone: "error" });
      setBusy(false);
    }
  };

  if (stage.name === "loading") {
    return (
      <div className="flex flex-col items-center py-8 text-center" aria-live="polite" data-testid="ai-loading">
        <div className="animate-spin [animation-duration:2.4s]">
          <EnsoRing progress={0.82} size={84} width={9} seed={7} color="var(--color-brand)" trackOpacity={0} label="">
            <span />
          </EnsoRing>
        </div>
        <p className="mt-5 text-[17px] font-semibold">{mode === "photo" ? "Looking at your meal…" : "Reading your description…"}</p>
        <p className="mt-1 text-[14px] text-label-2">This takes a few seconds.</p>
        <button
          type="button"
          onClick={() => {
            abort.current?.abort();
            setStage({ name: "input" });
          }}
          className="mt-6 h-11 rounded-full px-5 text-[15px] text-label-2 active:bg-surface-2"
        >
          Cancel
        </button>
      </div>
    );
  }

  if (stage.name === "error") {
    return (
      <div className="space-y-4" data-testid="ai-error">
        <p className="rounded-2xl bg-warn-bg p-4 text-[15px] leading-snug text-warn ring-1 ring-warn/20" role="alert">
          {stage.message}
        </p>
        {!["not_configured", "daily_cap", "bad_key", "no_credit", "db_update"].includes(stage.code) && (
          <PrimaryButton type="button" onClick={() => void run()}>
            Try again
          </PrimaryButton>
        )}
        <button
          type="button"
          onClick={() => {
            onDone();
            openAdd({ mode: "search", mealSlotId: effectiveMeal });
          }}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-surface-2 text-[16px] font-semibold text-brand active:bg-surface-3"
        >
          <Search size={18} aria-hidden /> Search instead
        </button>
        <button type="button" onClick={() => setStage({ name: "input" })} className="mx-auto flex h-11 items-center text-[15px] text-label-2">
          Back
        </button>
      </div>
    );
  }

  if (stage.name === "review") {
    return (
      <Review
        initial={stage.items}
        note={stage.note}
        remaining={stage.remaining}
        busy={busy}
        meal={{ slots: slots.data ?? [], value: effectiveMeal, onChange: setMealId }}
        dayLabel={date && today && date !== today ? dayTitle(date, today) : null}
        onLog={(items) => void log(items)}
      />
    );
  }

  // ── input ──
  return (
    <div className="space-y-4">
      {mode === "photo" ? (
        <>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Meal photo"
            data-testid="ai-photo-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setPhoto({ file: f, url: URL.createObjectURL(f) });
              e.target.value = "";
            }}
          />
          {photo ? (
            <div className="relative overflow-hidden rounded-2xl bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local photo preview */}
              <img src={photo.url} alt="Your meal" className="max-h-60 w-full object-cover" />
              <button type="button" onClick={() => fileInput.current?.click()} className="absolute right-2 top-2 h-9 rounded-full bg-black/55 px-3 text-[14px] font-semibold text-white backdrop-blur">
                Change
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-2xl bg-surface-2 text-[16px] font-semibold text-label active:bg-surface-3"
              data-testid="ai-take-photo"
            >
              <Camera size={30} className="text-protein" aria-hidden />
              Take or choose a photo
              <span className="text-[13px] font-normal text-label-3">The whole plate, from a little above, works best</span>
            </button>
          )}
          <label className="block">
            <span className="mb-1.5 block px-1 text-[13px] font-semibold uppercase tracking-wide text-label-2">Anything to add? (optional)</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              placeholder="e.g. cooked in olive oil, half eaten"
              className="h-12 w-full rounded-2xl bg-surface-2 px-4 text-[16px] outline-none placeholder:text-label-3 focus:ring-2 focus:ring-brand"
            />
          </label>
        </>
      ) : (
        <label className="block">
          <span className="sr-only">What did you eat?</span>
          <textarea
            ref={textArea}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="e.g. two eggs, toast with butter and a flat white"
            className="w-full rounded-2xl bg-surface-2 px-4 py-3 text-[17px] leading-snug outline-none placeholder:text-label-3 focus:ring-2 focus:ring-brand"
            data-testid="ai-text"
          />
        </label>
      )}
      <p className="px-1 text-[13px] leading-snug text-label-3">Claude estimates each item. You check and adjust everything before it&apos;s logged.</p>
      <PrimaryButton type="button" disabled={mode === "photo" ? !photo : text.trim().length < 2} onClick={() => void run()} data-testid="ai-estimate">
        <Sparkles size={18} aria-hidden /> Estimate
      </PrimaryButton>
    </div>
  );
}

const CONFIDENCE: Record<ReviewItem["confidence"], { label: string; className: string }> = {
  high: { label: "confident", className: "text-steps bg-steps/12" },
  medium: { label: "fair guess", className: "text-carbs bg-carbs/12" },
  low: { label: "rough guess", className: "text-warn bg-warn/12" },
};

function Review({
  initial,
  note,
  remaining,
  busy,
  meal,
  dayLabel,
  onLog,
}: {
  initial: ReviewItem[];
  note: string | null;
  remaining: number;
  busy: boolean;
  meal: { slots: Parameters<typeof MealChips>[0]["slots"]; value: string | null; onChange: (id: string) => void };
  dayLabel: string | null;
  onLog: (items: ReviewItem[]) => void;
}) {
  const [items, setItems] = useState<ReviewItem[]>(initial);
  const change = (id: string, patch: Partial<ReviewItem>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const total = items.reduce((s, i) => s + itemTotals(i).kcal, 0);
  const addManual = () =>
    setItems((list) => [...list, { id: crypto.randomUUID(), name: "", grams: 1, per100: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, confidence: "high", note: null, source: "ai", usdaName: null, manual: true }]);

  return (
    <div className="space-y-4" data-testid="ai-review">
      {note && <p className="rounded-2xl bg-surface-2 p-3 text-[14px] leading-snug text-label-2">{note}</p>}
      <ul className="space-y-2">
        {items.map((item) => {
          const t = itemTotals(item);
          return (
            <li key={item.id} className="rounded-2xl bg-surface-2 p-3.5" data-testid="ai-item">
              <div className="flex items-start gap-2">
                <input
                  value={item.name}
                  onChange={(e) => change(item.id, { name: e.target.value })}
                  placeholder="What is it?"
                  aria-label="Item name"
                  className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none placeholder:text-label-3"
                />
                <button type="button" onClick={() => setItems((l) => l.filter((x) => x.id !== item.id))} aria-label={`Remove ${item.name || "item"}`} className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-label-3 active:bg-surface-3">
                  <X size={17} />
                </button>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px]">
                {item.manual ? (
                  <span className="rounded-full bg-surface-3 px-2 py-0.5 text-label-2">added by you</span>
                ) : (
                  <>
                    <span className={cn("rounded-full px-2 py-0.5", CONFIDENCE[item.confidence].className)}>{CONFIDENCE[item.confidence].label}</span>
                    <span className="rounded-full bg-surface-3 px-2 py-0.5 text-label-2" title={item.usdaName ?? undefined}>
                      {item.source === "usda" ? "USDA nutrients" : "AI nutrients"}
                    </span>
                  </>
                )}
              </div>
              {item.note && <p className="mt-1.5 text-[13px] leading-snug text-label-3">{item.note}</p>}

              {item.manual ? (
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {(["kcal", "protein", "carbs", "fat"] as const).map((k) => (
                    <label key={k} className="text-center">
                      <span className="block text-[11px] uppercase tracking-wide text-label-3">{k === "kcal" ? "kcal" : `${k} g`}</span>
                      <input
                        inputMode="decimal"
                        aria-label={`${k} for ${item.name || "item"}`}
                        value={item.per100[k] ? String(item.per100[k]) : ""}
                        onChange={(e) => {
                          const v = Number.parseFloat(e.target.value.replace(",", "."));
                          change(item.id, { per100: { ...item.per100, [k]: Number.isFinite(v) && v >= 0 ? v : 0 } });
                        }}
                        className="mt-1 h-10 w-full rounded-lg bg-surface-3 text-center text-[16px] outline-none focus:ring-2 focus:ring-brand"
                      />
                    </label>
                  ))}
                </div>
              ) : (
                <div className="mt-3 flex items-center gap-2">
                  <button type="button" aria-label={`10 g less ${item.name}`} onClick={() => change(item.id, { grams: Math.max(1, item.grams - 10) })} className="grid size-10 place-items-center rounded-full bg-surface-3 text-label-2">
                    <Minus size={17} />
                  </button>
                  <label className="flex items-baseline gap-1">
                    <input
                      inputMode="numeric"
                      aria-label={`Grams of ${item.name}`}
                      value={String(item.grams)}
                      onChange={(e) => {
                        const v = Number.parseInt(e.target.value.replace(/\D/g, ""), 10);
                        change(item.id, { grams: Number.isFinite(v) ? Math.min(5000, v) : 0 });
                      }}
                      className="tabular h-10 w-16 rounded-lg bg-surface-3 text-center text-[16px] outline-none focus:ring-2 focus:ring-brand"
                      data-testid="ai-grams"
                    />
                    <span className="text-[14px] text-label-2">g</span>
                  </label>
                  <button type="button" aria-label={`10 g more ${item.name}`} onClick={() => change(item.id, { grams: item.grams + 10 })} className="grid size-10 place-items-center rounded-full bg-surface-3 text-label-2">
                    <Plus size={17} />
                  </button>
                  <span className="ml-auto text-right">
                    <span className="tabular block text-[17px] font-semibold" data-testid="ai-item-kcal">
                      {formatKcal(t.kcal)} kcal
                    </span>
                    <span className="tabular block text-[12px] text-label-3">
                      P {Math.round(t.protein)} · C {Math.round(t.carbs)} · F {Math.round(t.fat)}
                    </span>
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={addManual} className="flex h-11 items-center gap-1.5 px-1 text-[15px] font-semibold text-brand" data-testid="ai-add-item">
        <Plus size={17} aria-hidden /> Add something it missed
      </button>

      {meal.slots.length > 0 && <MealChips slots={meal.slots} value={meal.value} onChange={meal.onChange} />}

      <div className="flex items-baseline justify-between px-1">
        <span className="text-[15px] text-label-2">
          Total <Jp>合計</Jp>
        </span>
        <span className="tabular text-[22px] font-semibold" data-testid="ai-total">
          {formatKcal(total)} kcal
        </span>
      </div>
      <PrimaryButton type="button" disabled={busy || items.filter((i) => i.name.trim()).length === 0} onClick={() => onLog(items)} data-testid="ai-log">
        {busy ? "Logging…" : `Log ${items.length} ${items.length === 1 ? "item" : "items"}${dayLabel ? ` to ${dayLabel}` : ""}`}
      </PrimaryButton>
      <p className="text-center text-[12px] text-label-3" data-testid="ai-remaining">
        {remaining} AI {remaining === 1 ? "request" : "requests"} left today
      </p>
    </div>
  );
}
