"use client";

import confetti from "canvas-confetti";

/** A short, soft burst of confetti in Karori's colors (skipped if reduced motion is on). */
export function celebrate() {
  void confetti({
    particleCount: 90,
    spread: 75,
    startVelocity: 38,
    origin: { y: 0.62 },
    scalar: 0.9,
    ticks: 180,
    zIndex: 80,
    colors: ["#d9a9a2", "#8fa8be", "#d5c7ae", "#a99cbb", "#93b3a6", "#c26b58"],
    disableForReducedMotion: true,
  });
}
