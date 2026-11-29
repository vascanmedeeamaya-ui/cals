import { describe, expect, it } from "vitest";
import { parseSupabaseEnv } from "./config";

describe("parseSupabaseEnv", () => {
  it("returns null when nothing is set", () => {
    expect(parseSupabaseEnv({})).toBeNull();
  });

  it("accepts the publishable key", () => {
    expect(parseSupabaseEnv({ url: "https://abc.supabase.co", publishableKey: "sb_publishable_x" })).toEqual({
      url: "https://abc.supabase.co",
      key: "sb_publishable_x",
    });
  });

  it("falls back to the legacy anon key", () => {
    expect(parseSupabaseEnv({ url: "https://abc.supabase.co", anonKey: "eyJ..." })?.key).toBe("eyJ...");
  });

  it("prefers the publishable key when both are set", () => {
    expect(parseSupabaseEnv({ url: "https://abc.supabase.co", publishableKey: "pub", anonKey: "anon" })?.key).toBe("pub");
  });

  it("trims whitespace and trailing slashes (common copy-paste mistakes)", () => {
    expect(parseSupabaseEnv({ url: "  https://abc.supabase.co/ ", publishableKey: " key \n" })).toEqual({
      url: "https://abc.supabase.co",
      key: "key",
    });
  });

  it("ignores stray quote marks around pasted values", () => {
    expect(parseSupabaseEnv({ url: '"https://abc.supabase.co"', publishableKey: "'sb_publishable_x'" })).toEqual({
      url: "https://abc.supabase.co",
      key: "sb_publishable_x",
    });
  });

  it("rejects a URL that isn't https", () => {
    expect(parseSupabaseEnv({ url: "abc.supabase.co", publishableKey: "key" })).toBeNull();
    expect(parseSupabaseEnv({ url: "http://abc.supabase.co", publishableKey: "key" })).toBeNull();
  });

  it("allows a local Supabase on localhost", () => {
    expect(parseSupabaseEnv({ url: "http://127.0.0.1:54321", publishableKey: "key" })?.url).toBe("http://127.0.0.1:54321");
  });

  it("returns null when the key is missing", () => {
    expect(parseSupabaseEnv({ url: "https://abc.supabase.co" })).toBeNull();
  });
});
