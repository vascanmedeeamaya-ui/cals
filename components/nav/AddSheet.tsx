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
import { useAi } from "@/components/ai/AiProvider";
import { useAiEnabled } from "@/lib/data/ai";
import { useBody } from "@/components/body/BodyProvider";
import { useLog } from "@/components/food/LogProvider";
import { useGym } from "@/components/gym/GymProvider";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";

interface Action {
  id: string;
  label: string;
  icon: LucideIcon;
  color: string;
  /** What it opens. Actions without one aren't built yet and show their stage. */
  mode?: "search" | "scan" | "quick" | "weight" | "workout" | "ai_photo" | "ai_text";
  stage?: number;
}

const PRIMARY: Action[] = [
  { id: "scan", label: "Scan", icon: ScanBarcode, color: "var(--color-kcal)", mode: "scan" },
  { id: "search", label: "Search", icon: Search, color: "var(--color-steps)", mode: "search" },
  { id: "photo", label: "AI photo", icon: Camera, color: "var(--color-protein)", mode: "ai_photo" },
];

const SECONDARY: Action[] = [
  { id: "quick", label: "Quick add calories", icon: Zap, color: "var(--color-carbs)", mode: "quick" },
  { id: "describe", label: "Describe a meal (AI)", icon: MessageSquareText, color: "var(--color-fat)", mode: "ai_text" },
  { id: "weight", label: "Log weight", icon: Scale, color: "var(--color-label)", mode: "weight" },
  { id: "workout", label: "Start workout", icon: Dumbbell, color: "var(--color-gym)", mode: "workout" },
];

/** The big ＋ button's quick-action sheet. */
export function AddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { openAdd } = useLog();
  const { openWeight } = useBody();
  const { openStart } = useGym();
  const { openAi } = useAi();
  // AI actions show only once an Anthropic key is set up on the server.
  const aiEnabled = useAiEnabled();
  const isAi = (a: Action) => a.mode === "ai_photo" || a.mode === "ai_text";
  const primary = PRIMARY.filter((a) => aiEnabled || !isAi(a));
  const secondary = SECONDARY.filter((a) => aiEnabled || !isAi(a));
  const run = (a: Action) => {
    if (!a.mode) return;
    onClose();
    if (a.mode === "weight") openWeight();
    else if (a.mode === "workout") openStart();
    else if (a.mode === "ai_photo") openAi({ mode: "photo" });
    else if (a.mode === "ai_text") openAi({ mode: "text" });
    else openAdd({ mode: a.mode });
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add" jp="追加">
      <div className={cn("grid gap-3", primary.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
        {primary.map((a) => (
          <button
            key={a.id}
            type="button"
            disabled={!a.mode}
            onClick={() => run(a)}
            data-testid={`add-${a.id}`}
            className="relative flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl bg-surface-2 active:bg-surface-3 disabled:opacity-60"
          >
            <a.icon size={30} color={a.color} aria-hidden />
            <span className="text-[15px] font-semibold">{a.label}</span>
            {a.stage && <SoonChip stage={a.stage} className="absolute right-1.5 top-1.5" />}
          </button>
        ))}
      </div>
      <ul className="mt-3 divide-y divide-separator overflow-hidden rounded-2xl bg-surface-2">
        {secondary.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              disabled={!a.mode}
              onClick={() => run(a)}
              data-testid={`add-${a.id}`}
              className={cn("flex h-14 w-full items-center gap-3 px-4 text-left disabled:opacity-60", a.mode && "active:bg-surface-3")}
            >
              <a.icon size={22} color={a.color} aria-hidden />
              <span className="flex-1 text-[17px]">{a.label}</span>
              {a.stage && <SoonChip stage={a.stage} />}
              <ChevronRight size={18} className="text-label-3" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function SoonChip({ stage, className = "" }: { stage: number; className?: string }) {
  return <span className={`rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-semibold text-label-2 ${className}`}>Stage {stage}</span>;
}
