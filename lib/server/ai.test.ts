import Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FoodData } from "@/lib/food/types";
import { handleLabel, handleMeal, type AiDeps } from "./ai";
import type { Ask } from "./claude";

const IMAGE = "A".repeat(200);
const post = (body: unknown) => new Request("https://karori.app/api/ai/meal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const egg = { name: "Fried egg", estimated_grams: 50, kcal: 90, protein_g: 6.3, carbs_g: 0.4, fat_g: 7, confidence: "high" as const, note: "assumed 1 tsp oil", usda_query: "Egg, whole, cooked, fried" };

function deps(answer: unknown, over: Partial<AiDeps> = {}): AiDeps & { calls: Parameters<Ask>[0][]; used: number } {
  const calls: Parameters<Ask>[0][] = [];
  const state = { used: 0 };
  const ask = (async (o: Parameters<Ask>[0]) => {
    calls.push(o);
    if (answer instanceof Error) throw answer;
    return answer;
  }) as Ask;
  return Object.assign(
    {
      ask,
      useRequest: async () => {
        state.used++;
        return { ok: true as const, remaining: 39 };
      },
      searchUsda: async (): Promise<FoodData[]> => [],
      newId: () => "item-1",
      calls,
      get used() {
        return state.used;
      },
    },
    over,
  );
}

afterEach(() => vi.restoreAllMocks());

describe("POST /api/ai/meal", () => {
  it("photo → items to review, with today's remaining requests", async () => {
    const d = deps({ ok: true, data: { is_food: true, items: [egg], overall_note: " Looks like breakfast " } });
    const res = await handleMeal(post({ kind: "photo", image: IMAGE, note: "fried in butter" }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      items: [{ id: "item-1", name: "Fried egg", grams: 50, per100: { kcal: 180, protein: 12.6, carbs: 0.8, fat: 14 }, confidence: "high", note: "assumed 1 tsp oil", source: "ai", usdaName: null }],
      note: "Looks like breakfast",
      remaining: 39,
    });
    expect(d.calls[0].effort).toBe("medium");
    expect(d.calls[0].content[0]).toMatchObject({ type: "image", source: { type: "base64", media_type: "image/jpeg" } });
    expect(JSON.stringify(d.calls[0].content[1])).toContain("fried in butter");
  });

  it("a description uses low effort, and USDA numbers when a lookup matches", async () => {
    const usdaEgg: FoodData = { source: "usda", externalId: "1", barcode: null, name: "Egg, whole, cooked, fried", brand: null, imageUrl: null, basis: "g", per100: { kcal: 196, protein: 13.6, carbs: 0.8, fat: 14.8, fiber: null, sugar: null, satfat: null, sodiumMg: null }, servingG: null, servingLabel: null, portions: [] };
    const d = deps({ ok: true, data: { is_food: true, items: [egg], overall_note: null } }, { searchUsda: async () => [usdaEgg] });
    const res = await handleMeal(post({ kind: "text", text: "two fried eggs" }), d);
    const body = await res.json();
    expect(d.calls[0].effort).toBe("low");
    expect(body.items[0]).toMatchObject({ source: "usda", usdaName: "Egg, whole, cooked, fried", per100: { kcal: 196 } });
  });

  it("a slow or failing USDA lookup falls back to Claude's numbers", async () => {
    const d = deps({ ok: true, data: { is_food: true, items: [egg], overall_note: null } }, { searchUsda: async () => Promise.reject(new Error("down")) });
    const body = await (await handleMeal(post({ kind: "text", text: "egg" }), d)).json();
    expect(body.items[0].source).toBe("ai");
  });

  it("not food, refusals and bad requests get clear messages", async () => {
    const notFood = await handleMeal(post({ kind: "photo", image: IMAGE }), deps({ ok: true, data: { is_food: false, items: [], overall_note: null } }));
    expect(notFood.status).toBe(422);
    expect((await notFood.json()).code).toBe("not_food");
    const refused = await handleMeal(post({ kind: "text", text: "something" }), deps({ ok: false, reason: "refusal" }));
    expect(await refused.json()).toMatchObject({ code: "no_estimate", error: expect.stringContaining("search") });
    const bad = deps({ ok: true, data: {} });
    expect((await handleMeal(post({ kind: "photo", image: "not base64!" }), bad)).status).toBe(400);
    expect(bad.used).toBe(0); // a bad request doesn't use up the daily limit
  });

  it("over the daily limit: the limit's answer, and Claude isn't asked", async () => {
    const d = deps({ ok: true, data: {} }, { useRequest: async () => ({ ok: false as const, response: Response.json({ code: "daily_cap" }, { status: 429 }) }) });
    const res = await handleMeal(post({ kind: "text", text: "pizza" }), d);
    expect(res.status).toBe(429);
    expect(d.calls).toHaveLength(0);
  });

  it("without the Anthropic key it says how to set it up", async () => {
    const res = await handleMeal(post({ kind: "text", text: "pizza" }), deps(null, { ask: null }));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("SETUP.md");
  });

  it("API trouble becomes a friendly message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const headers = new Headers();
    const rate = new Anthropic.RateLimitError(429, { type: "error", error: { type: "rate_limit_error", message: "slow down" } }, "slow down", headers);
    expect((await handleMeal(post({ kind: "text", text: "pizza" }), deps(rate))).status).toBe(429);
    const auth = new Anthropic.AuthenticationError(401, { type: "error", error: { type: "authentication_error", message: "bad key" } }, "bad key", headers);
    expect(await (await handleMeal(post({ kind: "text", text: "pizza" }), deps(auth))).json()).toMatchObject({ code: "bad_key" });
    expect((await handleMeal(post({ kind: "text", text: "pizza" }), deps(new Error("boom")))).status).toBe(502);
  });
});

describe("POST /api/ai/label", () => {
  const reading = { readable: true, product_name: "Oat bar", brand: "Acme", basis: "g", per_100: { kcal: 410, protein_g: 8, carbs_g: 60, fat_g: 14, fiber_g: 6, sugar_g: 22, satfat_g: 3, sodium_mg: 120 }, serving_size: 40, serving_label: "1 bar" };
  it("returns what the label says", async () => {
    const d = deps({ ok: true, data: reading });
    const res = await handleLabel(post({ image: IMAGE }), d);
    expect(await res.json()).toEqual({ reading, remaining: 39 });
    expect(d.calls[0].effort).toBe("low");
  });
  it("an unreadable label asks for a better photo", async () => {
    const res = await handleLabel(post({ image: IMAGE }), deps({ ok: true, data: { ...reading, readable: false } }));
    expect(await res.json()).toMatchObject({ code: "unreadable" });
  });
});
