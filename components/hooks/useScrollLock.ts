"use client";

import { useLayoutEffect } from "react";

/**
 * Freezes the page behind an open panel (the "Add food" screen, sheets, the scanner).
 *
 * On iPhone, `overflow: hidden` on the body isn't enough: when a text box gets focus
 * and the keyboard opens, Safari can still scroll the page underneath, leaving you
 * looking at the wrong part. Pinning the body with `position: fixed` prevents that,
 * and the scroll position is put back when the last panel closes.
 * Panels can be nested (a sheet inside "Add food"), so locks are counted.
 */
let locks = 0;
let savedScrollY = 0;
let savedStyle = "";

function lock() {
  if (locks++ > 0) return;
  savedScrollY = window.scrollY;
  savedStyle = document.body.getAttribute("style") ?? "";
  Object.assign(document.body.style, {
    position: "fixed",
    top: `-${savedScrollY}px`,
    left: "0",
    right: "0",
    width: "100%",
    overflow: "hidden",
  });
  document.body.dataset.scrollLocked = "true";
}

function unlock() {
  if (--locks > 0) return;
  locks = 0;
  document.body.setAttribute("style", savedStyle);
  delete document.body.dataset.scrollLocked;
  window.scrollTo(0, savedScrollY);
}

export function useScrollLock(active: boolean) {
  // Layout effect: lock before the browser paints the panel (and before any focus).
  useLayoutEffect(() => {
    if (!active) return;
    lock();
    return unlock;
  }, [active]);
}
