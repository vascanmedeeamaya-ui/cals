"use client";

import { ChevronRight, CircleCheck, LogOut, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AppleHealthSheet } from "@/components/body/AppleHealthSheet";
import { StepGoalSheet } from "@/components/body/StepGoalSheet";
import { AiCapSheet } from "@/components/ai/AiCapSheet";
import { ExportGroup } from "@/components/me/ExportGroup";
import { useLog } from "@/components/food/LogProvider";
import { Onboarding } from "@/components/goals/Onboarding";
import { InstallHint } from "@/components/pwa/InstallHint";
import { useAiEnabled, useAiUsedToday, useCheckIns } from "@/lib/data/ai";
import { useTokens } from "@/lib/data/body-hooks";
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
  const [healthOpen, setHealthOpen] = useState(false);
  const [stepGoalOpen, setStepGoalOpen] = useState(false);
  const [aiCapOpen, setAiCapOpen] = useState(false);
  const configured = status !== "not-configured";
  const { today } = useLog();
  const profile = useProfile();
  const goals = useGoals();
  const weight = useLatestWeight();
  const tokens = useTokens(status === "signed-in");
  const aiUsed = useAiUsedToday(today);
  const checkIns = useCheckIns();
  const lastCheckIn = checkIns.data?.at(-1) ?? null;
  const aiEnabled = useAiEnabled();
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

        {status === "signed-in" && p?.onboarded_at && (
          <Group title="Steps & Apple Health" jp="歩数">
            <ButtonRow label="Daily step goal" value={<span data-testid="me-step-goal">{p.step_goal.toLocaleString("en")}</span>} onClick={() => setStepGoalOpen(true)} />
            <ButtonRow
              label="Apple Health"
              value={tokens.data?.some((t) => t.last_used_at) ? "Connected" : tokens.data?.length ? "Key made" : "Connect"}
              onClick={() => setHealthOpen(true)}
              testId="me-apple-health"
            />
          </Group>
        )}

        {status === "signed-in" && p?.onboarded_at && (
          <Group title={aiEnabled ? "AI & adaptive targets" : "Adaptive targets"} jp={aiEnabled ? "AI" : "見直し"}>
            {aiEnabled && <Row label="AI requests today" value={<span data-testid="me-ai-used">{aiUsed.data ?? 0} of {p.ai_daily_cap}</span>} />}
            {aiEnabled && <ButtonRow label="Daily AI limit" value={<span data-testid="me-ai-cap">{p.ai_daily_cap}</span>} onClick={() => setAiCapOpen(true)} />}
            <Row label="Real maintenance" value={lastCheckIn ? `~${formatKcal(lastCheckIn.est_tdee)} kcal` : "in ~2 weeks"} />
          </Group>
        )}

        {status === "signed-in" && today && <ExportGroup today={today} />}

        <InstallHint variant="card" />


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

      <AppleHealthSheet open={healthOpen} onClose={() => setHealthOpen(false)} />
      <StepGoalSheet open={stepGoalOpen} onClose={() => setStepGoalOpen(false)} />
      <AiCapSheet open={aiCapOpen} onClose={() => setAiCapOpen(false)} initial={p?.ai_daily_cap ?? 40} />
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

function ButtonRow({ label, value, onClick, testId }: { label: string; value: React.ReactNode; onClick: () => void; testId?: string }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-12 w-full items-center justify-between gap-4 px-4 py-3 text-left text-[17px] active:bg-surface-2" data-testid={testId}>
      <span className="shrink-0 whitespace-nowrap">{label}</span>
      <span className="flex min-w-0 items-center gap-1 text-label-2">
        <span className="truncate">{value}</span>
        <ChevronRight size={18} className="shrink-0 text-label-3" aria-hidden />
      </span>
    </button>
  );
}
