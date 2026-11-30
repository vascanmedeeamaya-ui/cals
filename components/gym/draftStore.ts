"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Draft } from "@/lib/gym-draft";

/**
 * The workout in progress lives on the phone (localStorage), written after every change,
 * so it survives closing the app, locking the phone or losing signal at the gym.
 */
const KEY = "karori.workout";
const EVENT = "karori:workout";

let cachedRaw: string | null | undefined;
let cachedDraft: Draft | null = null;

function read(): Draft | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (raw === cachedRaw) return cachedDraft;
  cachedRaw = raw;
  try {
    cachedDraft = raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    cachedDraft = null;
  }
  return cachedDraft;
}

export function writeDraft(draft: Draft | null) {
  try {
    if (draft) localStorage.setItem(KEY, JSON.stringify(draft));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage full or blocked: the workout still works for this session.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && onChange();
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** The current draft (null when no workout is running) and a way to change it. */
export function useDraft(): [Draft | null, (update: Draft | null | ((d: Draft) => Draft)) => void] {
  const draft = useSyncExternalStore(subscribe, read, () => null);
  const set = useCallback((update: Draft | null | ((d: Draft) => Draft)) => {
    if (typeof update === "function") {
      const current = read();
      if (current) writeDraft(update(current));
    } else writeDraft(update);
  }, []);
  return [draft, set];
}
