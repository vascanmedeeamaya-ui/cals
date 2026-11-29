"use client";

import { useSyncExternalStore } from "react";

/**
 * The part of the screen you can actually see, which shrinks when the iPhone
 * keyboard opens (window.visualViewport). Full-screen panels and sheets use it
 * to stay above the keyboard, so the box you're typing in is always visible.
 */
export interface ViewportBox {
  /** Distance from the top of the page layout to the visible area (iOS may pan it). */
  top: number;
  height: number;
}

function subscribe(callback: () => void) {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  vv.addEventListener("resize", callback);
  vv.addEventListener("scroll", callback);
  return () => {
    vv.removeEventListener("resize", callback);
    vv.removeEventListener("scroll", callback);
  };
}

let cached: ViewportBox | null = null;

function snapshot(): ViewportBox | null {
  const vv = window.visualViewport;
  if (!vv) return null;
  const top = Math.max(0, Math.round(vv.offsetTop));
  const height = Math.round(vv.height);
  // Return the same object while nothing changed (required by useSyncExternalStore).
  if (!cached || cached.top !== top || cached.height !== height) cached = { top, height };
  return cached;
}

/** Null on the server or where unsupported; then panels just fill the screen. */
export function useVisualViewport(): ViewportBox | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** Style for a fixed overlay so it covers exactly the visible area. */
export function overlayStyle(box: ViewportBox | null): React.CSSProperties | undefined {
  return box ? { top: box.top, height: box.height, bottom: "auto" } : undefined;
}
