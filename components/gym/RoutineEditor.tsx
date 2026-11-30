"use client";

import { ChevronDown, ChevronUp, Minus, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Field, FormError, PrimaryButton } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { useExercises, useGymActions, useRoutines } from "@/lib/data/gym-hooks";
import { MUSCLES, type Exercise } from "@/lib/gym";
import { ExercisePicker } from "./ExercisePicker";

interface Item {
  key: string;
  exercise_id: string;
  target_sets: number;
  target_reps: string;
}

/** Create or change a routine: its name and exercises with target sets × reps. `routineId` null = new. */
export function RoutineEditor({ routineId, open, onClose }: { routineId: string | null; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={routineId ? "Edit routine" : "New routine"} jp="メニュー" testId="routine-editor">
      {open && <EditorBody key={routineId ?? "new"} routineId={routineId} onDone={onClose} />}
    </Sheet>
  );
}

function EditorBody({ routineId, onDone }: { routineId: string | null; onDone: () => void }) {
  const routines = useRoutines();
  const exercises = useExercises();
  const { saveRoutine, deleteRoutine } = useGymActions();
  const toast = useToast();
  const existing = routines.data?.routines.find((r) => r.id === routineId) ?? null;
  const [name, setName] = useState(existing?.name ?? "");
  const [items, setItems] = useState<Item[]>(() =>
    (routines.data?.items ?? [])
      .filter((i) => i.routine_id === routineId)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => ({ key: i.id ?? crypto.randomUUID(), exercise_id: i.exercise_id, target_sets: i.target_sets, target_reps: i.target_reps ? String(i.target_reps) : "" })),
  );
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const byId = new Map((exercises.data ?? []).map((e) => [e.id, e]));

  const change = (key: string, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const move = (index: number, dir: -1 | 1) =>
    setItems((list) => {
      const j = index + dir;
      if (j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });

  const add = (e: Exercise) => {
    setPicking(false);
    setItems((list) => [...list, { key: crypto.randomUUID(), exercise_id: e.id, target_sets: 3, target_reps: e.kind === "timed" ? "" : "10" }]);
  };

  const save = async () => {
    if (!name.trim()) return setError("Give the routine a name, like “Push Day”.");
    if (items.length === 0) return setError("Add at least one exercise.");
    const bad = items.find((i) => i.target_reps.trim() && !/^\d{1,3}$/.test(i.target_reps.trim()));
    if (bad) return setError("Target reps must be a whole number (or left empty).");
    setBusy(true);
    setError(null);
    try {
      await saveRoutine({
        routine: { id: routineId ?? crypto.randomUUID(), name: name.trim(), notes: null },
        items: items.map((i, idx) => ({ exercise_id: i.exercise_id, sort_order: idx, target_sets: i.target_sets, target_reps: i.target_reps.trim() ? Number(i.target_reps) : null, rest_s: null })),
      });
      toast(routineId ? "Routine saved" : `“${name.trim()}” is ready`);
      onDone();
    } catch {
      setError("Couldn't save. Check your connection.");
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!routineId) return;
    setBusy(true);
    try {
      await deleteRoutine(routineId);
      toast("Routine deleted");
      onDone();
    } catch {
      setError("Couldn't delete. Check your connection.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Field label="Name" id="routine-name" placeholder="e.g. Push Day" value={name} onChange={(e) => setName(e.target.value)} />

      {items.length > 0 && (
        <ul className="space-y-2" aria-label="Exercises in this routine">
          {items.map((item, i) => {
            const ex = byId.get(item.exercise_id);
            return (
              <li key={item.key} className="rounded-2xl bg-surface-2 p-3" data-testid="routine-item">
                <div className="flex items-center gap-1">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-semibold">{ex?.name ?? "Exercise"}</span>
                    {ex && <span className="block text-[12px] text-label-3">{MUSCLES[ex.muscle_group].label}</span>}
                  </span>
                  <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="grid size-9 place-items-center rounded-full text-label-2 disabled:opacity-30">
                    <ChevronUp size={18} />
                  </button>
                  <button type="button" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)} className="grid size-9 place-items-center rounded-full text-label-2 disabled:opacity-30">
                    <ChevronDown size={18} />
                  </button>
                  <button type="button" aria-label={`Remove ${ex?.name ?? "exercise"}`} onClick={() => setItems((list) => list.filter((x) => x.key !== item.key))} className="grid size-9 place-items-center rounded-full text-label-3">
                    <X size={18} />
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2 text-[14px] text-label-2">
                  <span>Sets</span>
                  <button type="button" aria-label="One set fewer" onClick={() => change(item.key, { target_sets: Math.max(1, item.target_sets - 1) })} className="grid size-8 place-items-center rounded-full bg-surface-3">
                    <Minus size={15} />
                  </button>
                  <span className="tabular w-5 text-center text-[16px] font-semibold text-label" data-testid="routine-sets">
                    {item.target_sets}
                  </span>
                  <button type="button" aria-label="One set more" onClick={() => change(item.key, { target_sets: Math.min(20, item.target_sets + 1) })} className="grid size-8 place-items-center rounded-full bg-surface-3">
                    <Plus size={15} />
                  </button>
                  {ex?.kind !== "timed" && (
                    <label className="ml-auto flex items-center gap-2">
                      Reps
                      <input
                        inputMode="numeric"
                        value={item.target_reps}
                        onChange={(e) => change(item.key, { target_reps: e.target.value })}
                        placeholder="—"
                        aria-label={`Target reps for ${ex?.name ?? "exercise"}`}
                        className="h-9 w-14 rounded-lg bg-surface-3 text-center text-[16px] text-label outline-none focus:ring-2 focus:ring-brand"
                      />
                    </label>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <button type="button" onClick={() => setPicking(true)} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-surface-2 text-[16px] font-semibold text-gym active:bg-surface-3" data-testid="routine-add-exercise">
        <Plus size={18} aria-hidden /> Add exercise
      </button>

      <FormError error={error} />
      <PrimaryButton type="button" disabled={busy} onClick={save}>
        {busy ? "Saving…" : "Save routine"}
      </PrimaryButton>
      {routineId && (
        <button type="button" disabled={busy} onClick={() => (confirmDelete ? void remove() : setConfirmDelete(true))} className="mx-auto flex h-11 items-center gap-1.5 text-[15px] text-danger">
          <Trash2 size={16} aria-hidden /> {confirmDelete ? "Tap again to delete" : "Delete routine"}
        </button>
      )}

      <ExercisePicker open={picking} onClose={() => setPicking(false)} onPick={add} />
    </div>
  );
}
