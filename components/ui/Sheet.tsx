"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, type ReactNode } from "react";
import { Jp } from "./Jp";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Optional Japanese word shown beside the title. */
  jp?: string;
  children: ReactNode;
}

/** iOS-style bottom sheet: slides up, drag down or tap outside to close. */
export function Sheet({ open, onClose, title, jp, children }: SheetProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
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
            className="absolute inset-x-0 bottom-0 mx-auto max-w-lg rounded-t-[1.75rem] bg-surface pb-safe shadow-2xl ring-1 ring-hairline"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 420, damping: 38 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.7 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 600) onClose();
            }}
          >
            <div className="flex justify-center pt-2.5" aria-hidden>
              <div className="h-1.5 w-10 rounded-full bg-surface-3" />
            </div>
            <div className="flex items-baseline gap-2 px-5 pb-2 pt-3">
              <h2 id={titleId} className="font-serif text-[21px] font-semibold">
                {title}
              </h2>
              {jp && <Jp>{jp}</Jp>}
            </div>
            <div className="px-4 pb-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
