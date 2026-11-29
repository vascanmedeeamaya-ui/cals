/** Turns Supabase auth errors into short, friendly messages. */

export interface AuthErrorLike {
  code?: string;
  status?: number;
  name?: string;
  message?: string;
}

export const MIN_PASSWORD_LENGTH = 8;

export function friendlyAuthError(error: AuthErrorLike | null | undefined): string {
  if (!error) return "Something went wrong. Please try again.";
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (error.name === "AuthRetryableFetchError" || error.status === 0 || message.includes("failed to fetch")) {
    return "Can't reach the server. Check your connection and try again.";
  }
  if (code.includes("rate_limit") || error.status === 429 || message.includes("rate limit")) {
    return "Too many tries. Please wait a minute, then try again.";
  }
  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "Wrong email or password.";
  }
  if (code === "user_already_exists" || code === "email_exists" || message.includes("already registered")) {
    return "That email already has an account. Log in instead.";
  }
  if (code === "weak_password" || message.includes("password should be")) {
    return `Choose a longer password (at least ${MIN_PASSWORD_LENGTH} characters).`;
  }
  if (code === "same_password") {
    return "That's your current password. Choose a different one.";
  }
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Confirm your email first (check your inbox), then log in.";
  }
  if (code === "signup_disabled" || message.includes("signups not allowed")) {
    return "New accounts are turned off for this app. Log in instead.";
  }
  if (code === "otp_expired" || message.includes("expired")) {
    return "This link has expired. Ask for a new one from the app.";
  }
  if (code === "email_address_invalid" || message.includes("invalid email") || message.includes("email address")) {
    return "That email address doesn't look right.";
  }
  return "Something went wrong. Please try again.";
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function isLongEnoughPassword(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH;
}

/**
 * Reads an error that Supabase puts in a link's URL (e.g. an expired reset link):
 * `#error=access_denied&error_code=otp_expired&error_description=...`
 */
export function errorFromUrlHash(hash: string): AuthErrorLike | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  if (!params.get("error") && !params.get("error_code")) return null;
  return {
    code: params.get("error_code") ?? params.get("error") ?? undefined,
    message: params.get("error_description") ?? undefined,
  };
}
