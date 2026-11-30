"use client";

import { LoaderCircle, PenLine, ScanBarcode, Search, X, Zap } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useScrollLock } from "@/components/hooks/useScrollLock";
import { overlayStyle, useVisualViewport } from "@/components/hooks/useVisualViewport";
import { useDebounced } from "@/components/hooks/useDebounced";
import { Jp } from "@/components/ui/Jp";
import { useToast } from "@/components/ui/Toast";
import {
  lookupBarcode,
  useFavoriteFoods,
  useLogActions,
  useMealSlots,
  useMyFoodSearch,
  useOffSearch,
  useRecentFoods,
  useSavedMeals,
  useUsdaSearch,
} from "@/lib/data/hooks";
import type { SavedMeal } from "@/lib/data/foods";
import { dayTitle } from "@/lib/dates";
import { buildFoodEntry, buildQuickEntry, entriesFromSavedMeal, type EntrySource, type LogEntry, type QuickAddInput } from "@/lib/food/entries";
import { formatKcal } from "@/lib/food/nutrition";
import { barcodeCandidates } from "@/lib/food/off";
import type { Food, FoodData, FoodHit } from "@/lib/food/types";
import { pickMealSlot } from "@/lib/meals";
import { errorText, isNetworkError } from "@/lib/offline/outbox";
import { CustomFoodSheet, type CustomFoodPrefill } from "./CustomFoodForm";
import { FoodRow } from "./FoodRow";
import { MealChips } from "./MealChips";
import { PortionSheet } from "./PortionSheet";
import { QuickAddSheet } from "./QuickAddSheet";
import { Scanner } from "./Scanner";

export interface AddRequest {
  key: number;
  mode?: "search" | "scan" | "quick";
  mealSlotId?: string | null;
}

/** Full-screen "Add food": search, recents, favorites, saved meals, scan, quick add, my own foods. */
export function AddFlow({ request, date, today, onClose }: { request: AddRequest | null; date: string | null; today: string | null; onClose: () => void }) {
  return (
    // mode="wait": a new "Add food" opens only once the previous one has slid away.
    <AnimatePresence mode="wait">{request && date && <AddFlowPanel key={request.key} request={request} date={date} today={today} onClose={onClose} />}</AnimatePresence>
  );
}

type Picked = { food: FoodData | Food; source: EntrySource };

function isSaved(food: FoodData | Food): food is Food {
  return "id" in food && typeof food.id === "string";
}

