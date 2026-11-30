"use client";

import { ChevronLeft, ChevronRight, Dumbbell, Footprints } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useLog } from "@/components/food/LogProvider";
import { MealCard } from "@/components/food/MealCard";
import { MealMenuSheet } from "@/components/food/MealMenuSheet";
import { PortionSheet } from "@/components/food/PortionSheet";
import { QuickAddSheet } from "@/components/food/QuickAddSheet";
import { InstallHint } from "@/components/pwa/InstallHint";
import { DayComplete } from "@/components/score/DayComplete";
import { WeekCard } from "@/components/score/WeekCard";
import { Card } from "@/components/ui/Card";
import { EnsoRing } from "@/components/ui/EnsoRing";
import { Jp } from "@/components/ui/Jp";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import { useDayStatuses, useGoalActions, useGoals, useScoreData } from "@/lib/data/goal-hooks";
import { goalFor } from "@/lib/data/goals";
import { useDayEntries, useLogActions, useMealSlots } from "@/lib/data/hooks";
import { addDays, dayTitle, fromIsoDate } from "@/lib/dates";
import { buildFoodEntry, copyEntries, type LogEntry } from "@/lib/food/entries";
import { formatGrams, formatKcal, sumAmounts } from "@/lib/food/nutrition";
import type { Food } from "@/lib/food/types";
import type { MealSlot } from "@/lib/meals";

const MACROS = [
  { key: "protein", label: "Protein", jp: "たんぱく質", color: "var(--color-protein)" },
  { key: "carbs", label: "Carbs", jp: "炭水化物", color: "var(--color-carbs)" },
  { key: "fat", label: "Fat", jp: "脂質", color: "var(--color-fat)" },
] as const;

/** Shown before the database is connected (setup not finished). */
const PLACEHOLDER_SLOTS: MealSlot[] = ["Breakfast", "Lunch", "Dinner", "Snacks"].map((name, i) => ({ id: `placeholder-${i}`, name, sort_order: i }));

