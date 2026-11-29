import { describe, expect, it } from "vitest";
import { errorFromUrlHash, friendlyAuthError, isLongEnoughPassword, isValidEmail } from "./messages";

describe("friendlyAuthError", () => {
  it("explains a wrong email or password", () => {
    expect(friendlyAuthError({ code: "invalid_credentials", message: "Invalid login credentials" })).toBe("Wrong email or password.");
  });
  it("explains an existing account", () => {
    expect(friendlyAuthError({ code: "user_already_exists" })).toMatch(/already has an account/);
    expect(friendlyAuthError({ message: "User already registered" })).toMatch(/already has an account/);
  });
  it("explains a weak password", () => {
    expect(friendlyAuthError({ code: "weak_password" })).toMatch(/at least 8/);
  });
  it("explains an unconfirmed email", () => {
    expect(friendlyAuthError({ code: "email_not_confirmed" })).toMatch(/Confirm your email/);
  });
  it("explains disabled sign-ups", () => {
    expect(friendlyAuthError({ code: "signup_disabled", message: "Signups not allowed for this instance" })).toMatch(/turned off/);
  });
  it("explains an expired link", () => {
    expect(friendlyAuthError({ code: "otp_expired", message: "Email link is invalid or has expired" })).toMatch(/expired/);
  });
  it("explains rate limits", () => {
    expect(friendlyAuthError({ code: "over_request_rate_limit", status: 429 })).toMatch(/wait a minute/);
  });
  it("explains network failures", () => {
    expect(friendlyAuthError({ name: "AuthRetryableFetchError", status: 0, message: "Failed to fetch" })).toMatch(/connection/);
  });
  it("falls back to a generic message", () => {
    expect(friendlyAuthError({ message: "weird" })).toMatch(/Something went wrong/);
    expect(friendlyAuthError(null)).toMatch(/Something went wrong/);
  });
});

describe("isValidEmail", () => {
  it("accepts normal addresses", () => {
    expect(isValidEmail("me@example.com")).toBe(true);
    expect(isValidEmail("  me.name+karori@mail.co.uk ")).toBe(true);
  });
  it("rejects incomplete ones", () => {
    expect(isValidEmail("me@")).toBe(false);
    expect(isValidEmail("me@example")).toBe(false);
    expect(isValidEmail("me example.com")).toBe(false);
  });
});

describe("isLongEnoughPassword", () => {
  it("needs at least 8 characters", () => {
    expect(isLongEnoughPassword("1234567")).toBe(false);
    expect(isLongEnoughPassword("12345678")).toBe(true);
  });
});

describe("errorFromUrlHash", () => {
  it("reads an expired-link error", () => {
    expect(errorFromUrlHash("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired")).toEqual({
      code: "otp_expired",
      message: "Email link is invalid or has expired",
    });
  });
  it("returns null for a normal link", () => {
    expect(errorFromUrlHash("#access_token=abc&type=recovery")).toBeNull();
    expect(errorFromUrlHash("")).toBeNull();
  });
});
