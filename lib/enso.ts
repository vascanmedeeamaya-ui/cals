/**
 * Ensō (円相): the Zen circle painted in one brush stroke.
 *
 * Builds an SVG path that looks like ink from a brush: it starts with a round,
 * pressed-down head, wobbles very slightly, then thins out and lifts off
 * before closing the circle. Everything is deterministic (same seed → same
 * shape), so the server and the phone render the exact same stroke.
 *
 * Used for the app icon, the logo and the progress rings.
 */

export interface EnsoOptions {
  /** Size of the square drawing area (viewBox). */
  size: number;
  /** Widest point of the brush stroke. */
  width: number;
  /** Where the brush lands, in degrees (0 = 3 o'clock, -90 = 12 o'clock). */
  startDeg?: number;
  /** How far around the stroke travels before lifting (a real ensō never quite closes). */
  sweepDeg?: number;
  /** Changes the little wobbles, so different rings don't look identical. */
  seed?: number;
  /** Number of points along the stroke (more = smoother). */
  steps?: number;
}

export interface Enso {
  /** Filled shape of the whole stroke. */
  d: string;
  /** Thin "dry brush" lines near the tail, drawn in the background color. */
  streaks: string[];
  cx: number;
  cy: number;
  /** Radius of the stroke's center line. */
  r: number;
  startDeg: number;
  sweepDeg: number;
}

type Point = [number, number];

/** Smooth, repeatable wobble in roughly [-1, 1]. */
export function wobble(t: number, seed: number): number {
  return (
    0.5 * Math.sin(t * 13.1 + seed * 1.7) + 0.3 * Math.sin(t * 29.3 + seed * 3.1) + 0.2 * Math.sin(t * 61.7 + seed * 5.3)
  );
}

/** Brush width along the stroke, from 0 (start) to 1 (end), as a share of the full width. */
export function brushProfile(t: number): number {
  const head = t < 0.05 ? 0.72 + 0.28 * (t / 0.05) : 1; // the brush presses down
  const lift = t > 0.6 ? Math.pow(Math.max(0, 1 - (t - 0.6) / 0.4), 0.85) : 1; // …and lifts off
  return Math.max(0.08, head * (0.1 + 0.9 * lift));
}

const fmt = (p: Point) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
const rad = (deg: number) => (deg * Math.PI) / 180;

export function ensoPath({ size, width, startDeg = -110, sweepDeg = 318, seed = 3, steps = 160 }: EnsoOptions): Enso {
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - width / 2 - size * 0.03;

  const outer: Point[] = [];
  const inner: Point[] = [];
  const centerRadius: number[] = [];
  const widths: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = rad(startDeg + sweepDeg * t);
    const w = width * brushProfile(t) * (1 + 0.07 * wobble(t, seed));
    const rc = r * (1 + 0.014 * wobble(t * 0.6 + 0.3, seed + 2));
    centerRadius.push(rc);
    widths.push(w);
    outer.push([cx + (rc + w / 2) * Math.cos(a), cy + (rc + w / 2) * Math.sin(a)]);
    inner.push([cx + (rc - w / 2) * Math.cos(a), cy + (rc - w / 2) * Math.sin(a)]);
  }

  // Outer edge forward, a pointed tail, inner edge back, then a round head.
  const tailAngle = rad(startDeg + sweepDeg + 3);
  const tailR = centerRadius[centerRadius.length - 1];
  const tail: Point = [cx + tailR * Math.cos(tailAngle), cy + tailR * Math.sin(tailAngle)];
  const headRadius = widths[0] / 2;

  let d = `M ${fmt(outer[0])}`;
  for (let i = 1; i < outer.length; i++) d += ` L ${fmt(outer[i])}`;
  d += ` L ${fmt(tail)}`;
  for (let i = inner.length - 1; i >= 0; i--) d += ` L ${fmt(inner[i])}`;
  d += ` A ${headRadius.toFixed(2)} ${headRadius.toFixed(2)} 0 0 1 ${fmt(outer[0])} Z`;

  // Dry-brush streaks: two hairlines inside the tail where the bristles split.
  const streaks: string[] = [];
  for (const offset of [-0.18, 0.22]) {
    const pts: Point[] = [];
    for (let i = Math.floor(steps * 0.7); i <= Math.floor(steps * 0.95); i++) {
      const t = i / steps;
      const a = rad(startDeg + sweepDeg * t);
      const rr = centerRadius[i] + widths[i] * offset;
      pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
    }
    streaks.push(`M ${pts.map(fmt).join(" L ")}`);
  }

  return { d, streaks, cx, cy, r, startDeg, sweepDeg };
}
