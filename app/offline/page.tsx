import { WifiOff } from "lucide-react";
import type { Metadata } from "next";
import { RetryButton } from "./RetryButton";

export const metadata: Metadata = { title: "Offline" };

/** Shown by the service worker when a page isn't cached and there's no connection. */
export default function OfflinePage() {
  return (
    <main className="grid min-h-dvh place-items-center px-8 text-center">
      <div>
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-protein/15">
          <WifiOff size={28} strokeWidth={1.6} className="text-protein" aria-hidden />
        </div>
        <h1 className="mt-5 font-serif text-[26px] font-semibold">You&apos;re offline</h1>
        <p className="mt-2 text-[15px] text-label-2">
          This page hasn&apos;t been saved on your phone yet. Pages you&apos;ve opened before still work without signal.
        </p>
        <RetryButton />
      </div>
    </main>
  );
}
