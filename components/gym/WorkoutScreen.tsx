"use client";

import { Check, ChevronDown, ChevronUp, Ellipsis, Plus, StickyNote, Timer, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useScrollLock } from "@/components/hooks/useScrollLock";
import { overlayStyle, useVisualViewport } from "@/components/hooks/useVisualViewport";
import { Jp } from "@/components/ui/Jp";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";
import { dayTitle } from "@/lib/dates";
import {
  addExercise,
  addSet,
  adjustRest,
  moveExercise,
  progress,
  removeExercise,
  removeSet,
  restLeft,
  setExerciseNotes,
  stopRest,
  toggleSet,
  updateSet,
  type Draft,
  type DraftExercise,
  type DraftSet,
} from "@/lib/gym-draft";
import { formatClock, fromHistory, lastSession, MUSCLES, type Exercise, type HistorySet } from "@/lib/gym";
import { playChime, unlockChime } from "./chime";
import { ExercisePicker } from "./ExercisePicker";

const newId = () => crypto.randomUUID();

/** Ticks every second while mounted (for the workout clock and the rest timer). */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    const wake = () => setNow(Date.now());
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [intervalMs]);
  return now;
}

interface WorkoutScreenProps {
  draft: Draft;
  update: (fn: (d: Draft) => Draft) => void;
  exercises: Map<string, Exercise>;
  history: HistorySet[];
  restDefault: number;
  today: string;
  onMinimize: () => void;
  onFinish: () => void;
  onDiscard: () => void;
  saving: boolean;
}

/** The workout in progress (or a saved one being edited), full screen. */
export function WorkoutScreen({ draft, update, exercises, history, restDefault, today, onMinimize, onFinish, onDiscard, saving }: WorkoutScreenProps) {
  const viewport = useVisualViewport();
  useScrollLock(true);
  const toast = useToast();
  const now = useNow();
  const [picking, setPicking] = useState(false);
  const [menuFor, setMenuFor] = useState<DraftExercise | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const editing = draft.mode === "edit";
  const p = progress(draft);

  const pick = (e: Exercise) => {
    setPicking(false);
    const previous = lastSession(history, e.id, draft.id).map(fromHistory);
    update((d) => addExercise(d, { exerciseId: e.id, kind: e.kind, previous }, newId));
  };

  const toggle = (ex: DraftExercise, set: DraftSet) => {
    unlockChime();
    const result = toggleSet(draft, ex.id, set.id, new Date().toISOString(), restDefault);
    if (result.error) {
      toast(result.error, { tone: "error" });
      return;
    }
    update(() => (editing ? stopRest(result.draft) : result.draft));
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col bg-bg"
      style={overlayStyle(viewport)}
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 28 }}
      transition={{ type: "spring", stiffness: 420, damping: 36 }}
      role="dialog"
      aria-label={editing ? "Edit workout" : "Workout"}
      data-testid="workout-screen"
    >
      <header className="flex items-center gap-2 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <button type="button" onClick={onMinimize} aria-label={editing ? "Close" : "Minimize workout"} className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-label-2">
          <ChevronDown size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <input
            value={draft.name}
            onChange={(e) => update((d) => ({ ...d, name: e.target.value }))}
            placeholder="Workout"
            aria-label="Workout name"
            className="w-full truncate bg-transparent font-serif text-[22px] font-semibold outline-none placeholder:text-label"
          />
          <p className="tabular text-[13px] text-label-2" data-testid="workout-clock">
            {editing ? `Editing · ${dayTitle(draft.date, today)}` : formatClock((now - Date.parse(draft.startedAt)) / 1000)} · {p.done}/{p.total} sets
          </p>
        </div>
        <button type="button" onClick={onFinish} disabled={saving} className="h-10 shrink-0 rounded-full bg-gym px-4 text-[15px] font-semibold text-on-accent disabled:opacity-50" data-testid="finish-workout">
          {saving ? "Saving…" : editing ? "Save" : "Finish"}
        </button>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pb-40">
        {draft.exercises.length === 0 && (
          <p className="rounded-[var(--radius-card)] bg-surface px-5 py-8 text-center text-[15px] text-label-2 ring-1 ring-hairline">
            Add your first exercise. Last time&apos;s numbers show up in each set, so repeating a set is one tap.
          </p>
        )}
        {draft.exercises.map((ex) => (
          <ExerciseCard key={ex.id} ex={ex} exercise={exercises.get(ex.exerciseId)} update={update} onToggle={(s) => toggle(ex, s)} onMenu={() => setMenuFor(ex)} />
        ))}

        <button type="button" onClick={() => setPicking(true)} className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-surface text-[17px] font-semibold text-gym ring-1 ring-hairline active:bg-surface-2" data-testid="add-exercise">
          <Plus size={20} aria-hidden /> Add exercise
        </button>

        <label className="block">
          <span className="mb-1.5 block px-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-3">Notes</span>
          <textarea
            value={draft.notes}
            onChange={(e) => update((d) => ({ ...d, notes: e.target.value }))}
            rows={2}
            placeholder="How did it feel?"
            className="w-full rounded-2xl bg-surface px-4 py-3 text-[16px] outline-none ring-1 ring-hairline placeholder:text-label-3 focus:ring-2 focus:ring-brand"
          />
        </label>

        <button
          type="button"
          onClick={() => (confirmDiscard ? onDiscard() : setConfirmDiscard(true))}
          className="mx-auto flex h-11 items-center gap-1.5 text-[15px] text-danger"
          data-testid="discard-workout"
        >
          <Trash2 size={16} aria-hidden /> {confirmDiscard ? (editing ? "Tap again to drop the changes" : "Tap again to discard this workout") : editing ? "Cancel editing" : "Discard workout"}
        </button>
      </div>

      {draft.rest && !editing && <RestBar draft={draft} now={now} update={update} />}

      <ExercisePicker open={picking} onClose={() => setPicking(false)} onPick={pick} />
      <ExerciseMenu
        ex={menuFor}
        name={menuFor ? (exercises.get(menuFor.exerciseId)?.name ?? "Exercise") : ""}
        first={menuFor ? draft.exercises[0]?.id === menuFor.id : false}
        last={menuFor ? draft.exercises.at(-1)?.id === menuFor.id : false}
        onClose={() => setMenuFor(null)}
        update={update}
      />
    </motion.div>
  );
}

