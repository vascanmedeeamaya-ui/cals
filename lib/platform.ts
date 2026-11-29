/**
 * Small, testable helpers for "where is the app running?".
 * They take navigator-like objects so they can be unit-tested without a browser.
 */

export interface NavigatorLike {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  /** iOS Safari sets this to true when opened from the Home Screen. */
  standalone?: boolean;
}

/** iPhone / iPad / iPod, including iPads that pretend to be a Mac. */
export function isIOSDevice(nav: NavigatorLike): boolean {
  if (/iPad|iPhone|iPod/.test(nav.userAgent)) return true;
  return nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1;
}

/** True when running as an installed Home Screen app (no Safari UI). */
export function isStandaloneMode(nav: NavigatorLike, displayModeStandalone: boolean): boolean {
  return nav.standalone === true || displayModeStandalone;
}

/** Show "Add to Home Screen" instructions only on iOS, and only when not installed yet. */
export function shouldShowInstallHint(nav: NavigatorLike, displayModeStandalone: boolean): boolean {
  return isIOSDevice(nav) && !isStandaloneMode(nav, displayModeStandalone);
}
