"use client";

import { ArrowLeft, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Logo } from "@/components/brand/Logo";
import { InstallHint } from "@/components/pwa/InstallHint";
import { Field, FormError, FormNotice, LinkButton, PasswordField, PrimaryButton } from "@/components/ui/Form";
import { friendlyAuthError, isLongEnoughPassword, isValidEmail, MIN_PASSWORD_LENGTH } from "@/lib/auth/messages";
import { APP_NAME, APP_NAME_JP } from "@/lib/config";
import { getRecoverySupabase, getSupabase } from "@/lib/supabase/client";

type Mode = "login" | "signup" | "forgot";

const TITLES: Record<Mode, string> = {
  login: "Log in",
  signup: "Create your account",
  forgot: "Reset your password",
};

/**
 * Email + password login. On iPhone, the Passwords app can suggest a strong password
 * when creating the account and fills it in afterwards.
 */
export function LoginView() {
  const { status } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const configured = status !== "not-configured";

  useEffect(() => {
    if (status === "signed-in") router.replace("/today");
  }, [status, router]);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  /** Shared checks. Returns an error message, or null if OK to send. */
  function check(needsPassword: boolean): string | null {
    if (!configured) return "The app isn't connected to its database yet. See SETUP.md.";
    if (!isValidEmail(email)) return "That email address doesn't look right.";
    if (needsPassword && mode === "signup" && !isLongEnoughPassword(password)) {
      return `Choose a longer password (at least ${MIN_PASSWORD_LENGTH} characters).`;
    }
    if (needsPassword && password === "") return "Enter your password.";
    return null;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const problem = check(mode !== "forgot");
    if (problem) {
      setError(problem);
      return;
    }

    setBusy(true);
    try {
      if (mode === "login") {
        const { error: err } = await getSupabase()!.auth.signInWithPassword({ email: email.trim(), password });
        if (err) return setError(friendlyAuthError(err));
        router.replace("/today");
      } else if (mode === "signup") {
        const { data, error: err } = await getSupabase()!.auth.signUp({ email: email.trim(), password });
        if (err) return setError(friendlyAuthError(err));
        if (data.session) {
          router.replace("/today");
        } else {
          // "Confirm email" is switched on in Supabase: an email with a link was sent.
          setMode("login");
          setNotice("Almost done: open the email we sent you and tap the link to confirm, then come back here and log in.");
        }
      } else {
        const redirectTo = `${window.location.origin}/reset-password`;
        const { error: err } = await getRecoverySupabase()!.auth.resetPasswordForEmail(email.trim(), { redirectTo });
        if (err) return setError(friendlyAuthError(err));
        setNotice(
          "Check your email for a reset link. Open it, choose a new password, then come back to the app and log in. (Check spam if it doesn't arrive.)",
        );
      }
    } finally {
      setBusy(false);
    }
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

        <form onSubmit={submit} className="space-y-4" noValidate>
          {mode !== "login" && (
            <button type="button" onClick={() => switchMode("login")} className="flex items-center gap-1 text-[15px] text-brand">
              <ArrowLeft size={16} aria-hidden /> Back to log in
            </button>
          )}
          <h2 className="font-serif text-[22px] font-semibold">{TITLES[mode]}</h2>

          <Field
            label="Email"
            id="email"
            type="email"
            inputMode="email"
            autoComplete={mode === "signup" ? "email" : "username"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          {mode !== "forgot" && (
            <PasswordField
              label="Password"
              id="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              placeholder={mode === "signup" ? `At least ${MIN_PASSWORD_LENGTH} characters` : ""}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}

          <FormError error={error} />
          {notice && <FormNotice>{notice}</FormNotice>}

          <PrimaryButton type="submit" disabled={busy}>
            {busy ? "One moment…" : mode === "login" ? "Log in" : mode === "signup" ? "Create account" : "Send reset link"}
          </PrimaryButton>

          {mode === "login" && (
            <div className="flex items-center justify-between px-1">
              <LinkButton onClick={() => switchMode("signup")}>Create an account</LinkButton>
              <LinkButton onClick={() => switchMode("forgot")}>Forgot password?</LinkButton>
            </div>
          )}
          {mode === "signup" && (
            <p className="px-1 text-center text-[13px] leading-snug text-label-3">
              Tip: on iPhone, tap the password field and choose the suggested strong password. Your Passwords app will
              remember it.
            </p>
          )}
        </form>
      </div>
    </main>
  );
}
