import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { tokenFromHeader } from "./ingest";
import { hashToken, newToken, tokenHint } from "./tokens";

describe("Shortcut tokens", () => {
  it("are long, random and URL-safe, and pass the endpoint's check", () => {
    const a = newToken();
    const b = newToken();
    expect(a).toMatch(/^kar_[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
    expect(tokenFromHeader(`Bearer ${a}`)).toBe(a);
    expect(tokenHint(a)).toBe(a.slice(-4));
  });
  it("hash like the database does: SHA-256 of the text, in hex", async () => {
    // Same as encode(sha256('kar_test_token_a'::bytea), 'hex') in Postgres.
    expect(await hashToken("kar_test_token_a")).toBe(createHash("sha256").update("kar_test_token_a").digest("hex"));
  });
});
