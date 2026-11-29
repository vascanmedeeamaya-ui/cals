"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { LogProvider } from "@/components/food/LogProvider";
import { AddSheet } from "./AddSheet";
import { TabBar } from "./TabBar";

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

/** Wraps every signed-in screen: login check, tab bar and the ＋ sheet. */
export function AppShell({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [addOpen, setAddOpen] = useState(false);
  const closeAdd = useCallback(() => setAddOpen(false), []);

  // Signed out → go to login. (When offline we keep showing the app instead.)
  const mustLogin = status === "signed-out" && online;
  useEffect(() => {
    if (mustLogin) router.replace("/login");
  }, [mustLogin, router]);

  if (status === "loading" || mustLogin) return <Splash />;

  return (
    <LogProvider>
      <main className="mx-auto max-w-lg px-safe pb-[calc(env(safe-area-inset-bottom)+7rem)]">{children}</main>
      {status === "not-configured" && <SetupPill />}
      <TabBar onAdd={() => setAddOpen(true)} />
      <AddSheet open={addOpen} onClose={closeAdd} />
    </LogProvider>
  );
}

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center" aria-busy="true" aria-label="Loading">
      <div className="size-14 animate-pulse rounded-full border-[7px] border-brand/70" />
    </div>
  );
}

/** Reminds me the database isn't connected yet (so nothing is saved). */
function SetupPill() {
  const pathname = usePathname();
  if (pathname === "/me") return null; // Me already explains it in full
  return (
    <Link
      href="/me"
      data-testid="setup-pill"
      className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+66px)] z-30 mx-auto flex w-fit items-center gap-2 rounded-full bg-warn-bg/95 px-4 py-2 text-[13px] font-medium text-warn ring-1 ring-warn/25 backdrop-blur"
    >
      <TriangleAlert size={15} aria-hidden />
      Setup not finished: nothing is saved yet
    </Link>
  );
}
