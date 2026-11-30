"use client";

import { CircleCheck, LogOut, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useLog } from "@/components/food/LogProvider";
import { Onboarding } from "@/components/goals/Onboarding";
import { InstallHint } from "@/components/pwa/InstallHint";
import { useGoals, useLatestWeight, useProfile } from "@/lib/data/goal-hooks";
import { goalFor } from "@/lib/data/goals";
import { formatKcal } from "@/lib/food/nutrition";
import { ACTIVITY, GOALS, ageOn } from "@/lib/targets";
import { Jp } from "@/components/ui/Jp";
import { PageHeader } from "@/components/ui/PageHeader";
import { APP_NAME, APP_VERSION } from "@/lib/config";

export function MeView() {
  const { status, user, signOut } = useAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [editingGoals, setEditingGoals] = useState(false);
  const configured = status !== "not-configured";
  const { today } = useLog();
  const profile = useProfile();
  const goals = useGoals();
  const weight = useLatestWeight();
  const goal = today && goals.data ? goalFor(goals.data, today) : null;
  const p = profile.data;
  const countryName = (() => {
    try {
      return p?.country_code ? (new Intl.DisplayNames(["en"], { type: "region" }).of(p.country_code) ?? p.country_code) : "—";
    } catch {
      return p?.country_code ?? "—";
    }
  })();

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

        {goal && (
          <Group title="Goals & targets" jp="目標">
            <Row
              label="Goal"
              value={`${GOALS[goal.goal_type].label}${goal.rate_kg_per_week ? ` · ${goal.rate_kg_per_week > 0 ? "+" : "−"}${Math.abs(goal.rate_kg_per_week)} kg/wk` : ""}`}
            />
            <Row label="Calories" value={<span data-testid="me-kcal">{formatKcal(goal.kcal)} kcal a day</span>} />
            <Row label="Protein · Carbs · Fat" value={`${goal.protein_g} · ${goal.carbs_g} · ${goal.fat_g} g`} />
          </Group>
        )}

        {p?.onboarded_at && (
          <Group title="Profile" jp="プロフィール">
            <Row label="Height" value={p.height_cm ? `${p.height_cm} cm` : "—"} />
            <Row label="Weight" value={weight.data ? `${weight.data.weight_kg} kg` : "—"} />
            <Row label="Age" value={p.birthdate && today ? `${ageOn(p.birthdate, today)}` : "—"} />
            <Row label="Activity" value={p.activity_level ? ACTIVITY[p.activity_level].label : "—"} />
            <Row label="Country" value={countryName} />
          </Group>
        )}

        {status === "signed-in" && p?.onboarded_at && (
          <button
            type="button"
            onClick={() => setEditingGoals(true)}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-surface text-[17px] font-semibold text-brand ring-1 ring-hairline active:bg-surface-2"
          >
            <SlidersHorizontal size={18} aria-hidden /> Update goals &amp; profile
          </button>
        )}

        <InstallHint variant="card" />

        <Group title="Coming next" jp="近日">
          <Row label="Weight trend & Apple Health steps" value="Stage 3" />
          <Row label="Gym log" value="Stage 4" />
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

      <AnimatePresence>
        {editingGoals && today && (
          <Onboarding
            today={today}
            initial={{ profile: p ?? null, weightKg: weight.data?.weight_kg ?? null, goal }}
            onDone={() => setEditingGoals(false)}
            onClose={() => setEditingGoals(false)}
          />
        )}
      </AnimatePresence>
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