export function TodayView() {
  const { status } = useAuth();
  const { date, today, setDate, openAdd } = useLog();
  const toast = useToast();
  const actions = useLogActions();
  const slotsQuery = useMealSlots();
  const day = useDayEntries(date);
  const yesterday = useDayEntries(date ? addDays(date, -1) : null);
  const goals = useGoals();
  const statuses = useDayStatuses(date, date);
  const scoreData = useScoreData(today);
  const { setDayStatus } = useGoalActions();

  const [editing, setEditing] = useState<{ entry: LogEntry; food: Food | null } | null>(null);
  const [editMeal, setEditMeal] = useState<string | null>(null);
  const [menuSlot, setMenuSlot] = useState<MealSlot | null>(null);

  const connected = status !== "not-configured";
  const slots = connected ? (slotsQuery.data ?? []) : PLACEHOLDER_SLOTS;
  const entries = day.data ?? [];
  const totals = sumAmounts(entries.map((e) => ({ kcal: e.kcal, protein: e.protein_g, carbs: e.carbs_g, fat: e.fat_g })));
  const knownSlotIds = new Set(slots.map((s) => s.id));
  const unassigned = entries.filter((e) => !e.meal_slot_id || !knownSlotIds.has(e.meal_slot_id));
  const goal = date && goals.data ? goalFor(goals.data, date) : null;
  const target = goal ? { kcal: goal.kcal, protein: goal.protein_g, carbs: goal.carbs_g, fat: goal.fat_g } : null;
  const left = target ? target.kcal - totals.kcal : 0;
  const dayStatus = statuses.data?.find((s) => s.log_date === date)?.status ?? null;

  // The date is only known once running on the phone (never while the page is pre-built).
  const dateObj = date ? fromIsoDate(date) : null;
  const eyebrow = dateObj ? new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short" }).format(dateObj) : " ";
  const jpWeekday = dateObj ? new Intl.DateTimeFormat("ja-JP", { weekday: "long" }).format(dateObj) : "";
  const title = date && today ? dayTitle(date, today) : "Today";

  const deleteEntry = async (entry: LogEntry) => {
    try {
      await actions.remove([entry]);
      toast(`Deleted ${entry.name}`, { action: { label: "Undo", onClick: () => void actions.add([entry]) } });
    } catch {
      toast("Couldn't delete. Check your connection.", { tone: "error" });
    }
  };

  const openEntry = async (entry: LogEntry) => {
    let food: Food | null = null;
    if (entry.food_id) food = await actions.fetchFood(entry.food_id).catch(() => null);
    setEditMeal(entry.meal_slot_id);
    setEditing({ entry, food });
  };

  const closeEdit = () => setEditing(null);
  const editingSlotName = slots.find((s) => s.id === editMeal)?.name;
  const yesterdayFor = (slot: MealSlot) => (yesterday.data ?? []).filter((e) => e.meal_slot_id === slot.id);

  return (
    <>
      <PageHeader
        title={title}
        kanji="今日"
        eyebrow={
          <span className="flex items-baseline gap-2">
            {eyebrow}
            {jpWeekday && <Jp className="whitespace-nowrap normal-case">{jpWeekday}</Jp>}
          </span>
        }
        right={
          date && (
            <div className="mb-1 flex gap-1">
              <button type="button" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day" className="grid size-10 place-items-center rounded-full bg-surface text-label-2 active:bg-surface-2">
                <ChevronLeft size={20} />
              </button>
              <button type="button" onClick={() => setDate(addDays(date, 1))} aria-label="Next day" className="grid size-10 place-items-center rounded-full bg-surface text-label-2 active:bg-surface-2">
                <ChevronRight size={20} />
              </button>
            </div>
          )
        }
      />

      <div className="space-y-4">
        {today && date !== today && (
          <button type="button" onClick={() => setDate(null)} className="-mt-2 text-[15px] text-brand" data-testid="back-to-today">
            ← Back to today
          </button>
        )}
        <InstallHint variant="banner" />

        <Card className="flex flex-col items-center pb-5 pt-6">
          <EnsoRing
            progress={target ? totals.kcal / target.kcal : 0}
            size={216}
            width={24}
            color={target && left < 0 ? "var(--color-gym)" : "var(--color-kcal)"}
            trackOpacity={0.17}
            label={target ? `${formatKcal(totals.kcal)} of ${formatKcal(target.kcal)} kcal eaten` : `${formatKcal(totals.kcal)} kcal eaten`}
          >
            {target ? (
              <div>
                <p className={`tabular font-serif text-[42px] font-medium leading-none ${left < 0 ? "text-gym" : ""}`} data-testid="day-left">
                  {left < 0 ? `+${formatKcal(-left)}` : formatKcal(left)}
                </p>
                <p className="mt-2 text-[12px] uppercase tracking-[0.18em] text-label-2">{left < 0 ? "kcal over" : "kcal left"}</p>
                <Jp className="mt-1 block">{left < 0 ? "超過" : "残り"}</Jp>
                <p className="mt-2 text-[13px] text-label-3">
                  <span className="tabular" data-testid="day-kcal">{formatKcal(totals.kcal)}</span> of {formatKcal(target.kcal)}
                </p>
              </div>
            ) : (
              <div>
                <p className="tabular font-serif text-[42px] font-medium leading-none" data-testid="day-kcal">
                  {formatKcal(totals.kcal)}
                </p>
                <p className="mt-2 text-[12px] uppercase tracking-[0.18em] text-label-2">kcal eaten</p>
                <Jp className="mt-1 block">摂取</Jp>
              </div>
            )}
          </EnsoRing>
          <div className="mt-6 grid w-full grid-cols-3 gap-3">
            {MACROS.map((m) => (
              <div key={m.key}>
                <p className="text-[13px] font-semibold" style={{ color: m.color }}>
                  {m.label}
                </p>
                <p className="tabular text-[15px]">
                  <span data-testid={`day-${m.key}`}>{formatGrams(totals[m.key])} g</span>
                  {target && <span className="text-[13px] text-label-3"> / {target[m.key]}</span>}
                </p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ background: `color-mix(in srgb, ${m.color} 18%, transparent)` }}>
                  <div
                    className="h-full rounded-full transition-[width] duration-700"
                    style={{ background: m.color, width: target && target[m.key] > 0 ? `${Math.min(100, (totals[m.key] / target[m.key]) * 100)}%` : "0%" }}
                  />
                </div>
                <Jp className="mt-1.5 block text-[11px]">{m.jp}</Jp>
              </div>
            ))}
          </div>
          {connected && goals.data && !target && (
            <p className="mt-4 text-center text-[13px] text-label-3">No targets for this day: they start from the day you set them.</p>
          )}
        </Card>

        {connected && <WeekCard data={scoreData} />}

        <div className="grid grid-cols-2 gap-3">
          <Card className="flex items-center gap-3">
            <EnsoRing progress={0} size={48} width={7} seed={5} color="var(--color-steps)" trackOpacity={0.3} label="Steps: none yet">
              <Footprints size={17} strokeWidth={1.8} className="text-steps" aria-hidden />
            </EnsoRing>
            <div>
              <p className="text-[13px] font-semibold text-steps">
                Steps <Jp>歩数</Jp>
              </p>
              <p className="tabular text-[17px] font-semibold">—</p>
            </div>
          </Card>
          <Card className="flex items-center gap-3">
            <EnsoRing progress={0} size={48} width={7} seed={9} color="var(--color-gym)" trackOpacity={0.3} label="Gym: no workout yet">
              <Dumbbell size={17} strokeWidth={1.8} className="text-gym" aria-hidden />
            </EnsoRing>
            <div>
              <p className="text-[13px] font-semibold text-gym">
                Gym <Jp>稽古</Jp>
              </p>
              <p className="text-[15px] text-label-2">No workout</p>
            </div>
          </Card>
        </div>

        <section aria-label="Meals" className="space-y-3">
          {connected && slotsQuery.isLoading
            ? [0, 1, 2, 3].map((i) => <div key={i} className="h-[68px] animate-pulse rounded-[var(--radius-card)] bg-surface" />)
            : slots.map((slot) => (
                <MealCard
                  key={slot.id}
                  name={slot.name}
                  disabled={!connected}
                  entries={entries.filter((e) => e.meal_slot_id === slot.id)}
                  onAdd={() => openAdd({ mealSlotId: slot.id })}
                  onMenu={() => setMenuSlot(slot)}
                  onEdit={openEntry}
                  onDelete={deleteEntry}
                />
              ))}
          {unassigned.length > 0 && <MealCard name="Other" entries={unassigned} onAdd={() => openAdd()} onEdit={openEntry} onDelete={deleteEntry} />}
        </section>

        {connected && date && today && !statuses.isLoading && (
          <DayComplete
            date={date}
            today={today}
            entries={entries.length}
            status={dayStatus}
            onChange={(next) =>
              void setDayStatus({ date, status: next }).catch(() => toast("Couldn't save that. Check your connection.", { tone: "error" }))
            }
          />
        )}
      </div>

      {/* Editing an entry made from a food: change amount, unit or meal. */}
      <PortionSheet
        open={!!editing?.food}
        onClose={closeEdit}
        food={editing?.food ?? null}
        initial={editing ? { amount: editing.entry.amount, unitId: editing.entry.unit } : undefined}
        mealSlots={slots}
        mealSlotId={editMeal}
        onMealChange={setEditMeal}
        submitLabel="Save"
        onSubmit={async (amount, unitId) => {
          if (!editing?.food) return;
          const rebuilt = buildFoodEntry({
            id: editing.entry.id,
            food: editing.food,
            foodId: editing.food.id,
            amount,
            unitId,
            date: editing.entry.log_date,
            mealSlotId: editMeal,
            source: editing.entry.source,
            now: new Date(editing.entry.created_at),
          });
          await actions.update(rebuilt);
          closeEdit();
          toast(`Saved · ${formatKcal(rebuilt.kcal)} kcal${editingSlotName ? ` in ${editingSlotName}` : ""}`);
        }}
        onDelete={() => {
          const entry = editing!.entry;
          closeEdit();
          void deleteEntry(entry);
        }}
      />

      {/* Editing a quick add (or anything without a saved food): edit the numbers directly. */}
      <QuickAddSheet
        open={!!editing && !editing.food}
        onClose={closeEdit}
        initial={editing ? { name: editing.entry.name, kcal: editing.entry.kcal, protein: editing.entry.protein_g, carbs: editing.entry.carbs_g, fat: editing.entry.fat_g } : undefined}
        mealSlots={slots}
        mealSlotId={editMeal}
        onMealChange={setEditMeal}
        submitLabel="Save"
        onSubmit={async (input) => {
          if (!editing) return;
          await actions.update({
            ...editing.entry,
            name: input.name.trim() || editing.entry.name,
            kcal: input.kcal,
            protein_g: input.protein ?? 0,
            carbs_g: input.carbs ?? 0,
            fat_g: input.fat ?? 0,
            meal_slot_id: editMeal,
          });
          closeEdit();
          toast("Saved");
        }}
        onDelete={() => {
          const entry = editing!.entry;
          closeEdit();
          void deleteEntry(entry);
        }}
      />

      {menuSlot && date && (
        <MealMenuSheet
          mealName={menuSlot.name}
          open
          onClose={() => setMenuSlot(null)}
          yesterdayCount={yesterdayFor(menuSlot).length}
          yesterdayKcal={yesterdayFor(menuSlot).reduce((t, e) => t + e.kcal, 0)}
          canSave={entries.some((e) => e.meal_slot_id === menuSlot.id)}
          onCopyYesterday={async () => {
            const copies = copyEntries(yesterdayFor(menuSlot), { date, mealSlotId: menuSlot.id }, () => crypto.randomUUID());
            await actions.add(copies);
            toast(`Copied ${copies.length} ${copies.length === 1 ? "item" : "items"} · ${formatKcal(copies.reduce((t, e) => t + e.kcal, 0))} kcal`, {
              action: { label: "Undo", onClick: () => void actions.remove(copies) },
            });
          }}
          onSave={async (name) => {
            await actions.saveMeal({ name, entries: entries.filter((e) => e.meal_slot_id === menuSlot.id) });
            toast(`Saved "${name}"`);
          }}
        />
      )}
    </>
  );
}
