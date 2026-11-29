import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { EnsoRing } from "./EnsoRing";
import { Jp } from "./Jp";

/** Friendly placeholder for sections that have no data yet: an icon inside a painted ensō. */
export function EmptyState({
  icon: Icon,
  color,
  title,
  jp,
  children,
  footer,
}: {
  icon: LucideIcon;
  color: string;
  title: string;
  /** Optional Japanese word shown under the title. */
  jp?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-card)] bg-surface px-6 py-11 text-center ring-1 ring-hairline">
      <EnsoRing progress={1} size={84} width={9} seed={7} color={color} trackOpacity={0} label="">
        <Icon size={26} strokeWidth={1.6} color={color} aria-hidden />
      </EnsoRing>
      <h2 className="mt-5 font-serif text-[21px] font-medium">{title}</h2>
      {jp && <Jp className="mt-1">{jp}</Jp>}
      <p className="mt-2 max-w-xs text-[15px] leading-snug text-label-2">{children}</p>
      {footer && <div className="mt-5">{footer}</div>}
    </div>
  );
}
