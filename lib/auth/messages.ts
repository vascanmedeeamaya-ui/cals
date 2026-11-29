/** Turns Supabase auth errors into short, friendly messages. */

export interface AuthErrorLike {
  code?: string;
  status?: number;
  name?: string;
  message?: string;
}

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
  if (code === "otp_expired" || message.includes("expired") || message.includes("invalid")) {
    return "That code didn't work. Check it, or send a new one.";
  }
  if (code === "signup_disabled" || message.includes("signups not allowed")) {
    return "This email doesn't have an account in this app.";
  }
  if (code === "email_address_invalid" || message.includes("email address") || message.includes("invalid email")) {
    return "That email address doesn't look right.";
  }
  return "Something went wrong. Please try again.";
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/** Supabase email codes are 6 digits by default (configurable up to 10). */
export function normalizeCode(input: string): string {
  return input.replace(/\D/g, "").slice(0, 10);
}

export function isCompleteCode(code: string): boolean {
  return /^\d{6,10}$/.test(code);
}
