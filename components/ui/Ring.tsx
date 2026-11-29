"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

interface RingProps {
  /** 0..1 (values above 1 show a full ring). */
  progress: number;
  size?: number;
  stroke?: number;
  color: string;
  label: string;
  children?: ReactNode;
}

/** Activity-style progress ring with a soft track and rounded cap. */
export function Ring({ progress, size = 200, stroke = 20, color, label, children }: RingProps) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));

  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={label}
        className="-rotate-90"
      >
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity={0.18} strokeWidth={stroke} />
        {p > 0 && (
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            initial={{ strokeDashoffset: c }}
            animate={{ strokeDashoffset: c * (1 - p) }}
            transition={{ type: "spring", stiffness: 60, damping: 18 }}
          />
        )}
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center text-center">{children}</div>}
    </div>
  );
}
