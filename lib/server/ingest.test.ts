import { afterEach, describe, expect, it, vi } from "vitest";
import { handleIngest, ingestInfo } from "./ingest";

const env = { url: "https://example.supabase.co", key: "sb_publishable_test" };
const TOKEN = "kar_" + "x".repeat(43);

function post(body: unknown, auth: string | null = `Bearer ${TOKEN}`): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (auth) headers.authorization = auth;
  return new Request("https://karori.app/api/ingest/steps", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
}

/** A fake Supabase that records the call and answers with `status` / `json`. */
function fakeSupabase(status: number, json: unknown) {
  const calls: Array<{ url: string; body: unknown; headers: Headers }> = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body)), headers: new Headers(init?.headers) });
    return new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof globalThis.fetch;
  return { fetch, calls };
}

afterEach(() => vi.restoreAllMocks());

describe("POST /api/ingest/steps", () => {
  it("sends the token and the days to the database, and says what was saved", async () => {
    const sb = fakeSupabase(200, 1);
    const res = await handleIngest(post({ steps: "8,421" }), "steps", { env, fetch: sb.fetch });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ saved: 1, message: "Saved 8,421 steps for today." });
    expect(sb.calls[0].url).toBe("https://example.supabase.co/rest/v1/rpc/ingest_steps");
    expect(sb.calls[0].body).toEqual({ p_token: TOKEN, p_days: [{ date: null, steps: 8421 }] });
    expect(sb.calls[0].headers.get("apikey")).toBe(env.key);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("backfills several days", async () => {
    const sb = fakeSupabase(200, 2);
    const res = await handleIngest(post([{ date: "2026-11-29", steps: 9000 }, { date: "2026-11-30T23:30:00+01:00", steps: 512 }]), "steps", { env, fetch: sb.fetch });
    expect(await res.json()).toEqual({ saved: 2, message: "Saved steps for 2 days." });
  });

  it("sends weight to its own function", async () => {
    const sb = fakeSupabase(200, 1);
    const res = await handleIngest(post({ weight: "72,4", date: "2026-11-30" }), "weight", { env, fetch: sb.fetch });
    expect(await res.json()).toEqual({ saved: 1, message: "Saved 72.4 kg for 2026-11-30." });
    expect(sb.calls[0].url).toMatch(/\/rpc\/ingest_weight$/);
    expect(sb.calls[0].body).toEqual({ p_token: TOKEN, p_entries: [{ date: "2026-11-30", kg: 72.4 }] });
  });

  it("explains a missing token, bad JSON or a bad value, without calling the database", async () => {
    const sb = fakeSupabase(200, 1);
    const noToken = await handleIngest(post({ steps: 1 }, null), "steps", { env, fetch: sb.fetch });
    expect(noToken.status).toBe(401);
    expect((await noToken.json()).error).toContain("Authorization");
    const badJson = await handleIngest(post("steps=8421"), "steps", { env, fetch: sb.fetch });
    expect(badJson.status).toBe(400);
    expect((await badJson.json()).error).toContain("JSON");
    const badValue = await handleIngest(post({ steps: -3 }), "steps", { env, fetch: sb.fetch });
    expect(badValue.status).toBe(400);
    expect(sb.calls).toHaveLength(0);
  });

  it("turns a wrong or revoked token into a clear 401", async () => {
    const sb = fakeSupabase(403, { code: "28000", message: "This token is not valid (it may have been revoked).", details: null, hint: null });
    const res = await handleIngest(post({ steps: 1 }), "steps", { env, fetch: sb.fetch });
    expect(res.status).toBe(401);
    expect((await res.json()).error).toContain("Make a new one");
  });

  it("passes on the database's reason for a bad date", async () => {
    const sb = fakeSupabase(400, { code: "22023", message: "The date 2027-01-01 is out of range.", details: null, hint: null });
    const res = await handleIngest(post({ date: "2027-01-01", steps: 1 }), "steps", { env, fetch: sb.fetch });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("The date 2027-01-01 is out of range.");
  });

  it("says when the database hasn't had the stage 3 update", async () => {
    const sb = fakeSupabase(404, { code: "PGRST202", message: "Could not find the function public.ingest_steps", details: null, hint: null });
    const res = await handleIngest(post({ steps: 1 }), "steps", { env, fetch: sb.fetch });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("step 6");
  });

  it("anything else is a temporary failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const sb = fakeSupabase(500, { code: "XX000", message: "boom", details: null, hint: null });
    const res = await handleIngest(post({ steps: 1 }), "steps", { env, fetch: sb.fetch });
    expect(res.status).toBe(502);
  });

  it("needs the database to be set up", async () => {
    const res = await handleIngest(post({ steps: 1 }), "steps", { env: null });
    expect(res.status).toBe(503);
  });

  it("explains itself when opened in Safari", async () => {
    const res = ingestInfo("steps");
    expect((await res.json()).send.body).toEqual({ steps: 8421 });
  });
});
