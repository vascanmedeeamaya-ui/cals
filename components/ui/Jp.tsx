import { cn } from "@/lib/cn";

/** A small Japanese label shown beside an English one (decorative, hidden from screen readers). */
export function Jp({ children, className }: { children: string; className?: string }) {
  return (
    <span aria-hidden className={cn("kanji text-[12px] font-normal tracking-[0.08em] text-label-3", className)}>
      {children}
    </span>
  );
}
