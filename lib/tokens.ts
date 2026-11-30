/**
 * Personal tokens for the iPhone Shortcut. The token is made on the phone, shown once,
 * and only its SHA-256 hash is saved (the database hashes what the Shortcut sends the
 * same way, so the two can be matched without ever storing the token).
 */

export const TOKEN_PREFIX = "kar_";

function base64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** 32 random bytes: far too many combinations to ever guess. */
export function newToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return TOKEN_PREFIX + base64url(bytes);
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The last 4 characters, shown so I can tell tokens apart. */
export function tokenHint(token: string): string {
  return token.slice(-4);
}
