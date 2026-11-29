"use client";

import { Ellipsis, Plus } from "lucide-react";
import { motion } from "motion/react";
import { useRef } from "react";
import { Card } from "@/components/ui/Card";
import { Jp } from "@/components/ui/Jp";
import type { LogEntry } from "@/lib/food/entries";
import { formatAmount, formatGrams, formatKcal } from "@/lib/food/nutrition";
import { mealJp } from "@/lib/meals";

/** One meal on Today: its entries (tap to edit, swipe left to delete), total and + button. */
export function MealCard({
  name,
  entries,
  disabled,
  onAdd,
  onMenu,
  onEdit,
  onDelete,
}: {
  name: string;
  entries: LogEntry[];
  disabled?: boolean;
  onAdd: () => void;
  onMenu?: () => void;
  onEdit: (entry: LogEntry) => void;
  onDelete: (entry: LogEntry) => void;
}) {
  const total = entries.reduce((t, e) => t + e.kcal, 0);
  const jp = mealJp(name);
  return (
    <Card className="overflow-hidden p-0">
      <section aria-label={name} data-testid={`meal-${name.toLowerCase()}`}>
        <div className="flex items-center gap-2 px-4 pb-2 pt-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-baseline gap-2 font-serif text-[18px] font-medium">
              {name}
              {jp && <Jp>{jp}</Jp>}
            </h2>
            <p className="text-[13px] text-label-3" data-testid="meal-total">
              {entries.length === 0 ? "Nothing logged yet" : `${formatKcal(total)} kcal`}
            </p>
          </div>
          {onMenu && !disabled && (
            <button type="button" onClick={onMenu} aria-label={`More options for ${name}`} className="grid size-9 place-items-center rounded-full text-label-3 active:bg-surface-2">
              <Ellipsis size={20} />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={onAdd}
            aria-label={`Add to ${name}`}
            className="grid size-9 place-items-center rounded-full bg-surface-2 text-brand active:bg-surface-3 disabled:opacity-50"
          >
            <Plus size={20} strokeWidth={2.2} aria-hidden />
          </button>
        </div>
        {entries.length > 0 && (
          <ul className="divide-y divide-separator border-t border-separator">
            {entries.map((e) => (
              <EntryRow key={e.id} entry={e} onEdit={() => onEdit(e)} onDelete={() => onDelete(e)} />
            ))}
          </ul>
        )}
      </section>
    </Card>
  );
}

function EntryRow({ entry, onEdit, onDelete }: { entry: LogEntry; onEdit: () => void; onDelete: () => void }) {
  // A swipe that doesn't go far enough to delete shouldn't also count as a tap.
  const dragged = useRef(false);
  const detail = [
    formatAmount(entry.amount, entry.unit),
    `P ${formatGrams(entry.protein_g)} · C ${formatGrams(entry.carbs_g)} · F ${formatGrams(entry.fat_g)}`,
  ].join(" · ");
  return (
    <li className="relative overflow-hidden" data-testid="entry-row">
      <div className="absolute inset-y-0 right-0 flex w-24 items-center justify-center bg-danger text-[14px] font-semibold text-white" aria-hidden>
        Delete
      </div>
      <motion.button
        type="button"
        drag="x"
        dragConstraints={{ left: -96, right: 0 }}
        dragElastic={{ left: 0.15, right: 0 }}
        dragSnapToOrigin
        onDragStart={() => {
          dragged.current = true;
        }}
        onDragEnd={(_, info) => {
          if (info.offset.x < -70) onDelete();
        }}
        onTap={() => {
          if (dragged.current) {
            dragged.current = false;
            return;
          }
          onEdit();
        }}
        aria-label={`${entry.name}, ${formatKcal(entry.kcal)} kcal. Tap to edit.`}
        className="relative flex w-full touch-pan-y items-center gap-3 bg-surface px-4 py-2.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px]">
            {entry.name}
            {entry.is_ai_estimate && <span className="ml-1.5 rounded bg-surface-3 px-1 text-[10px] uppercase text-label-2">AI</span>}
          </span>
          <span className="block truncate text-[12px] text-label-3">{detail}</span>
        </span>
        <span className="tabular shrink-0 text-[15px] text-label-2">{formatKcal(entry.kcal)}</span>
      </motion.button>
    </li>
  );
}
