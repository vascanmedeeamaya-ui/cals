"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { PrimaryButton } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { useAiActions } from "@/lib/data/ai";

/** How many AI requests a day Karori allows (a guard against surprise costs). */
export function AiCapSheet({ open, onClose, initial }: { open: boolean; onClose: () => void; initial: number }) {
  return (
    <Sheet open={open} onClose={onClose} title="Daily AI limit" jp="上限" testId="ai-cap-sheet">
      {open && <CapForm initial={initial} onDone={onClose} />}
    </Sheet>
  );
}

function CapForm({ initial, onDone }: { initial: number; onDone: () => void }) {
  const [cap, setCap] = useState(initial);
  const { saveAiCap } = useAiActions();
  const toast = useToast();
  const nudge = (d: number) => setCap((v) => Math.min(200, Math.max(0, v + d)));
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-center gap-5 py-2">
        <button type="button" aria-label="5 fewer" onClick={() => nudge(-5)} className="grid size-12 place-items-center rounded-full bg-surface-2 text-label-2">
          <Minus size={22} aria-hidden />
        </button>
        <p className="min-w-[4ch] text-center font-serif text-[44px] font-medium leading-none" data-testid="ai-cap-value">
          {cap}
        </p>
        <button type="button" aria-label="5 more" onClick={() => nudge(5)} className="grid size-12 place-items-center rounded-full bg-surface-2 text-label-2">
          <Plus size={22} aria-hidden />
        </button>
      </div>
      <p className="text-center text-[13px] leading-snug text-label-3">Photos, descriptions and label scans each count as one. Each costs a few US cents (photos a little more than descriptions).</p>
      <PrimaryButton
        type="button"
        onClick={async () => {
          try {
            await saveAiCap(cap);
            toast(`AI limit: ${cap} a day`);
            onDone();
          } catch {
            toast("Couldn't save. Check your connection.", { tone: "error" });
          }
        }}
      >
        Save
      </PrimaryButton>
    </div>
  );
}