function AddFlowPanel({ request, date, today, onClose }: { request: AddRequest; date: string; today: string | null; onClose: () => void }) {
  const toast = useToast();
  const viewport = useVisualViewport();
  const searchInput = useRef<HTMLInputElement>(null);
  useScrollLock(true);
  // Focus search right away (still inside the tap, so iPhone opens the keyboard),
  // without letting the browser scroll anything.
  useLayoutEffect(() => {
    if (request.mode !== "scan" && request.mode !== "quick") searchInput.current?.focus({ preventScroll: true });
  }, [request.mode]);
  const actions = useLogActions();
  const slots = useMealSlots();
  const mealSlots = slots.data ?? [];
  const [mealId, setMealId] = useState<string | null>(request.mealSlotId ?? null);
  const effectiveMealId = mealId ?? pickMealSlot(mealSlots, new Date())?.id ?? null;
  const mealName = mealSlots.find((s) => s.id === effectiveMealId)?.name ?? "your log";

  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase().replace(/\s+/g, " ");
  const usdaQuery = useDebounced(query, 350);
  const pausedQuery = useDebounced(query, 900);
  const [submittedQuery, setSubmittedQuery] = useState("");
  // Open Food Facts limits searches, so only search it when I pause typing or press Search.
  const offQuery = submittedQuery === query || pausedQuery === query ? query : "";

  const [scanning, setScanning] = useState(request.mode === "scan");
  const [quickOpen, setQuickOpen] = useState(request.mode === "quick");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [pickedFavorite, setPickedFavorite] = useState(false);
  const [custom, setCustom] = useState<{ prefill: CustomFoodPrefill; note: string | null; copiedFromId: string | null } | null>(null);
  const [lookingUp, setLookingUp] = useState<string | null>(null);
  const [added, setAdded] = useState(0);

  const recent = useRecentFoods();
  const favorites = useFavoriteFoods();
  const savedMeals = useSavedMeals();
  const mine = useMyFoodSearch(query);
  const usda = useUsdaSearch(usdaQuery.length >= 2 && usdaQuery === query ? usdaQuery : "");
  const off = useOffSearch(offQuery, offQuery.length >= 3);

  const pick = useCallback((food: FoodData | Food, source: EntrySource) => {
    setPicked({ food, source });
    setPickedFavorite(isSaved(food) ? food.isFavorite : false);
  }, []);

  const afterLog = (entries: LogEntry[]) => {
    const kcal = entries.reduce((t, e) => t + e.kcal, 0);
    setAdded((n) => n + entries.length);
    toast(`Added to ${mealName} · ${formatKcal(kcal)} kcal`, {
      action: { label: "Undo", onClick: () => void actions.remove(entries).catch(() => toast("Couldn't undo. Delete it from Today.", { tone: "error" })) },
    });
  };

  const logPicked = async (amount: number, unitId: string) => {
    if (!picked) return;
    let food: FoodData | Food = picked.food;
    let foodId: string | null = isSaved(food) ? food.id : null;
    if (!isSaved(food)) {
      try {
        const saved = await actions.ensureFood(food);
        food = saved;
        foodId = saved.id;
      } catch (e) {
        // No signal: log it anyway. The entry keeps its own copy of the nutrients and
        // syncs later; the food just won't show under "Recent" this time.
        if (!isNetworkError(e)) throw e;
      }
    }
    const entry = buildFoodEntry({ id: crypto.randomUUID(), food, foodId, amount, unitId, date, mealSlotId: effectiveMealId, source: picked.source });
    await actions.add([entry]);
    setPicked(null);
    afterLog([entry]);
  };

  const toggleFavorite = async () => {
    if (!picked) return;
    const next = !pickedFavorite;
    setPickedFavorite(next);
    try {
      const original = picked.food;
      const food = isSaved(original) ? original : await actions.ensureFood(original);
      // Only update the sheet if it's still showing this food (it may have been closed meanwhile).
      if (!isSaved(original)) setPicked((current) => (current?.food === original ? { ...current, food } : current));
      await actions.setFavorite({ foodId: food.id, value: next });
    } catch {
      setPickedFavorite(!next);
      toast("Couldn't save the favorite. Try again.", { tone: "error" });
    }
  };

  const logQuick = async (input: QuickAddInput) => {
    const entry = buildQuickEntry({ id: crypto.randomUUID(), input, date, mealSlotId: effectiveMealId });
    await actions.add([entry]);
    setQuickOpen(false);
    afterLog([entry]);
  };

  const logSavedMeal = async (meal: SavedMeal) => {
    const entries = entriesFromSavedMeal(meal.items, { date, mealSlotId: effectiveMealId }, () => crypto.randomUUID());
    try {
      await actions.add(entries);
      afterLog(entries);
    } catch {
      toast("Couldn't add that meal. Check your connection.", { tone: "error" });
    }
  };

  /** A barcode from the scanner, typed in, or a search result without nutrition. */
  const findBarcode = async (code: string, fallback?: { name?: string; brand?: string | null }) => {
    setScanning(false);
    setLookingUp(code);
    try {
      const candidates = barcodeCandidates(code);
      let mineFound: Food | null;
      try {
        mineFound = await actions.findFoodByBarcode(candidates);
      } catch (e) {
        if (!isNetworkError(e)) throw e;
        // No signal: a product I've logged before is still on the phone.
        mineFound = actions.cachedFoodByBarcode(candidates);
        if (!mineFound) throw e;
      }
      if (mineFound) return pick(mineFound, "barcode");
      const found = await lookupBarcode(code);
      if (found) return pick(found, fallback ? "search" : "barcode");
      setCustom({
        prefill: { barcode: candidates[0] ?? code, name: fallback?.name, brand: fallback?.brand ?? null },
        note: fallback
          ? "Open Food Facts doesn't list nutrition for this product. Copy it from the label once and it's saved for next time."
          : "We couldn't find this barcode. Add it from the label once, and next time you scan it, it's found instantly.",
        copiedFromId: null,
      });
    } catch (e) {
      toast(errorText(e, "Couldn't look that up. Try again.", "No internet right now: new barcodes need a connection. For now, use Quick add."), { tone: "error" });
    } finally {
      setLookingUp(null);
    }
  };

  const selectHit = (hit: FoodHit, source: EntrySource) => {
    if (hit.needsLookup && hit.barcode) void findBarcode(hit.barcode, { name: hit.name, brand: hit.brand });
    else pick(hit, source);
  };

  const saveCustom = async (food: FoodData) => {
    const saved = await actions.ensureFood(food, custom?.copiedFromId ?? null);
    setCustom(null);
    pick(saved, "custom");
  };

  const onSubmitSearch = (e: FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(query);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const favoriteIds = new Set((favorites.data ?? []).map((f) => f.id));
  const searching = query.length >= 2;

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col bg-bg"
      style={overlayStyle(viewport)}
      // A short rise + fade (not a slide from off-screen): the search box is already
      // on screen when it gets focus, so iPhone Safari doesn't scroll to "find" it.
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 28 }}
      transition={{ type: "spring", stiffness: 420, damping: 36 }}
      role="dialog"
      aria-label="Add food"
      data-testid="add-flow"
    >
      <header className="space-y-3 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <div className="flex items-center gap-2">
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-10 place-items-center rounded-full bg-surface text-label-2">
            <X size={20} />
          </button>
          <h1 className="flex-1 font-serif text-[22px] font-semibold">
            Add food <Jp className="ml-1">追加</Jp>
            {today && date !== today && <span className="ml-2 align-middle text-[13px] font-normal text-label-2">for {dayTitle(date, today)}</span>}
          </h1>
          {added > 0 && (
            <button type="button" onClick={onClose} className="h-10 rounded-full bg-brand px-4 text-[15px] font-semibold text-on-accent" data-testid="add-done">
              Done · {added}
            </button>
          )}
        </div>
        {mealSlots.length > 0 && <MealChips slots={mealSlots} value={effectiveMealId} onChange={setMealId} />}
        <form onSubmit={onSubmitSearch} role="search" className="relative">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-label-3" aria-hidden />
          <input
            type="search"
            enterKeyHint="search"
            aria-label="Search foods"
            placeholder="Search foods or brands"
            ref={searchInput}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-12 w-full rounded-2xl bg-surface pl-11 pr-10 text-[17px] outline-none ring-1 ring-hairline placeholder:text-label-3 focus:ring-2 focus:ring-brand [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-label-3">
              <X size={16} />
            </button>
          )}
        </form>
        <div className="flex gap-2">
          <ActionChip icon={ScanBarcode} label="Scan" color="var(--color-kcal)" onClick={() => setScanning(true)} />
          <ActionChip icon={Zap} label="Quick add" color="var(--color-carbs)" onClick={() => setQuickOpen(true)} />
          <ActionChip icon={PenLine} label="New food" color="var(--color-fat)" onClick={() => setCustom({ prefill: {}, note: null, copiedFromId: null })} />
        </div>
      </header>

      <main className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+2rem)]">
        {lookingUp && (
          <p className="flex items-center gap-2 rounded-2xl bg-surface p-4 text-[15px] text-label-2" role="status">
            <LoaderCircle size={18} className="animate-spin" aria-hidden /> Looking up {lookingUp}…
          </p>
        )}

        {!searching ? (
          <>
            {(savedMeals.data?.length ?? 0) > 0 && (
              <Section title="Saved meals" jp="定番">
                {savedMeals.data!.map((m) => (
                  <li key={m.id}>
                    <button type="button" onClick={() => logSavedMeal(m)} className="flex w-full items-center gap-3 px-3 py-3 text-left active:bg-surface-2" data-testid="saved-meal-row">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px]">{m.name}</span>
                        <span className="block truncate text-[13px] text-label-3">
                          {m.items.length} {m.items.length === 1 ? "item" : "items"} · {formatKcal(m.items.reduce((t, i) => t + i.kcal, 0))} kcal
                        </span>
                      </span>
                      <span className="text-[14px] font-semibold text-brand">Add</span>
                    </button>
                  </li>
                ))}
              </Section>
            )}
            {(favorites.data?.length ?? 0) > 0 && (
              <Section title="Favorites" jp="お気に入り">
                {favorites.data!.map((f) => (
                  <FoodRow key={f.id} food={f} favorite onSelect={() => pick(f, "favorite")} testId="favorite-row" />
                ))}
              </Section>
            )}
            {(recent.data?.length ?? 0) > 0 ? (
              <Section title="Recent" jp="最近">
                {recent.data!.map((f) => (
                  <FoodRow key={f.id} food={f} favorite={favoriteIds.has(f.id)} onSelect={() => pick(f, "recent")} testId="recent-row" />
                ))}
              </Section>
            ) : (
              !recent.isLoading && (
                <div className="rounded-2xl bg-surface p-6 text-center text-[15px] leading-snug text-label-2 ring-1 ring-hairline" data-testid="add-empty">
                  Search above, or scan a barcode, to log your first food. Foods you log show up here for one-tap re-logging.
                </div>
              )
            )}
          </>
        ) : (
          <>
            <ResultSection title="My foods" jp="自分の食品" loading={mine.isLoading} error={null} foods={mine.data ?? []} hideWhenEmpty>
              {(f) => <FoodRow key={f.id} food={f} favorite={f.isFavorite} onSelect={() => pick(f, "search")} testId="my-food-row" />}
            </ResultSection>
            <ResultSection title="Generic foods" jp="一般食品" loading={usda.isFetching || (usdaQuery !== query)} error={usda.error ? errorText(usda.error, "Couldn't search.", "Search needs a connection. Recent foods and favorites still work.") : null} foods={usda.data ?? []} emptyText="No generic matches.">
              {(f) => <FoodRow key={`usda-${f.externalId}`} food={f} onSelect={() => pick(f, "search")} testId="usda-row" />}
            </ResultSection>
            <ResultSection
              title="Products"
              jp="商品"
              loading={off.isFetching}
              error={off.error ? errorText(off.error, "Couldn't search.", "Search needs a connection.") : null}
              foods={off.data ?? []}
              emptyText={offQuery ? "No products found. Try other words, scan it, or add it yourself." : query.length < 3 ? "Type a few more letters." : "Searching when you stop typing…"}
            >
              {(f) => <FoodRow key={`off-${f.externalId}`} food={f} loading={lookingUp === f.barcode} onSelect={() => selectHit(f, "search")} testId="off-row" />}
            </ResultSection>
          </>
        )}
      </main>

      <AnimatePresence>{scanning && <Scanner onDetected={(code) => void findBarcode(code)} onClose={() => setScanning(false)} />}</AnimatePresence>

      <PortionSheet
        open={!!picked}
        onClose={() => setPicked(null)}
        food={picked?.food ?? null}
        isFavorite={pickedFavorite}
        onToggleFavorite={toggleFavorite}
        mealSlots={mealSlots}
        mealSlotId={effectiveMealId}
        onMealChange={setMealId}
        submitLabel={`Log to ${mealName}`}
        onSubmit={logPicked}
        onEditValues={
          picked
            ? () => {
                const f = picked.food;
                setPicked(null);
                setCustom({
                  prefill: { name: f.name, brand: f.brand, barcode: f.barcode, basis: f.basis, per100: f.per100, servingG: f.servingG, servingLabel: f.servingLabel },
                  note: f.source === "custom" ? null : "This saves your own corrected copy. The original stays as it is.",
                  copiedFromId: isSaved(f) ? f.id : null,
                });
              }
            : undefined
        }
      />

      <QuickAddSheet
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        mealSlots={mealSlots}
        mealSlotId={effectiveMealId}
        onMealChange={setMealId}
        submitLabel={`Log to ${mealName}`}
        onSubmit={logQuick}
      />

      <CustomFoodSheet open={!!custom} onClose={() => setCustom(null)} prefill={custom?.prefill ?? null} note={custom?.note} onSave={saveCustom} />
    </motion.div>
  );
}

