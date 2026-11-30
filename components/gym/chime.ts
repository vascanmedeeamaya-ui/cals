"use client";

/**
 * A soft two-note chime for "rest over". iPhones only allow sound after a tap, so
 * `unlockChime()` is called when a set is ticked; the chime plays later if the app is open.
 */
let ctx: AudioContext | null = null;

export function unlockChime() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

export function playChime() {
  if (!ctx || ctx.state !== "running") return;
  const start = ctx.currentTime + 0.02;
  [659.25, 880].forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const t = start + i * 0.18;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.18, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(t);
    osc.stop(t + 1);
  });
  navigator.vibrate?.(150);
}
