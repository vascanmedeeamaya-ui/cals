"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CloudOff, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useToast } from "@/components/ui/Toast";
import { deleteEntries, insertEntries, updateEntry } from "@/lib/data/foods";
import { dropOp, errorText, isNetworkError, outboxFor, pendingDates, readOutbox, subscribeOutbox, type OutboxOp } from "@/lib/offline/outbox";
import { getSupabase } from "@/lib/supabase/client";

const NONE: OutboxOp[] = [];

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Whether the phone says it has a connection. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

/**
 * Sends food-log changes made without signal as soon as it can: when the phone is back
 * online, when the app is opened again, and every 15 seconds while anything is waiting.
 * Shows a small pill while there's something to sync (or no connection).
 */
export function SyncProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { status, user } = useAuth();
  const toast = useToast();
  const online = useOnline();
  const all = useSyncExternalStore(subscribeOutbox, readOutbox, () => NONE);
  const waiting = user ? all.filter((o) => o.userId === user.id) : NONE;
  const [syncing, setSyncing] = useState(false);
  const busy = useRef(false);
  const again = useRef(false);

  const flush = useCallback(async () => {
    const sb = getSupabase();
    if (status !== "signed-in" || !user || !sb) return;
    // Asked while already trying (say the signal came back mid-try): go again right after, not in 15 s.
    if (busy.current) {
      again.current = true;
      return;
    }
    if (outboxFor(user.id).length === 0) return;
    busy.current = true;
    setSyncing(true);
    const done: OutboxOp[] = [];
    try {
      do {
        again.current = false;
        for (const op of outboxFor(user.id)) {
          try {
            if (op.kind === "add") await insertEntries(sb, op.entries);
            else if (op.kind === "update") for (const e of op.entries) await updateEntry(sb, e);
            else await deleteEntries(sb, op.entries.map((e) => e.id));
            dropOp(op.id);
            done.push(op);
          } catch (e) {
            if (isNetworkError(e)) break; // still no signal: try again later, in order
            // The server said no (rare): drop it so the rest can go, and say so.
            dropOp(op.id);
            done.push(op);
            toast(`Couldn't save “${op.entries[0]?.name ?? "an entry"}”: ${errorText(e, "unknown error")}`, { tone: "error" });
          }
        }
      } while (again.current);
    } finally {
      busy.current = false;
      setSyncing(false);
      if (done.length) {
        for (const d of pendingDates(done)) void qc.invalidateQueries({ queryKey: ["log", d] });
        void qc.invalidateQueries({ queryKey: ["totals"] });
        void qc.invalidateQueries({ queryKey: ["foods"] });
      }
    }
  }, [status, user, qc, toast]);

  const count = waiting.length;
  useEffect(() => {
    if (status !== "signed-in" || count === 0) return;
    const first = setTimeout(() => void flush(), 0);
    const onVisible = () => document.visibilityState === "visible" && void flush();
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", onVisible);
    const t = setInterval(() => void flush(), 15_000);
    return () => {
      clearTimeout(first);
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(t);
    };
  }, [status, count, flush]);

  return (
    <>
      {children}
      {status === "signed-in" && (count > 0 || !online) && <SyncPill count={count} online={online} syncing={syncing} onTap={() => void flush()} />}
    </>
  );
}

function SyncPill({ count, online, syncing, onTap }: { count: number; online: boolean; syncing: boolean; onTap: () => void }) {
  const text = syncing ? "Syncing…" : !online ? (count ? `Offline · ${count} waiting to sync` : "Offline · showing saved data") : `${count} waiting to sync · tap to retry`;
  return (
    <button
      type="button"
      onClick={onTap}
      disabled={syncing || !online}
      data-testid="sync-pill"
      aria-live="polite"
      className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+70px)] z-30 mx-auto flex w-fit items-center gap-1.5 rounded-full bg-surface-3/95 px-3.5 py-2 text-[13px] font-medium text-label-2 shadow-lg ring-1 ring-hairline backdrop-blur"
    >
      {online ? <RefreshCw size={13} className={syncing ? "animate-spin" : ""} aria-hidden /> : <CloudOff size={13} aria-hidden />}
      {text}
    </button>
  );
}
