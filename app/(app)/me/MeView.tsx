"use client";

import { CircleCheck, LogOut, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { InstallHint } from "@/components/pwa/InstallHint";
import { Jp } from "@/components/ui/Jp";
import { PageHeader } from "@/components/ui/PageHeader";
import { APP_NAME, APP_VERSION } from "@/lib/config";

export function MeView() {
  const { status, user, signOut } = useAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const configured = status !== "not-configured";

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut();
    router.replace("/login");
  };

  return (
    <>
      <PageHeader title="Me" kanji="私" />
      <div className="space-y-6">
        <Group title="Account" jp="アカウント">
          <Row label="Signed in" value={user?.email ?? (configured ? "—" : "Not signed in")} />
          <Row
            label="Database"
            value={
              configured ? (
                <span className="flex items-center gap-1.5 text-steps">
                  <CircleCheck size={16} aria-hidden /> Connected
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-warn">
                  <TriangleAlert size={16} aria-hidden /> Not connected
                </span>
              )
            }
          />
        </Group>

        {!configured && (
          <p className="rounded-2xl bg-warn-bg p-4 text-[15px] leading-snug text-warn ring-1 ring-warn/20" data-testid="setup-help">
            {APP_NAME} isn&apos;t connected to its database yet, so nothing you do is saved. Follow <b>SETUP.md</b>, steps 2–4
            (Supabase, then Vercel), and redeploy.
          </p>
        )}

        <InstallHint variant="card" />

        <Group title="Coming next" jp="近日">
          <Row label="Profile, goals & targets" value="Stage 2" />
          <Row label="Apple Health steps" value="Stage 3" />
          <Row label="Export my data" value="Stage 6" />
        </Group>

        {status === "signed-in" && (
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-surface text-[17px] font-semibold text-danger active:bg-surface-2 disabled:opacity-60"
          >
            <LogOut size={18} aria-hidden /> {signingOut ? "Signing out…" : "Sign out"}
          </button>
        )}

        <p className="pb-2 text-center text-[13px] text-label-3">
          {APP_NAME} {APP_VERSION}
        </p>
      </div>
    </>
  );
}

function Group({ title, jp, children }: { title: string; jp?: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 flex items-baseline gap-2 px-4 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-2">
        {title}
        {jp && <Jp className="normal-case">{jp}</Jp>}
      </h2>
      <div className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface">{children}</div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 px-4 py-3 text-[17px]">
      <span className="shrink-0 whitespace-nowrap">{label}</span>
      <span className="min-w-0 truncate text-right text-label-2">{value}</span>
    </div>
  );
}
