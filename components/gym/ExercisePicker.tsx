"use client";

import { Plus, Search, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Field, FormError, PrimaryButton } from "@/components/ui/Form";
import { Jp } from "@/components/ui/Jp";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import { useExercises, useGymActions, useSetHistory } from "@/lib/data/gym-hooks";
import { EQUIPMENT, KINDS, MUSCLES, type Equipment, type Exercise, type ExerciseKind, type MuscleGroup } from "@/lib/gym";

/** Pick an exercise from the library (recent ones first), or create my own. */
export function ExercisePicker({ open, onClose, onPick, title = "Add exercise" }: { open: boolean; onClose: () => void; onPick: (e: Exercise) => void; title?: string }) {
  return (
    <Sheet open={open} onClose={onClose} title={title} jp="種目" testId="exercise-picker" tall>
      {open && <PickerBody onPick={onPick} />}
    </Sheet>
  );
}

function PickerBody({ onPick }: { onPick: (e: Exercise) => void }) {
  const exercises = useExercises();
  const history = useSetHistory();
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const [creating, setCreating] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  // A new search or muscle starts the list from the top, so nothing jumps around.
  const filter = (nextQ: string, nextMuscle: MuscleGroup | null) => {
    setQ(nextQ);
    setMuscle(nextMuscle);
    root.current?.closest("[data-sheet-body]")?.scrollTo({ top: 0 });
  };

  const all = useMemo(() => exercises.data ?? [], [exercises.data]);
  const recent = useMemo(() => {
    const seen = new Map<string, string>();
    for (const h of history.data ?? []) seen.set(h.exercise_id, h.started_at);
    return all.filter((e) => seen.has(e.id)).sort((a, b) => (seen.get(a.id)! < seen.get(b.id)! ? 1 : -1)).slice(0, 8);
  }, [all, history.data]);

  const needle = q.trim().toLowerCase();
  const shown = all.filter((e) => (!muscle || e.muscle_group === muscle) && (!needle || e.name.toLowerCase().includes(needle) || MUSCLES[e.muscle_group].label.toLowerCase().includes(needle)));
  const exact = all.some((e) => e.name.toLowerCase() === needle);

  if (creating) return <CreateExercise initialName={q.trim()} onCancel={() => setCreating(false)} onCreated={onPick} />;

  return (
    <div ref={root}>
      {/* Search and muscles stay at the top while the list scrolls underneath. */}
      <div className="sticky top-0 z-10 -mx-4 space-y-3 bg-surface px-4 pb-3" data-testid="picker-filters">
        <div className="relative">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-label-3" aria-hidden />
          <input
            type="search"
            aria-label="Search exercises"
            placeholder="Search exercises"
            value={q}
            onChange={(e) => filter(e.target.value, muscle)}
            className="h-12 w-full rounded-2xl bg-surface-2 pl-11 pr-10 text-[17px] outline-none placeholder:text-label-3 focus:ring-2 focus:ring-brand [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button type="button" onClick={() => filter("", muscle)} aria-label="Clear search" className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-label-3">
              <X size={16} />
            </button>
          )}
        </div>
        <div className="-mx-4 flex gap-1.5 overflow-x-auto overscroll-x-contain px-4 [scrollbar-width:none]" role="radiogroup" aria-label="Muscle group">
          <Chip active={!muscle} onClick={() => filter(q, null)}>
            All
          </Chip>
          {(Object.keys(MUSCLES) as MuscleGroup[]).map((m) => (
            <Chip key={m} active={muscle === m} onClick={() => filter(q, muscle === m ? null : m)}>
              {MUSCLES[m].label}
            </Chip>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {exercises.isLoading ? (
          <div className="h-40 animate-pulse rounded-2xl bg-surface-2" />
        ) : (
          <>
            {!needle && !muscle && recent.length > 0 && <ExerciseList title="Recent" items={recent} onPick={onPick} />}
            <ExerciseList title={needle || muscle ? `${shown.length} ${shown.length === 1 ? "match" : "matches"}` : "All exercises"} items={shown} onPick={onPick} />
            {!exact && (
              <button type="button" onClick={() => setCreating(true)} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-surface-2 text-[16px] font-semibold text-brand active:bg-surface-3" data-testid="create-exercise">
                <Plus size={18} aria-hidden /> {needle ? `Create “${q.trim()}”` : "Create an exercise"}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function ExerciseList({ title, items, onPick }: { title: string; items: Exercise[]; onPick: (e: Exercise) => void }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title}>
      <h3 className="mb-1.5 px-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-3">{title}</h3>
      <ul className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface-2">
        {items.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => onPick(e)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-3" data-testid="exercise-option">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px]">{e.name}</span>
                <span className="block truncate text-[13px] text-label-3">
                  {MUSCLES[e.muscle_group].label} · {EQUIPMENT[e.equipment]}
                  {e.user_id && " · mine"}
                </span>
              </span>
              <Jp className="shrink-0 text-[11px]">{MUSCLES[e.muscle_group].jp}</Jp>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={active} onClick={onClick} className={cn("h-8 shrink-0 rounded-full px-3 text-[13px] font-semibold", active ? "bg-label text-on-accent" : "bg-surface-2 text-label-2")}>
      {children}
    </button>
  );
}

function CreateExercise({ initialName, onCancel, onCreated }: { initialName: string; onCancel: () => void; onCreated: (e: Exercise) => void }) {
  const { createExercise } = useGymActions();
  const [name, setName] = useState(initialName);
  const [muscle, setMuscle] = useState<MuscleGroup>("chest");
  const [equipment, setEquipment] = useState<Equipment>("barbell");
  const [kind, setKind] = useState<ExerciseKind>("weight_reps");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!name.trim()) return setError("Give it a name.");
    setBusy(true);
    setError(null);
    try {
      onCreated(await createExercise({ name: name.trim(), muscle_group: muscle, equipment, kind }));
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(code === "23505" ? "You already have an exercise with that name." : "Couldn't save. Check your connection.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="create-exercise-form">
      <Field label="Name" id="exercise-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Zercher Squat" />
      <Picker label="Muscle group" value={muscle} options={Object.fromEntries((Object.keys(MUSCLES) as MuscleGroup[]).map((m) => [m, MUSCLES[m].label]))} onChange={(v) => setMuscle(v as MuscleGroup)} />
      <Picker label="Equipment" value={equipment} options={EQUIPMENT} onChange={(v) => setEquipment(v as Equipment)} />
      <Picker label="What you log" value={kind} options={KINDS} onChange={(v) => setKind(v as ExerciseKind)} />
      <FormError error={error} />
      <PrimaryButton type="button" disabled={busy} onClick={save}>
        {busy ? "Saving…" : "Create exercise"}
      </PrimaryButton>
      <button type="button" onClick={onCancel} className="mx-auto flex h-11 items-center text-[15px] text-label-2">
        Back to the list
      </button>
    </div>
  );
}

function Picker({ label, value, options, onChange }: { label: string; value: string; options: Record<string, string>; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-label-2">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(options).map(([k, text]) => (
          <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={cn("h-9 rounded-full px-3 text-[14px]", value === k ? "bg-label font-semibold text-on-accent" : "bg-surface-2 text-label-2")}>
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
