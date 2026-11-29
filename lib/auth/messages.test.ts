import { describe, expect, it } from "vitest";
import { friendlyAuthError, isCompleteCode, isValidEmail, normalizeCode } from "./messages";

describe("friendlyAuthError", () => {
  it("explains rate limits", () => {
    expect(friendlyAuthError({ code: "over_email_send_rate_limit", status: 429 })).toMatch(/wait a minute/);
  });
  it("explains a wrong or expired code", () => {
    expect(friendlyAuthError({ code: "otp_expired", message: "Token has expired or is invalid" })).toMatch(/didn't work/);
  });
  it("explains disabled sign-ups", () => {
    expect(friendlyAuthError({ code: "signup_disabled", message: "Signups not allowed for otp" })).toMatch(/doesn't have an account/);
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
    expect(isValidEmail("  me.name+karoki@mail.co.uk ")).toBe(true);
  });
  it("rejects incomplete ones", () => {
    expect(isValidEmail("me@")).toBe(false);
    expect(isValidEmail("me@example")).toBe(false);
    expect(isValidEmail("me example.com")).toBe(false);
  });
});

describe("codes", () => {
  it("keeps only digits (pasted codes often have spaces)", () => {
    expect(normalizeCode(" 123 456 ")).toBe("123456");
    expect(normalizeCode("12-34-56-78")).toBe("12345678");
  });
  it("caps the length at 10", () => {
    expect(normalizeCode("1234567890123")).toBe("1234567890");
  });
  it("needs 6 to 10 digits", () => {
    expect(isCompleteCode("12345")).toBe(false);
    expect(isCompleteCode("123456")).toBe(true);
    expect(isCompleteCode("12345678")).toBe(true);
  });
});
