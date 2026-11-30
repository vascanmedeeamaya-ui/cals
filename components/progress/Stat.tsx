import type { ReactNode } from "react";

/** A small figure: label, value, and an optional line under it. */
export function Stat({ label, value, sub, testId }: { label: string; value: ReactNode; sub?: ReactNode; testId?: string }) {
  return (
    <div className="min-w-0 rounded-[var(--radius-card)] bg-surface p-3.5 ring-1 ring-hairline">
      <p className="truncate text-[12px] text-label-2">{label}</p>
      <p className="mt-0.5 truncate text-[19px] font-semibold" data-testid={testId}>
        {value}
      </p>
      {sub && <p className="truncate text-[12px] text-label-3">{sub}</p>}
    </div>
  );
}
