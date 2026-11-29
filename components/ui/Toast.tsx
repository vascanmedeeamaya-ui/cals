"use client";

import { AnimatePresence, motion } from "motion/react";
import { createContext, use, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface ToastOptions {
  action?: { label: string; onClick: () => void };
  tone?: "default" | "error";
}

interface ToastItem extends ToastOptions {
  id: number;
  message: string;
}

const ToastContext = createContext<((message: string, options?: ToastOptions) => void) | null>(null);

/** Small messages at the bottom ("Added to Lunch · 230 kcal  Undo"). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(1);

  const show = useCallback((message: string, options: ToastOptions = {}) => {
    if (timer.current) clearTimeout(timer.current);
    const item = { id: nextId.current++, message, ...options };
    setToast(item);
    timer.current = setTimeout(() => setToast((t) => (t?.id === item.id ? null : t)), options.action ? 6000 : 3500);
  }, []);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext value={value}>
      {children}
      {/* Above the "Add food" screen (z-50), below the scanner and sheets so it never covers their buttons. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-[52] flex justify-center px-4">
        <AnimatePresence mode="wait">
          {toast && (
            <motion.div
              key={toast.id}
              role="status"
              data-testid="toast"
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, transition: { duration: 0.12 } }}
              transition={{ type: "spring", stiffness: 500, damping: 34 }}
              className={cn(
                "pointer-events-auto flex max-w-md items-center gap-4 rounded-2xl px-4 py-3 text-[15px] shadow-xl ring-1 backdrop-blur-xl",
                toast.tone === "error" ? "bg-[#3a2a2c]/95 text-danger ring-danger/20" : "bg-surface-3/95 text-label ring-hairline",
              )}
            >
              <span>{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action!.onClick();
                    setToast(null);
                  }}
                  className="shrink-0 font-semibold text-brand"
                >
                  {toast.action.label}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ToastContext>
  );
}

export function useToast() {
  const show = use(ToastContext);
  if (!show) throw new Error("useToast must be used inside <ToastProvider>");
  return show;
}
