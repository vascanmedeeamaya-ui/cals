import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

/** The model for Karori's AI features. Change it with the ANTHROPIC_MODEL setting on Vercel. */
export const DEFAULT_MODEL = "claude-opus-5-5";

export function aiModel(): string {
  return process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL;
}

/** Models that accept server-side refusal fallbacks ("default" picks the right backup model). */
const SUPPORTS_FALLBACKS = /^claude-(opus-5|fable-5|mythos-5|sonnet-5-5)/;

export type Effort = "low" | "medium" | "high";

export type AskResult<T> = { ok: true; data: T } | { ok: false; reason: "refusal" | "unreadable" | "truncated" };

export interface AskOptions<S extends z.ZodType> {
  system: string;
  content: Anthropic.Beta.BetaContentBlockParam[];
  schema: S;
  /** How hard Claude thinks (adaptive thinking is on; this sets its depth and cost). */
  effort: Effort;
}

export type Ask = <S extends z.ZodType>(o: AskOptions<S>) => Promise<AskResult<z.infer<S>>>;

/**
 * One request to Claude whose answer must match `schema` (structured outputs: no free
 * text to parse). The stop reason is checked before the content is read, so a refusal
 * or a cut-off answer comes back as `{ ok: false }`, never as content.
 */
export function makeAsk(client: Anthropic, model = aiModel()): Ask {
  const fallbacks = SUPPORTS_FALLBACKS.test(model);
  return async (o) => {
    const message = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      ...(fallbacks ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      output_config: { effort: o.effort, format: betaZodOutputFormat(o.schema) },
      system: o.system,
      messages: [{ role: "user", content: o.content }],
    });
    if (message.stop_reason === "refusal") return { ok: false, reason: "refusal" };
    if (message.stop_reason === "max_tokens") return { ok: false, reason: "truncated" };
    const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, reason: "unreadable" };
    }
    const checked = o.schema.safeParse(json);
    return checked.success ? { ok: true, data: checked.data } : { ok: false, reason: "unreadable" };
  };
}

/** A client with limits that fit a phone waiting on an answer. Null when no key is set. */
export function liveAsk(): Ask | null {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) return null;
  return makeAsk(new Anthropic({ timeout: 55_000, maxRetries: 1 }));
}
