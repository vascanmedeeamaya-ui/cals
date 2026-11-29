"use client";

import { ArrowLeft, Mail, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Logo } from "@/components/brand/Logo";
import { InstallHint } from "@/components/pwa/InstallHint";
import { friendlyAuthError, isCompleteCode, isValidEmail, normalizeCode } from "@/lib/auth/messages";
import { APP_NAME, APP_NAME_JP } from "@/lib/config";
import { getSupabase } from "@/lib/supabase/client";

const RESEND_SECONDS = 60;

/**
 * Login with a one-time code sent by email (typed into the app).
 * Not a magic link: on iPhone, links open in Safari, which has separate storage
 * from the Home Screen app, so a link would log in the wrong place.
 */
export function LoginView() {
  const { status } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const codeInput = useRef<HTMLInputElement>(null);
  const configured = status !== "not-configured";

  useEffect(() => {
    if (status === "signed-in") router.replace("/today");
  }, [status, router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (step === "code") codeInput.current?.focus();
  }, [step]);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    setError(null);
    const supabase = getSupabase();
    if (!supabase) {
      setError("The app isn't connected to its database yet. See SETUP.md.");
      return;
    }
    if (!isValidEmail(email)) {
      setError("That email address doesn't look right.");
      return;
    }
    setBusy(true);
    const { error: sendError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true },
    });
    setBusy(false);
    if (sendError) {
      setError(friendlyAuthError(sendError));
      return;
    }
    setCode("");
    setStep("code");
    setCooldown(RESEND_SECONDS);
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const supabase = getSupabase();
    if (!supabase || !isCompleteCode(code)) return;
    setBusy(true);
    const { error: verifyError } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: "email" });
    setBusy(false);
    if (verifyError) {
      setError(friendlyAuthError(verifyError));
      return;
    }
    router.replace("/today");
  }

  return (
    <main className="relative mx-auto flex min-h-dvh max-w-sm flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-[calc(env(safe-area-inset-top)+3rem)]">
      {/* Faint seigaiha waves fading in at the bottom of the screen. */}
      <div
        aria-hidden
        className="bg-seigaiha pointer-events-none fixed inset-x-0 bottom-0 z-0 h-56 [mask-image:linear-gradient(to_top,black,transparent)]"
      />
      <div className="relative z-10 flex flex-col items-center text-center">
        <Logo size={112} />
        <h1 className="mt-6 font-serif text-[38px] font-semibold leading-none">{APP_NAME}</h1>
        <p aria-hidden className="kanji mt-2 text-[14px] tracking-[0.5em] text-label-3">
          {APP_NAME_JP}
        </p>
        <p className="mt-3 text-[17px] text-label-2">Log food fast. Score your week.</p>
      </div>

      <div className="relative z-10 mt-8 space-y-4">
        <InstallHint variant="card" />

        {!configured && (
          <p className="flex gap-2 rounded-2xl bg-warn-bg p-4 text-[15px] leading-snug text-warn ring-1 ring-warn/20" data-testid="setup-help">
            <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
            <span>
              Setup not finished: the app isn&apos;t connected to its database yet, so logging in won&apos;t work. Follow
              <b> SETUP.md</b>, steps 2–4.
            </span>
          </p>
        )}

        {step === "email" ? (
          <form onSubmit={sendCode} className="space-y-3" noValidate>
            <label htmlFor="email" className="block px-1 text-[13px] font-semibold uppercase tracking-wide text-label-2">
              Email
            </label>
            <input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-13 w-full rounded-2xl bg-surface px-4 text-[17px] outline-none ring-1 ring-hairline placeholder:text-label-3 focus:ring-2 focus:ring-brand"
            />
            <ErrorText error={error} />
            <button
              type="submit"
              disabled={busy || email.trim() === ""}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-[17px] font-semibold text-on-accent active:opacity-80 disabled:opacity-40"
            >
              <Mail size={19} aria-hidden /> {busy ? "Sending…" : "Send me a code"}
            </button>
            <p className="px-1 text-center text-[13px] text-label-3">We&apos;ll email you a short code. No password needed.</p>
          </form>
        ) : (
          <form onSubmit={verify} className="space-y-3" noValidate>
            <button
              type="button"
              onClick={() => {
                setStep("email");
                setError(null);
              }}
              className="flex items-center gap-1 text-[15px] text-brand"
            >
              <ArrowLeft size={16} aria-hidden /> Use a different email
            </button>
            <p className="text-[15px] text-label-2">
              We sent a code to <b className="text-label">{email.trim()}</b>. Enter it below.
            </p>
            <input
              ref={codeInput}
              id="code"
              aria-label="Code from the email"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(normalizeCode(e.target.value))}
              className="tabular h-16 w-full rounded-2xl bg-surface px-4 text-center text-[28px] font-semibold tracking-[0.35em] outline-none ring-1 ring-hairline placeholder:text-label-3 focus:ring-2 focus:ring-brand"
            />
            <ErrorText error={error} />
            <button
              type="submit"
              disabled={busy || !isCompleteCode(code)}
              className="h-13 w-full rounded-2xl bg-brand text-[17px] font-semibold text-on-accent active:opacity-80 disabled:opacity-40"
            >
              {busy ? "Checking…" : "Log in"}
            </button>
            <button
              type="button"
              onClick={() => sendCode()}
              disabled={busy || cooldown > 0}
              className="h-11 w-full text-[15px] text-brand disabled:text-label-3"
            >
              {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

function ErrorText({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" data-testid="form-error" className="px-1 text-[15px] text-danger">
      {error}
    </p>
  );
}
