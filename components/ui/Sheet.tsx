"use client";

import { AnimatePresence, motion, useDragControls } from "motion/react";
import { useEffect, useId, type ReactNode } from "react";
import { useScrollLock } from "@/components/hooks/useScrollLock";
import { overlayStyle, useVisualViewport } from "@/components/hooks/useVisualViewport";
import { cn } from "@/lib/cn";
import { Jp } from "./Jp";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Optional Japanese word shown beside the title. */
  jp?: string;
  children: ReactNode;
  /** Shown on the right of the title row. */
  headerRight?: ReactNode;
  testId?: string;
  /** Always nearly full height, so it doesn't grow and shrink while a list inside is filtered. */
  tall?: boolean;
}

/**
 * iOS-style bottom sheet: slides up; drag the handle down or tap outside to close.
 * (Only the handle/title area drags, so typing and scrolling inside work normally.)
 * While open, the page behind is frozen, and the sheet stays above the keyboard.
 */
export function Sheet({ open, onClose, title, jp, children, headerRight, testId, tall }: SheetProps) {
  const titleId = useId();
  const drag = useDragControls();
  const viewport = useVisualViewport();
  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60]" style={overlayStyle(viewport)}>
          <motion.button
            type="button"
            aria-label="Close"
            className="absolute inset-0 h-full w-full cursor-default bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-testid={testId}
            className={cn("absolute inset-x-0 bottom-0 mx-auto flex max-h-[92%] max-w-lg flex-col rounded-t-[1.75rem] bg-surface pb-safe shadow-2xl ring-1 ring-hairline", tall && "h-[92%]")}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 420, damping: 38 }}
            drag="y"
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.7 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 600) onClose();
            }}
          >
            <div className="shrink-0 touch-none" onPointerDown={(e) => drag.start(e)}>
              <div className="flex justify-center pt-2.5" aria-hidden>
                <div className="h-1.5 w-10 rounded-full bg-surface-3" />
              </div>
              <div className="flex items-center gap-2 px-5 pb-2 pt-3">
                <h2 id={titleId} className="min-w-0 flex-1 truncate font-serif text-[21px] font-semibold">
                  {title}
                  {jp && <Jp className="ml-2">{jp}</Jp>}
                </h2>
                {headerRight}
              </div>
            </div>
            {/* Scrolls up and down only, never sideways. */}
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-4" data-sheet-body>
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
