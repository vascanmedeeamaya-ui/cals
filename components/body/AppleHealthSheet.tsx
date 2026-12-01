"use client";

import { Check, Copy, KeyRound } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useHydrated } from "@/components/hooks/useHydrated";
import { FormError, PrimaryButton } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { useBodyActions, useTokens } from "@/lib/data/body-hooks";

const when = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/**
 * "Connect Apple Health": make a key for the iPhone Shortcut, copy it with the
 * address, and follow the steps to build the Shortcut. Keys can be revoked here.
 */
export function AppleHealthSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Apple Health" jp="ヘルスケア" testId="apple-health-sheet">
      {open && <AppleHealthGuide />}
    </Sheet>
  );
}

function AppleHealthGuide() {
  const hydrated = useHydrated();
  const origin = hydrated ? window.location.origin : "";
  const stepsUrl = `${origin}/api/ingest/steps`;
  const weightUrl = `${origin}/api/ingest/weight`;
  const tokens = useTokens();
  const { createToken, revokeToken } = useBodyActions();
  const toast = useToast();
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const make = async () => {
    setBusy(true);
    setError(null);
    try {
      const { token } = await createToken("iPhone Shortcut");
      setFresh(token);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setError(/api_tokens|schema cache|does not exist/i.test(msg) ? "Your database needs the stage 3 update first (SETUP.md, step 6)." : "Couldn't make a key. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: string) => {
    try {
      await revokeToken(id);
      toast("Key revoked: the Shortcut using it will stop working");
    } catch {
      toast("Couldn't revoke. Check your connection.", { tone: "error" });
    }
  };

  const active = tokens.data ?? [];

  return (
    <div className="space-y-5 text-[15px] leading-snug">
      <p className="text-label-2">
        Web apps can&apos;t read Apple Health, so a <b className="text-label">Shortcut</b> on your iPhone sends your steps to Karori, each time you open an app you use every day. You set it up once (about 5 minutes).
      </p>

      <Step n={1} title="Make your key">
        {fresh ? (
          <div className="space-y-3" data-testid="new-token">
            <p className="text-label-2">
              Copy it now: you&apos;ll only see it this once. (Lost it? Just make a new one.)
            </p>
            <CopyField label="Your key" value={fresh} testId="token-value" />
            <CopyField label="Steps address" value={stepsUrl} testId="steps-url" />
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-label-2">The key lets the Shortcut add steps to your account, and nothing else.</p>
            <FormError error={error} />
            <PrimaryButton type="button" onClick={make} disabled={busy}>
              <KeyRound size={18} aria-hidden /> {busy ? "Making…" : active.length ? "Make a new key" : "Make my key"}
            </PrimaryButton>
          </div>
        )}
      </Step>

      <Step n={2} title="Build the Shortcut">
        <ol className="list-decimal space-y-2 pl-5 text-label-2 marker:text-label-3">
          <li>
            Open the <b className="text-label">Shortcuts</b> app → <b className="text-label">Automation</b> (bottom) → <b className="text-label">+</b> → <b className="text-label">App</b>.
          </li>
          <li>
            Choose an app you open every day (like WhatsApp or Instagram), tick <b className="text-label">Is Opened</b>, pick <b className="text-label">Run Immediately</b>, and turn off <b className="text-label">Notify When Run</b> → <b className="text-label">Next</b> → <b className="text-label">New Blank Automation</b>.
          </li>
          <li>
            Add <b className="text-label">Find Health Samples</b>. Set Type to <b className="text-label">Steps</b>, Start Date <b className="text-label">is today</b>, and Group By <b className="text-label">Day</b>.
          </li>
          <li>
            Add <b className="text-label">Calculate Statistics</b> and choose <b className="text-label">Sum</b>.
          </li>
          <li>
            Add <b className="text-label">Get Contents of URL</b> and paste the steps address. Tap <b className="text-label">Show More</b>:
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>
                Method: <b className="text-label">POST</b>
              </li>
              <li>
                Headers → Add: key <Code>Authorization</Code>, value <Code>Bearer</Code>, a space, then paste your key
              </li>
              <li>
                Request Body: <b className="text-label">JSON</b> → Add <b className="text-label">Number</b>: key <Code>steps</Code>, value: tap and pick <b className="text-label">Statistics</b>
              </li>
            </ul>
          </li>
          <li>
            Tap <b className="text-label">Done</b>. To test it, open the app you chose, then come back: today&apos;s steps appear on Karori&apos;s Today screen.
          </li>
        </ol>
        <p className="mt-3 rounded-xl bg-surface-3/60 p-3 text-[13px] text-label-2" data-testid="locked-note">
          <b className="text-label">Why an app, not a time?</b> iPhone keeps Health data locked while the phone is locked, so a Shortcut set for 23:30 can&apos;t read your steps if the phone is asleep then. Opening an app means the phone is unlocked, so it always works. Already made a 23:30 one? Keep it, and add this one too (with a new key from step 1, or the same one).
        </p>
        <p className="mt-3 text-[13px] text-label-3">Button names can differ a little between iOS versions.</p>
      </Step>

      <details className="rounded-2xl bg-surface-2 p-4">
        <summary className="cursor-pointer font-semibold">Weight from a smart scale (optional)</summary>
        <p className="mt-2 text-label-2">
          Same steps, with Type <b className="text-label">Weight</b>, no Group By, Calculate Statistics <b className="text-label">Average</b>, the weight address below, and a Number field named <Code>kg</Code>.
        </p>
        <div className="mt-3">
          <CopyField label="Weight address" value={weightUrl} testId="weight-url" />
        </div>
      </details>

      {active.length > 0 && (
        <section aria-label="Keys in use">
          <h3 className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-2">Keys in use</h3>
          <ul className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface-2">
            {active.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-3" data-testid="token-row">
                <span className="min-w-0 flex-1">
                  <span className="block">
                    {t.label} <span className="tabular text-label-3">…{t.hint}</span>
                  </span>
                  <span className="block text-[13px] text-label-3">{t.last_used_at ? `Last used ${when(t.last_used_at)}` : `Made ${when(t.created_at)} · not used yet`}</span>
                </span>
                <button type="button" onClick={() => void revoke(t.id)} className="h-10 shrink-0 rounded-full px-3 text-[14px] text-danger active:bg-surface-3">
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-surface-2 p-4">
      <h3 className="mb-3 flex items-center gap-2.5 text-[17px] font-semibold">
        <span className="grid size-7 place-items-center rounded-full bg-surface-3 text-[14px]">{n}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded-md bg-surface-3 px-1.5 py-0.5 font-mono text-[13px] text-label">{children}</code>;
}

/** A value in a box with a Copy button (falls back to selecting the text). */
export function CopyField({ label, value, testId }: { label: string; value: string; testId: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async (el: HTMLElement | null) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      if (el) window.getSelection()?.selectAllChildren(el);
    }
  };
  return (
    <div>
      <p className="mb-1 px-1 text-[12px] font-semibold uppercase tracking-wide text-label-3">{label}</p>
      <div className="flex items-center gap-2 rounded-xl bg-surface-3 py-1.5 pl-3 pr-1.5">
        <code className="min-w-0 flex-1 break-all font-mono text-[13px] text-label" data-testid={testId}>
          {value}
        </code>
        <button
          type="button"
          onClick={(e) => void copy(e.currentTarget.previousElementSibling as HTMLElement | null)}
          aria-label={`Copy ${label.toLowerCase()}`}
          className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-surface-2 px-2.5 text-[13px] font-semibold text-brand active:opacity-70"
        >
          {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
