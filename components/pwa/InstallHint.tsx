"use client";

import { Share, SquarePlus, X } from "lucide-react";
import Image from "next/image";
import { useState, useSyncExternalStore } from "react";
import { APP_NAME } from "@/lib/config";
import { shouldShowInstallHint, type NavigatorLike } from "@/lib/platform";

const DISMISS_KEY = "karoki.installHint.dismissed";
const subscribe = () => () => {};

function computeShow(): boolean {
  const standaloneQuery = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  return shouldShowInstallHint(navigator as unknown as NavigatorLike, standaloneQuery);
}

/**
 * "Add to Home Screen" instructions for iPhone Safari.
 * Hidden once the app is installed, and on non-iOS devices.
 * - variant="card": always shown when relevant (login screen)
 * - variant="banner": can be dismissed (inside the app)
 */
export function InstallHint({ variant = "card" }: { variant?: "card" | "banner" }) {
  const relevant = useSyncExternalStore(subscribe, computeShow, () => false);
  const storedDismissed = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(DISMISS_KEY) === "1",
    () => false,
  );
  const [dismissedNow, setDismissedNow] = useState(false);

  if (!relevant) return null;
  if (variant === "banner" && (storedDismissed || dismissedNow)) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setDismissedNow(true);
  };

  return (
    <section
      aria-label={`Install ${APP_NAME}`}
      data-testid="install-hint"
      className="relative rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-hairline"
    >
      {variant === "banner" && (
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss install instructions"
          className="absolute right-2 top-2 grid size-9 place-items-center rounded-full text-label-2 active:bg-surface-2"
        >
          <X size={18} />
        </button>
      )}
      <div className="flex items-center gap-3 pr-8">
        <Image src="/icons/icon-192.png" alt="" width={44} height={44} className="rounded-[10px]" priority unoptimized />
        <div>
          <h2 className="text-[17px] font-semibold leading-tight">Install {APP_NAME} on your iPhone</h2>
          <p className="text-[13px] text-label-2">It opens full-screen, like a real app.</p>
        </div>
      </div>
      <ol className="mt-4 space-y-3 text-[15px]">
        <li className="flex items-center gap-3">
          <Step n={1} />
          <span>
            Tap <Share size={17} className="mx-0.5 inline -translate-y-0.5 text-protein" aria-label="Share" /> in Safari&apos;s
            toolbar
          </span>
        </li>
        <li className="flex items-center gap-3">
          <Step n={2} />
          <span>
            Choose <SquarePlus size={17} className="mx-0.5 inline -translate-y-0.5" aria-hidden /> <b>Add to Home Screen</b>
          </span>
        </li>
        <li className="flex items-center gap-3">
          <Step n={3} />
          <span>Open {APP_NAME} from your Home Screen</span>
        </li>
      </ol>
    </section>
  );
}

function Step({ n }: { n: number }) {
  return (
    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-[13px] font-semibold text-label-2">
      {n}
    </span>
  );
}
