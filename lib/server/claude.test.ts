import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { MealEstimateSchema } from "@/lib/ai/schemas";
import { DEFAULT_MODEL, makeAsk } from "./claude";

const ESTIMATE = { is_food: true, items: [{ name: "Fried egg", estimated_grams: 50, kcal: 90, protein_g: 6.3, carbs_g: 0.4, fat_g: 7, confidence: "high", note: "assumed 1 tsp oil", usda_query: "Egg, whole, cooked, fried" }], overall_note: null };

/** A stand-in for the Anthropic API: records the request, answers with `reply`. */
function fakeApi(reply: { stop_reason: string; text: string }) {
  const seen: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(input), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
    return Response.json({
      id: "msg_1",
      type: "message",
      role: "assistant",
      model: DEFAULT_MODEL,
      content: [{ type: "text", text: reply.text }],
      stop_reason: reply.stop_reason,
      stop_sequence: null,
      usage: { input_tokens: 1200, output_tokens: 150 },
    });
  }) as typeof globalThis.fetch;
  return { client: new Anthropic({ apiKey: "test-key", fetch, maxRetries: 0 }), seen };
}

describe("asking Claude for structured answers", () => {
  it("sends the model, effort, the JSON schema and the image, with refusal fallbacks on", async () => {
    const api = fakeApi({ stop_reason: "end_turn", text: JSON.stringify(ESTIMATE) });
    const ask = makeAsk(api.client, DEFAULT_MODEL);
    const result = await ask({
      system: "sys",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "abc" } },
        { type: "text", text: "Estimate" },
      ],
      schema: MealEstimateSchema,
      effort: "medium",
    });
    expect(result).toEqual({ ok: true, data: ESTIMATE });

    const req = api.seen[0];
    expect(req.url).toContain("/v1/messages");
    expect(req.body.model).toBe("claude-opus-5-5");
    expect(req.body.fallbacks).toBe("default");
    expect(req.headers.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
    expect(req.body).not.toHaveProperty("thinking"); // adaptive thinking is on by default
    const config = req.body.output_config as { effort: string; format: { type: string; schema: { properties: Record<string, unknown> } } };
    expect(config.effort).toBe("medium");
    expect(config.format.type).toBe("json_schema");
    expect(Object.keys(config.format.schema.properties)).toEqual(["is_food", "items", "overall_note"]);
    const content = (req.body.messages as Array<{ content: Array<{ type: string }> }>)[0].content;
    expect(content.map((c) => c.type)).toEqual(["image", "text"]);
  });

  it("treats a refusal as no answer, never as content", async () => {
    const api = fakeApi({ stop_reason: "refusal", text: "" });
    const result = await makeAsk(api.client)({ system: "s", content: [{ type: "text", text: "x" }], schema: MealEstimateSchema, effort: "low" });
    expect(result).toEqual({ ok: false, reason: "refusal" });
  });

  it("an answer that doesn't match the schema is unreadable, not trusted", async () => {
    const api = fakeApi({ stop_reason: "end_turn", text: JSON.stringify({ is_food: true, items: "lots" }) });
    const result = await makeAsk(api.client)({ system: "s", content: [{ type: "text", text: "x" }], schema: MealEstimateSchema, effort: "low" });
    expect(result).toEqual({ ok: false, reason: "unreadable" });
  });

  it("leaves out fallbacks for a model that doesn't support them", async () => {
    const api = fakeApi({ stop_reason: "end_turn", text: JSON.stringify(ESTIMATE) });
    await makeAsk(api.client, "claude-haiku-5-5")({ system: "s", content: [{ type: "text", text: "x" }], schema: MealEstimateSchema, effort: "low" });
    expect(api.seen[0].body).not.toHaveProperty("fallbacks");
    expect(api.seen[0].headers.get("anthropic-beta") ?? "").not.toContain("server-side-fallback");
  });
});
