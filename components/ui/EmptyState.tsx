import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Friendly placeholder for sections that have no data yet. */
export function EmptyState({
  icon: Icon,
  color,
  title,
  children,
  footer,
}: {
  icon: LucideIcon;
  color: string;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-card)] bg-surface px-6 py-11 text-center ring-1 ring-hairline">
      <div className="grid size-16 place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 13%, transparent)` }}>
        <Icon size={28} strokeWidth={1.6} color={color} aria-hidden />
      </div>
      <h2 className="mt-5 font-serif text-[21px] font-medium">{title}</h2>
      <p className="mt-1.5 max-w-xs text-[15px] leading-snug text-label-2">{children}</p>
      {footer && <div className="mt-5">{footer}</div>}
    </div>
  );
}
