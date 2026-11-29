"use client";

import { motion } from "motion/react";
import { useId, useMemo, type ReactNode } from "react";
import { ensoPath } from "@/lib/enso";

interface EnsoRingProps {
  /** 0..1. How much of the brush stroke is "inked in" (values above 1 show it all). */
  progress: number;
  size?: number;
  /** Widest point of the brush stroke. */
  width?: number;
  color: string;
  label: string;
  seed?: number;
  /** Opacity of the faint, not-yet-inked stroke underneath. */
  trackOpacity?: number;
  children?: ReactNode;
}

/**
 * A progress ring painted as an ensō (Zen brush circle). As progress grows,
 * the ink is revealed along the stroke, as if the brush were painting it.
 */
export function EnsoRing({ progress, size = 200, width = 22, color, label, seed = 3, trackOpacity = 0.14, children }: EnsoRingProps) {
  const enso = useMemo(() => ensoPath({ size, width, seed }), [size, width, seed]);
  const maskId = `enso-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  // Reveal from a little before the brush head (so its round cap shows) to past the tail.
  const lead = 10;
  const shownDeg = p >= 1 ? 360 : lead + enso.sweepDeg * p;

  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
        <path d={enso.d} fill={color} fillOpacity={trackOpacity} />
        {p > 0 && (
          <>
            <defs>
              <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={size} height={size}>
                <motion.circle
                  cx={enso.cx}
                  cy={enso.cy}
                  r={enso.r}
                  fill="none"
                  stroke="white"
                  strokeWidth={width * 2}
                  transform={`rotate(${enso.startDeg - lead} ${enso.cx} ${enso.cy})`}
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: shownDeg / 360 }}
                  transition={{ duration: 1.1, ease: [0.33, 1, 0.68, 1] }}
                />
              </mask>
            </defs>
            <g mask={`url(#${maskId})`}>
              <path d={enso.d} fill={color} />
              {enso.streaks.map((s, i) => (
                <path key={i} d={s} fill="none" stroke="var(--color-bg)" strokeOpacity={0.55} strokeWidth={Math.max(0.6, width * 0.035)} strokeLinecap="round" />
              ))}
            </g>
          </>
        )}
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center text-center">{children}</div>}
    </div>
  );
}