function ActionChip({ icon: Icon, label, color, onClick }: { icon: typeof Search; label: string; color: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-surface text-[14px] ring-1 ring-hairline active:bg-surface-2">
      <Icon size={17} color={color} aria-hidden /> {label}
    </button>
  );
}

function Section({ title, jp, children }: { title: string; jp?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 flex items-baseline gap-2 px-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-2">
        {title}
        {jp && <Jp className="normal-case">{jp}</Jp>}
      </h2>
      <ul className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface ring-1 ring-hairline">{children}</ul>
    </section>
  );
}

function ResultSection<T extends FoodHit>({
  title,
  jp,
  loading,
  error,
  foods,
  emptyText,
  hideWhenEmpty,
  children,
}: {
  title: string;
  jp: string;
  loading: boolean;
  error: string | null;
  foods: T[];
  emptyText?: string;
  hideWhenEmpty?: boolean;
  children: (food: T) => ReactNode;
}) {
  if (hideWhenEmpty && !loading && foods.length === 0) return null;
  return (
    <Section title={title} jp={jp}>
      {foods.map((f) => children(f))}
      {foods.length === 0 && (
        <li className="flex items-center gap-2 px-3 py-3 text-[14px] text-label-3">
          {loading ? (
            <>
              <LoaderCircle size={16} className="animate-spin" aria-hidden /> Searching…
            </>
          ) : error ? (
            <span className="text-danger">{error}</span>
          ) : (
            emptyText
          )}
        </li>
      )}
    </Section>
  );
}
