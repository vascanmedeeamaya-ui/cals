"use client";

import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import { useHydrated } from "@/components/hooks/useHydrated";
import { toIsoDate } from "@/lib/dates";
import { AddFlow, type AddRequest } from "./AddFlow";

interface LogContextValue {
  /** The day shown on Today (and where new food goes). Null until the page is running on the phone. */
  date: string | null;
  today: string | null;
  setDate: (date: string | null) => void;
  openAdd: (request?: Omit<AddRequest, "key">) => void;
}

const LogContext = createContext<LogContextValue | null>(null);

/** Shares the selected day and opens the "Add food" screen from anywhere. */
export function LogProvider({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  const today = hydrated ? toIsoDate(new Date()) : null;
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked && picked !== today ? picked : today;
  const [request, setRequest] = useState<AddRequest | null>(null);

  const openAdd = useCallback((r: Omit<AddRequest, "key"> = {}) => setRequest({ ...r, key: Date.now() }), []);
  const close = useCallback(() => setRequest(null), []);
  const value = useMemo(() => ({ date, today, setDate: setPicked, openAdd }), [date, today, openAdd]);

  return (
    <LogContext value={value}>
      {children}
      <AddFlow request={request} date={date} today={today} onClose={close} />
    </LogContext>
  );
}

export function useLog(): LogContextValue {
  const value = use(LogContext);
  if (!value) throw new Error("useLog must be used inside <LogProvider>");
  return value;
}
