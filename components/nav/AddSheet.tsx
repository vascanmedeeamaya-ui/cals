"use client";

import {
  Camera,
  ChevronRight,
  Dumbbell,
  MessageSquareText,
  Scale,
  ScanBarcode,
  Search,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";

interface Action {
  id: string;
  label: string;
  icon: LucideIcon;
  color: string;
  /** Build stage the action arrives in (shown as a "soon" chip until then). */
  stage: number;
}

const PRIMARY: Action[] = [
  { id: "scan", label: "Scan", icon: ScanBarcode, color: "var(--color-kcal)", stage: 1 },
  { id: "search", label: "Search", icon: Search, color: "var(--color-steps)", stage: 1 },
  { id: "photo", label: "AI photo", icon: Camera, color: "var(--color-protein)", stage: 5 },
];

const SECONDARY: Action[] = [
  { id: "describe", label: "Describe a meal (AI)", icon: MessageSquareText, color: "var(--color-fat)", stage: 5 },
  { id: "quick", label: "Quick add calories", icon: Zap, color: "var(--color-carbs)", stage: 1 },
  { id: "weight", label: "Log weight", icon: Scale, color: "var(--color-steps)", stage: 3 },
  { id: "workout", label: "Start workout", icon: Dumbbell, color: "var(--color-gym)", stage: 4 },
];

/** The big ＋ button's quick-action sheet. Actions light up as each build stage lands. */
export function AddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Add" jp="追加">
      <div className="grid grid-cols-3 gap-3">
        {PRIMARY.map((a) => (
          <button
            key={a.id}
            type="button"
            disabled
            data-testid={`add-${a.id}`}
            className="relative flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl bg-surface-2 disabled:opacity-60"
          >
            <a.icon size={30} color={a.color} aria-hidden />
            <span className="text-[15px] font-semibold">{a.label}</span>
            <SoonChip stage={a.stage} className="absolute right-1.5 top-1.5" />
          </button>
        ))}
      </div>
      <ul className="mt-3 divide-y divide-separator overflow-hidden rounded-2xl bg-surface-2">
        {SECONDARY.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              disabled
              data-testid={`add-${a.id}`}
              className="flex h-14 w-full items-center gap-3 px-4 text-left disabled:opacity-60"
            >
              <a.icon size={22} color={a.color} aria-hidden />
              <span className="flex-1 text-[17px]">{a.label}</span>
              <SoonChip stage={a.stage} />
              <ChevronRight size={18} className="text-label-3" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function SoonChip({ stage, className = "" }: { stage: number; className?: string }) {
  return (
    <span className={`rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-semibold text-label-2 ${className}`}>
      Stage {stage}
    </span>
  );
}
