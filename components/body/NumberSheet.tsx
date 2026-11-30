"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { FormError, PrimaryButton } from "@/components/ui/Form";
import { dayTitle } from "@/lib/dates";
import { errorText } from "@/lib/offline/outbox";

/** "72,4" or "72.4" → 72.4; "8,421" or "8421" → 8421 (for whole numbers). */
export function parseAmount(text: string, whole: boolean): number | null {
  const t = text.trim().replace(/\s/g, "");
  if (!t) return null;
  const cleaned = whole ? t.replace(/[.,](?=\d{3}(\D|$))/g, "").replace(",", ".") : t.replace(",", ".");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

interface NumberFormProps {
  /** e.g. "Weight" — names the input for VoiceOver. */
  label: string;
  unit: string;
  initial: number | null;
  whole: boolean;
  step: number;
  min: number;
  max: number;
  date: string;
  today: string;
  onDateChange: (date: string) => void;
  /** Shown under the number (e.g. the last weigh-in, or where today's steps came from). */
  note?: ReactNode;
  invalidMessage: string;
  canDelete: boolean;
  onSave: (value: number) => Promise<void>;
  onDelete: () => Promise<void>;
  testId: string;
}

/** One big number with − / + buttons, the day it's for, Save and Delete. */
export function NumberForm({ label, unit, initial, whole, step, min, max, date, today, onDateChange, note, invalidMessage, canDelete, onSave, onDelete, testId }: NumberFormProps) {
  const format = (n: number) => (whole ? String(Math.round(n)) : n.toFixed(1));
  const [text, setText] = useState(initial != null ? format(initial) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nudge = (dir: 1 | -1) => {
    const current = parseAmount(text, whole) ?? initial ?? (whole ? 0 : min);
    const next = Math.min(max, Math.max(min, Math.round((current + dir * step) * 10) / 10));
    setText(format(next));
    setError(null);
  };

  const save = async () => {
    const value = parseAmount(text, whole);
    if (value == null || value < min || value > max) {
      setError(invalidMessage);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave(whole ? Math.round(value) : Math.round(value * 100) / 100);
    } catch (e) {
      setError(errorText(e, "Couldn't save. Try again.", "No internet right now: this needs a connection to save. Try again when you're online."));
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await onDelete();
    } catch {
      setError("Couldn't delete. Check your connection.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5" data-testid={testId}>
      <div className="flex items-center justify-center gap-4 pt-1">
        <RoundButton label={`${step} less`} onClick={() => nudge(-1)}>
          <Minus size={22} aria-hidden />
        </RoundButton>
        <label className="flex min-w-0 items-baseline justify-center gap-1.5">
          <span className="sr-only">{label}</span>
          <input
            inputMode={whole ? "numeric" : "decimal"}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => e.key === "Enter" && void save()}
            placeholder={whole ? "0" : "0.0"}
            style={{ width: `${Math.max(3, text.length) * 0.56 + 0.2}em` }}
            className="min-w-0 max-w-[7ch] bg-transparent text-center font-serif text-[48px] font-medium leading-none outline-none placeholder:text-label-3"
            data-testid={`${testId}-input`}
          />
          <span className="text-[18px] text-label-2">{unit}</span>
        </label>
        <RoundButton label={`${step} more`} onClick={() => nudge(1)}>
          <Plus size={22} aria-hidden />
        </RoundButton>
      </div>
      {note && <div className="text-center text-[13px] leading-snug text-label-3">{note}</div>}

      <label className="flex h-13 items-center justify-between rounded-2xl bg-surface-2 px-4 text-[17px]">
        <span>Day</span>
        <span className="relative text-label-2">
          {dayTitle(date, today)}
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => e.target.value && e.target.value <= today && onDateChange(e.target.value)}
            className="absolute inset-0 opacity-0"
            aria-label="Day"
          />
        </span>
      </label>

      <FormError error={error} />
      <PrimaryButton type="button" disabled={busy} onClick={save}>
        {busy ? "Saving…" : "Save"}
      </PrimaryButton>
      {canDelete && (
        <button type="button" disabled={busy} onClick={remove} className="mx-auto flex h-11 items-center gap-1.5 text-[15px] text-danger">
          <Trash2 size={16} aria-hidden /> Delete
        </button>
      )}
    </div>
  );
}

function RoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="grid size-12 shrink-0 place-items-center rounded-full bg-surface-2 text-label-2 active:bg-surface-3">
      {children}
    </button>
  );
}
