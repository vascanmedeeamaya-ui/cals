import type { ReactNode } from "react";

/**
 * Large serif title, with an optional small line above it and a small vertical
 * kanji accent on the right (like the edge of a hanging scroll).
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
          <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-label-3" suppressHydrationWarning>
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 font-serif text-[34px] font-semibold leading-tight">{title}</h1>
      </div>
      {right}
      {kanji && (
        <span
          aria-hidden
          className="kanji mb-1.5 flex select-none flex-col items-center gap-1 border-l border-hairline pl-2.5 text-[14px] leading-none text-label-3"
        >
          {/* One character per line, read top to bottom, like a hanging scroll. */}
          {Array.from(kanji).map((ch, i) => (
            <span key={i}>{ch}</span>
          ))}
        </span>
      )}
    </header>
  );
}
