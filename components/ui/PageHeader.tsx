import type { ReactNode } from "react";

/** iOS-style large title with an optional small line above it. */
export function PageHeader({ title, eyebrow, right }: { title: string; eyebrow?: ReactNode; right?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 pb-4 pt-[calc(env(safe-area-inset-top)+1.25rem)]">
      <div>
        {eyebrow && (
          <p className="text-[13px] font-semibold uppercase tracking-wide text-label-2" suppressHydrationWarning>
            {eyebrow}
          </p>
        )}
        <h1 className="text-[34px] font-bold leading-tight tracking-tight">{title}</h1>
      </div>
      {right}
    </header>
  );
}
