"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { Logo } from "@/components/brand/Logo";
import { FormError, PasswordField, PrimaryButton } from "@/components/ui/Form";
import { errorFromUrlHash, friendlyAuthError, isLongEnoughPassword, MIN_PASSWORD_LENGTH } from "@/lib/auth/messages";
import { APP_NAME } from "@/lib/config";
import { getRecoverySupabase } from "@/lib/supabase/client";

type LinkState = "checking" | "ready" | "invalid";

const subscribe = () => () => {};

/**
 * Opened from the "reset your password" email (usually in Safari, not the installed app).
 * Lets me choose a new password, then sends me back to the app to log in.
 */
export function ResetPasswordView() {
  // Read the link's #fragment once on the phone (it's empty while the page is pre-built).
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  const linkError = errorFromUrlHash(hash);
  const [linkState, setLinkState] = useState<LinkState>("checking");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (linkError) return;
    const supabase = getRecoverySupabase();
    if (!supabase) {
      Promise.resolve().then(() => setLinkState("invalid"));
      return;
    }
    // The client reads the tokens from the link while starting up; getSession waits for that.
    supabase.auth.getSession().then(({ data }) => setLinkState(data.session ? "ready" : "invalid"));
  }, [linkError]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isLongEnoughPassword(password)) {
      setError(`Choose a longer password (at least ${MIN_PASSWORD_LENGTH} characters).`);
      return;
    }
    setBusy(true);
    const { error: err } = await getRecoverySupabase()!.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(friendlyAuthError(err));
      return;
    }
    setDone(true);
  }

  const state: LinkState = linkError ? "invalid" : linkState;

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col px-6 pb-safe pt-[calc(env(safe-area-inset-top)+3rem)]">
      <div className="flex flex-col items-center text-center">
        <Logo size={84} />
        <h1 className="mt-5 font-serif text-[28px] font-semibold">New password</h1>
      </div>

      <div className="mt-8 space-y-4">
        {done ? (
          <div className="space-y-4 text-center" data-testid="reset-done">
            <p className="text-[17px]">Your password is changed.</p>
            <p className="text-[15px] text-label-2">
              Open {APP_NAME} from your Home Screen and log in with your new password.
            </p>
            <Link href="/login" className="block text-[15px] text-brand">
              Or log in here
            </Link>
          </div>
        ) : state === "checking" ? (
          <p className="text-center text-[15px] text-label-2">Checking your link…</p>
        ) : state === "invalid" ? (
          <div className="space-y-4 text-center" data-testid="reset-invalid">
            <p className="text-[17px]">
              {linkError ? friendlyAuthError(linkError) : "This link has expired or was already used."}
            </p>
            <p className="text-[15px] text-label-2">
              Ask for a new one: open {APP_NAME}, tap <b>Forgot password?</b>, and use the newest email.
            </p>
            <Link href="/login" className="block text-[15px] text-brand">
              Go to log in
            </Link>
          </div>
        ) : (
          <form onSubmit={save} className="space-y-4" noValidate>
            <PasswordField
              label="New password"
              id="new-password"
              autoComplete="new-password"
              placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <FormError error={error} />
            <PrimaryButton type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save new password"}
            </PrimaryButton>
          </form>
        )}
      </div>
    </main>
  );
}
