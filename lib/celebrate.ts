"use client";

/**
 * Hanafubuki (花吹雪, "flower snowstorm"): sakura petals drifting down on a soft
 * breeze, for great weeks. Each petal sways like a pendulum, tumbles, and keeps
 * its color until it leaves the screen. Skipped when the phone asks for reduced motion.
 */

// One sakura petal: slim, widest near the top, with the little notch at its tip.
// Drawn in a 16×24 box, tip at the top, base at the bottom (slightly off-center, like a real one).
const PETAL_PATH = "M7.6 24C3.4 20.4.4 14 .6 8.6.8 4 3 1 6.2 1.2L8 3.3l1.8-2.1C13 1 15.2 4 15.4 8.6c.2 5.4-2.9 11.6-7.8 15.4Z";
// Each petal is paler at the tip and pinker at the base: [tip, base].
const COLORS: [string, string][] = [
  ["#fbe9ed", "#eab3bf"],
  ["#f6d6dd", "#e19aaa"],
  ["#fdf3f5", "#f0c9d1"], // nearly white
  ["#f3c9d2", "#d98a9c"],
  ["#f1d9d6", "#d9a9a2"], // Karori's sakura-nezumi
];

/** "full" for great weeks and personal records; "small" for a completed day. */
export type ShowerSize = "full" | "small";

const SHOWERS: Record<ShowerSize, { petals: number; firstGust: number; spawnMs: number; fadeFromMs: number; endMs: number }> = {
  // petals: how many · firstGust: already falling when it starts · spawnMs: the rest arrive over this long ·
  // fadeFromMs → endMs: then everything fades out gently and is gone.
  full: { petals: 46, firstGust: 12, spawnMs: 2600, fadeFromMs: 6800, endMs: 8200 },
  small: { petals: 16, firstGust: 5, spawnMs: 1200, fadeFromMs: 4200, endMs: 5400 },
};

interface Petal {
  bornMs: number;
  x0: number;
  y0: number;
  size: number;
  fall: number; // px/s
  wind: number; // px/s
  swayAmp: number;
  swayFreq: number;
  phase: number;
  spin: number; // rad/s
  rot0: number;
  flipFreq: number;
  color: number; // index into COLORS
}

const between = (a: number, b: number) => a + Math.random() * (b - a);

function makePetal(width: number, height: number, bornMs: number, inGust: boolean): Petal {
  const size = between(10, 19); // bigger ones fall a bit faster: a sense of depth
  return {
    bornMs,
    x0: between(-0.12, 0.95) * width, // the breeze carries them right
    y0: inGust ? between(-0.35, 0.05) * height : -24,
    size,
    fall: 70 + size * 5 + between(-10, 10),
    wind: between(14, 42),
    swayAmp: between(10, 28),
    swayFreq: between(1.1, 2.1),
    phase: between(0, Math.PI * 2),
    spin: between(-1.2, 1.2),
    rot0: between(0, Math.PI * 2),
    flipFreq: between(1.4, 3.6),
    color: Math.floor(Math.random() * COLORS.length),
  };
}

/** A gentle shower of sakura petals over the whole screen (about 8 seconds; 5 for a small one). */
export function celebrate(size: ShowerSize = "full") {
  const { petals: PETALS, firstGust: FIRST_GUST, spawnMs: SPAWN_MS, fadeFromMs: FADE_FROM_MS, endMs: END_MS } = SHOWERS[size];
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const width = window.innerWidth;
  const height = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.testid = "hanafubuki";
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: `${width}px`, height: `${height}px`, pointerEvents: "none", zIndex: "80" });
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  document.body.appendChild(canvas);

  const shape = new Path2D(PETAL_PATH);
  // Gradients follow the petal's own transform, so one per color is enough.
  const fills = COLORS.map(([tip, base]) => {
    const g = ctx.createLinearGradient(0, 0, 0, 24);
    g.addColorStop(0, tip);
    g.addColorStop(1, base);
    return g;
  });
  const petals = Array.from({ length: PETALS }, (_, i) =>
    i < FIRST_GUST ? makePetal(width, height, 0, true) : makePetal(width, height, between(0, SPAWN_MS), false),
  );

  let start: number | null = null;
  const frame = (now: number) => {
    start ??= now;
    const elapsed = now - start;
    const globalAlpha = elapsed < FADE_FROM_MS ? 1 : Math.max(0, 1 - (elapsed - FADE_FROM_MS) / (END_MS - FADE_FROM_MS));

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    let visible = 0;
    for (const p of petals) {
      const t = (elapsed - p.bornMs) / 1000;
      if (t < 0) {
        visible++;
        continue;
      }
      const y = p.y0 + p.fall * t;
      if (y > height + 30) continue;
      visible++;
      const x = p.x0 + p.wind * t + p.swayAmp * Math.sin(p.swayFreq * t + p.phase);
      // It tilts with each sway, spins slowly, and tumbles (the flip makes it look 3D).
      const rotation = p.rot0 + p.spin * t + 0.5 * Math.cos(p.swayFreq * t + p.phase);
      const flip = Math.cos(p.flipFreq * t + p.phase);
      const fadeIn = Math.min(1, t / 0.35);
      const scale = p.size / 24;

      ctx.save();
      ctx.globalAlpha = 0.92 * fadeIn * globalAlpha;
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.scale(scale * (Math.sign(flip) || 1) * Math.max(0.18, Math.abs(flip)), scale);
      ctx.translate(-8, -12);
      ctx.fillStyle = fills[p.color];
      ctx.fill(shape);
      ctx.restore();
    }

    if (visible > 0 && elapsed < END_MS) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
