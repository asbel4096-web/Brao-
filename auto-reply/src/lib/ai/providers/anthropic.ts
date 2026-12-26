import "server-only";
import { getVercelOidcToken } from "@vercel/oidc";
import type { AiProvider } from "../types";
import { postJson } from "./http";

/** https://platform.claude.com/docs/en/models/haiku-5-5/overview (read 2026-12-26) */
const PRICES: Record<string, { input: number; output: number }> = { "claude-haiku-5-5": { input: 0.1, output: 0.5 } };

const DEFAULT_MODEL = "claude-haiku-5-5";

export const anthropic = (o: { apiKey: string; model: string; price: AiProvider["price"] }): AiProvider =>
  messagesApi({ name: "anthropic", url: "https://api.anthropic.com", model: o.model || DEFAULT_MODEL, sendAs: o.model || DEFAULT_MODEL, price: o.price, auth: async () => ({ "x-api-key": o.apiKey }) });

/**
 * The same models through Vercel AI Gateway, at the same prices. The deployment proves who it is with its own
 * short-lived token, so there is no key to store. https://vercel.com/docs/ai-gateway/authentication-and-byok/oidc (read 2026-12-26)
 */
export function vercelGateway(o: { model: string; price: AiProvider["price"]; token?: () => Promise<string> }): AiProvider {
  const token = o.token ?? (() => getVercelOidcToken()), model = (o.model || DEFAULT_MODEL).replace(/^anthropic\//, "");
  // The gateway writes the version with a dot: claude-haiku-5-5 is anthropic/claude-haiku-5.5 there.
  return messagesApi({ name: "vercel-gateway", url: "https://ai-gateway.vercel.sh", model, sendAs: `anthropic/${model.replace(/-(\d+)-(\d+)$/, "-$1.$2")}`, price: o.price, auth: async () => ({ authorization: `Bearer ${await token()}` }) });
}

function messagesApi(o: { name: string; url: string; model: string; sendAs: string; price: AiProvider["price"]; auth: () => Promise<Record<string, string>> }): AiProvider {
  const { model } = o;
  return {
    name: o.name, model, price: o.price ?? PRICES[model] ?? null,
    async complete(r) {
      const d = await postJson<{ content: { type: string; text?: string }[]; stop_reason: string; usage: { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number } }>(
        `${o.url}/v1/messages`,
        { ...(await o.auth()), "anthropic-version": "2023-06-01" },
        {
          model: o.sendAs, max_tokens: r.maxOutputTokens, system: r.system, messages: [{ role: "user", content: r.user }],
          // Classification needs no thinking; it would only be billed as output.
          ...(model.startsWith("claude-haiku-") ? { thinking: { type: "disabled" } } : {}),
          output_config: { ...(model === "claude-haiku-5-5" ? { effort: "low" } : {}), format: { type: "json_schema", schema: r.schema } },
        });
      return {
        text: d.stop_reason === "end_turn" ? d.content.filter((c) => c.type === "text").map((c) => c.text ?? "").join("") : "",
        inputTokens: d.usage.input_tokens + (d.usage.cache_creation_input_tokens ?? 0) + (d.usage.cache_read_input_tokens ?? 0),
        outputTokens: d.usage.output_tokens,
      };
    },
  };
}