function ExerciseCard({ ex, exercise, update, onToggle, onMenu }: { ex: DraftExercise; exercise: Exercise | undefined; update: WorkoutScreenProps["update"]; onToggle: (s: DraftSet) => void; onMenu: () => void }) {
  const [openSet, setOpenSet] = useState<string | null>(null);
  const timed = ex.kind === "timed";
  const bodyweight = ex.kind === "bodyweight_reps";
  const muscle = exercise ? MUSCLES[exercise.muscle_group] : null;
  const cols = "grid grid-cols-[2rem_minmax(0,1fr)_4.25rem_4.25rem_2.75rem] items-center gap-2";

  return (
    <section className="rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline" aria-label={exercise?.name ?? "Exercise"} data-testid="workout-exercise">
      <div className="mb-2 flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-[17px] font-semibold">
          {exercise?.name ?? "Exercise"} {muscle && <Jp className="ml-1">{muscle.jp}</Jp>}
        </h2>
        <button type="button" onClick={onMenu} aria-label={`Options for ${exercise?.name ?? "exercise"}`} className="-mr-2 -mt-1 grid size-9 place-items-center rounded-full text-label-2 active:bg-surface-2">
          <Ellipsis size={20} />
        </button>
      </div>
      {ex.notes !== "" && (
        <textarea
          value={ex.notes}
          onChange={(e) => update((d) => setExerciseNotes(d, ex.id, e.target.value))}
          rows={1}
          placeholder="Note (e.g. seat height 4)"
          aria-label="Exercise note"
          className="mb-2 w-full resize-none rounded-xl bg-surface-2 px-3 py-2 text-[14px] outline-none placeholder:text-label-3"
        />
      )}

      <div className={cn(cols, "px-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-label-3")}>
        <span>Set</span>
        <span>Last</span>
        <span className="text-center">{timed ? "Time" : bodyweight ? "+kg" : "kg"}</span>
        <span className="text-center">{timed ? "km" : "Reps"}</span>
        <span className="sr-only">Done</span>
      </div>
      <ul className="space-y-1">
        {ex.sets.map((s, i) => {
          const prevText = s.prev ? (timed ? (s.prev.durationS != null ? formatClock(s.prev.durationS) : "—") : `${s.prev.weight != null ? `${Number(s.prev.weight)} × ` : "× "}${s.prev.reps ?? "—"}`) : "—";
          const field = "h-10 w-full rounded-lg bg-surface-2 text-center text-[16px] outline-none placeholder:text-label-3 focus:ring-2 focus:ring-brand disabled:opacity-100";
          return (
            <li key={s.id} data-testid="set-row">
              <div className={cn(cols, "rounded-xl px-1 py-0.5", s.done && "bg-steps/12")}>
                <button type="button" onClick={() => setOpenSet(openSet === s.id ? null : s.id)} aria-label={`Set ${i + 1} options`} className="tabular h-10 rounded-lg text-[15px] font-semibold text-label-2 active:bg-surface-2">
                  {i + 1}
                </button>
                <span className="tabular truncate text-[14px] text-label-3" data-testid="set-last">
                  {prevText}
                  {s.rpe != null && <span className="ml-1 text-label-2">@{s.rpe}</span>}
                </span>
                {timed ? (
                  <>
                    <input inputMode="numeric" aria-label={`Set ${i + 1} time`} placeholder={s.prev?.durationS != null ? formatClock(s.prev.durationS) : "m:ss"} value={s.time} onChange={(e) => update((d) => updateSet(d, ex.id, s.id, { time: e.target.value }))} className={field} />
                    <input inputMode="decimal" aria-label={`Set ${i + 1} distance in km`} placeholder={s.prev?.distanceM ? String(Number((s.prev.distanceM / 1000).toFixed(2))) : "—"} value={s.distance} onChange={(e) => update((d) => updateSet(d, ex.id, s.id, { distance: e.target.value }))} className={field} />
                  </>
                ) : (
                  <>
                    <input inputMode="decimal" aria-label={`Set ${i + 1} weight in kg`} placeholder={s.prev?.weight != null ? String(Number(s.prev.weight)) : bodyweight ? "—" : "kg"} value={s.weight} onChange={(e) => update((d) => updateSet(d, ex.id, s.id, { weight: e.target.value }))} className={field} />
                    <input inputMode="numeric" aria-label={`Set ${i + 1} reps`} placeholder={s.prev?.reps != null ? String(s.prev.reps) : ex.targetReps != null ? String(ex.targetReps) : "reps"} value={s.reps} onChange={(e) => update((d) => updateSet(d, ex.id, s.id, { reps: e.target.value }))} className={field} />
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onToggle(s)}
                  aria-label={s.done ? `Set ${i + 1} done. Tap to undo` : `Mark set ${i + 1} done`}
                  aria-pressed={s.done}
                  className={cn("grid size-10 place-items-center rounded-lg", s.done ? "bg-steps text-on-accent" : "bg-surface-2 text-label-3 active:bg-surface-3")}
                  data-testid="set-done"
                >
                  <Check size={20} strokeWidth={2.6} aria-hidden />
                </button>
              </div>
              {openSet === s.id && (
                <div className="flex flex-wrap items-center gap-1.5 px-1 pb-1 pt-2">
                  <span className="mr-1 text-[13px] text-label-2">Effort (RPE)</span>
                  {[6, 7, 8, 9, 10].map((r) => (
                    <button key={r} type="button" aria-pressed={s.rpe === r} onClick={() => update((d) => updateSet(d, ex.id, s.id, { rpe: s.rpe === r ? null : r }))} className={cn("tabular h-8 min-w-8 rounded-full px-2 text-[13px] font-semibold", s.rpe === r ? "bg-label text-on-accent" : "bg-surface-2 text-label-2")}>
                      {r}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      update((d) => removeSet(d, ex.id, s.id));
                      setOpenSet(null);
                    }}
                    className="ml-auto flex h-8 items-center gap-1 rounded-full px-2.5 text-[13px] text-danger active:bg-surface-2"
                  >
                    <Trash2 size={14} aria-hidden /> Delete set
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={() => update((d) => addSet(d, ex.id, newId))} className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[15px] font-semibold text-label-2 active:bg-surface-2" data-testid="add-set">
        <Plus size={17} aria-hidden /> Add set
      </button>
    </section>
  );
}

function ExerciseMenu({ ex, name, first, last, onClose, update }: { ex: DraftExercise | null; name: string; first: boolean; last: boolean; onClose: () => void; update: WorkoutScreenProps["update"] }) {
  const run = (fn: (d: Draft) => Draft) => {
    update(fn);
    onClose();
  };
  const row = "flex h-13 w-full items-center gap-3 px-4 text-left text-[17px] active:bg-surface-3 disabled:opacity-40";
  return (
    <Sheet open={!!ex} onClose={onClose} title={name} testId="exercise-menu">
      {ex && (
        <div className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface-2">
          <button type="button" disabled={first} onClick={() => run((d) => moveExercise(d, ex.id, -1))} className={row}>
            <ChevronUp size={20} className="text-label-2" aria-hidden /> Move up
          </button>
          <button type="button" disabled={last} onClick={() => run((d) => moveExercise(d, ex.id, 1))} className={row}>
            <ChevronDown size={20} className="text-label-2" aria-hidden /> Move down
          </button>
          {ex.notes === "" && (
            <button type="button" onClick={() => run((d) => setExerciseNotes(d, ex.id, " "))} className={row}>
              <StickyNote size={20} className="text-label-2" aria-hidden /> Add a note
            </button>
          )}
          <button type="button" onClick={() => run((d) => removeExercise(d, ex.id))} className={cn(row, "text-danger")}>
            <Trash2 size={20} aria-hidden /> Remove exercise
          </button>
        </div>
      )}
    </Sheet>
  );
}

/** The rest timer: counts down from wall-clock times, so it stays right in the background. */
function RestBar({ draft, now, update }: { draft: Draft; now: number; update: WorkoutScreenProps["update"] }) {
  const total = Math.max(1, Math.round((Date.parse(draft.rest!.endsAt) - Date.parse(draft.rest!.startedAt)) / 1000));
  // The clock ticks once a second, so cap at the full time right after a set is ticked.
  const left = Math.min(total, restLeft(draft, now) ?? 0);
  const chimed = useRef<string | null>(null);
  useEffect(() => {
    if (left === 0 && draft.rest && chimed.current !== draft.rest.endsAt && document.visibilityState === "visible") {
      chimed.current = draft.rest.endsAt;
      playChime();
    }
  }, [left, draft.rest]);

  const over = left === 0;
  return (
    <div className="absolute inset-x-0 bottom-0 px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]" data-testid="rest-timer">
      <div className="flex items-center gap-3 rounded-2xl bg-surface-2/95 p-3 shadow-2xl ring-1 ring-hairline backdrop-blur">
        <div className="relative grid size-12 shrink-0 place-items-center">
          <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="24" cy="24" r="21" fill="none" stroke="var(--color-gym)" strokeOpacity={0.2} strokeWidth="4" />
            <circle cx="24" cy="24" r="21" fill="none" stroke="var(--color-gym)" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(left / total) * 131.9} 131.9`} />
          </svg>
          <Timer size={18} className="text-gym" aria-hidden />
        </div>
        <p className="min-w-0 flex-1" aria-live="polite">
          <span className="tabular block text-[22px] font-semibold leading-tight" data-testid="rest-left">
            {over ? "Rest over" : formatClock(left)}
          </span>
          <span className="block text-[12px] text-label-2">{over ? "Next set when you're ready" : "Rest 休憩"}</span>
        </p>
        {!over && (
          <>
            <button type="button" onClick={() => update((d) => adjustRest(d, -15, new Date().toISOString()))} className="tabular h-10 rounded-full bg-surface-3 px-3 text-[14px] font-semibold" aria-label="15 seconds less">
              −15
            </button>
            <button type="button" onClick={() => update((d) => adjustRest(d, 15, new Date().toISOString()))} className="tabular h-10 rounded-full bg-surface-3 px-3 text-[14px] font-semibold" aria-label="15 seconds more">
              +15
            </button>
          </>
        )}
        <button type="button" onClick={() => update(stopRest)} className="h-10 rounded-full px-3 text-[14px] font-semibold text-label-2">
          {over ? "OK" : "Skip"}
        </button>
      </div>
    </div>
  );
}
