import "server-only";
import { env } from "@/lib/env";
import { col, getDoc } from "@/lib/firebase/admin";
import { reserveAi } from "@/lib/billing/usage";
import { sha256 } from "@/lib/security/crypto";
import { log } from "@/lib/services/log";
import { normalizeText } from "@/lib/automation/text";
import type { ListingFacts, PromptSettings } from "@/types";
import { anthropic, vercelGateway } from "./providers/anthropic";
import { openaiCompatible } from "./providers/openai-compatible";
import { buildPrompt, type HandsOff } from "./prompt";
import { ANSWER_JSON_SCHEMA, ANSWER_WITH_PRIVATE_SCHEMA, parseAnswer, type AiAnswer, type AiProvider } from "./types";

/** The only place that knows which providers exist. */
export function getProvider(): AiProvider | null {
  const a = env.ai();
  const price = a.priceIn > 0 && a.priceOut > 0 ? { input: a.priceIn, output: a.priceOut } : null;
  if (a.provider === "vercel-gateway") return vercelGateway({ ...a, price });
  if (!a.apiKey) return null;
  if (a.provider === "anthropic") return anthropic({ ...a, price });
  if (a.provider === "openai-compatible" && a.baseUrl && a.model) return openaiCompatible({ ...a, price });
  return null;
}

export type AiOutcome = { ok: true; answer: AiAnswer; cached: boolean } | { ok: false; reason: "ai_off" | "ai_limit" | "ai_error" | "ai_invalid" };
export const costMicros = (p: { input: number; output: number }, i: number, o: number) => Math.ceil(i * p.input + o * p.output);

/** Arabic takes about one token per 2 characters; 1.5 is a deliberate over-estimate. */
const estimateTokens = (s: string) => Math.ceil(s.length / 1.5);

export async function askAi(q: {
  tenantId: string; text: string; postText: string; listing: ListingFacts | null; prompt: PromptSettings; facts: Record<string, string | null>;
  handsOff?: HandsOff | null; page?: string; dailyLimitUsd: number; monthlyLimitUsd: number; provider?: AiProvider | null;
}): Promise<AiOutcome> {
  const provider = q.provider === undefined ? getProvider() : q.provider;
  if (!provider?.price) return { ok: false, reason: "ai_off" };
  const { maxInput, maxOutput } = env.ai();
  const { system, user } = buildPrompt(q);

  const key = `${q.tenantId}_${sha256(JSON.stringify([provider.model, system, normalizeText(q.text), q.postText, q.facts])).slice(0, 40)}`;
  const hit = await getDoc<{ answer: AiAnswer; expireAt: Date }>("aiCache", key);
  if (hit && +hit.expireAt > Date.now()) return { ok: true, answer: hit.answer, cached: true };

  if (estimateTokens(system + user) > maxInput * 2) return { ok: false, reason: "ai_limit" };
  const worst = costMicros(provider.price, estimateTokens(system + user), maxOutput);
  const reservation = await reserveAi(q.tenantId, worst, q.dailyLimitUsd, q.monthlyLimitUsd);
  if (!reservation) return { ok: false, reason: "ai_limit" };

  let res;
  try {
    res = await provider.complete({ system, user, schema: q.handsOff?.privatePrice ? ANSWER_WITH_PRIVATE_SCHEMA : ANSWER_JSON_SCHEMA, maxOutputTokens: maxOutput });
  } catch (e) {
    // The call may still be billed, so the reserved amount stays counted.
    await reservation.settle({ aiCalls: 1, aiMicros: worst });
    log.warn("ai_failed", { provider: provider.name, error: e });
    return { ok: false, reason: "ai_error" };
  }
  await reservation.settle({
    aiCalls: 1, aiInputTokens: res.inputTokens, aiOutputTokens: res.outputTokens, aiMicros: costMicros(provider.price, res.inputTokens, res.outputTokens),
  });
  const answer = parseAnswer(res.text);
  if (!answer) return { ok: false, reason: "ai_invalid" };
  await col("aiCache").doc(key).set({ tenantId: q.tenantId, answer, status: "active", createdAt: new Date(), updatedAt: new Date(), expireAt: new Date(Date.now() + 24 * 3600000) });
  return { ok: true, answer, cached: false };
}
