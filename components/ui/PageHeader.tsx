import type { ReactNode } from "react";
import { Seal } from "./Seal";

/**
 * Large serif title, with an optional small line above it and, on the right,
 * a vertical kanji inscription signed with a tiny seal (like a hanging scroll).
 */
export function PageHeader({
  title,
  kanji,
  eyebrow,
  right,
}: {
  title: string;
  kanji?: string;
  eyebrow?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <header className="flex items-end justify-between gap-3 pb-5 pt-[calc(env(safe-area-inset-top)+1.75rem)]">
      <div className="min-w-0">
        {eyebrow && (
          <div className="text-[12px] font-medium uppercase tracking-[0.16em] text-label-3" suppressHydrationWarning>
            {eyebrow}
          </div>
        )}
        <h1 className="mt-1 font-serif text-[34px] font-semibold leading-tight">{title}</h1>
      </div>
      {right}
      {kanji && (
        <div aria-hidden className="mb-1 flex select-none flex-col items-center gap-1.5 border-l border-hairline pl-2.5">
          {/* One character per line, read top to bottom. */}
          <span className="kanji flex flex-col items-center gap-1 text-[15px] leading-none text-label-2">
            {Array.from(kanji).map((ch, i) => (
              <span key={i}>{ch}</span>
            ))}
          </span>
          <Seal text="カ" size={13} />
        </div>
      )}
    </header>
  );
}
