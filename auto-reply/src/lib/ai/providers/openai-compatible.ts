import "server-only";
import type { AiProvider } from "../types";
import { postJson } from "./http";

/** Any service with the chat-completions format. Needs AI_BASE_URL, AI_MODEL and both AI_PRICE_* values. */
export function openaiCompatible(o: { apiKey: string; model: string; baseUrl: string; price: AiProvider["price"] }): AiProvider {
  return {
    name: "openai-compatible", model: o.model, price: o.price,
    async complete(r) {
      const d = await postJson<{ choices: { message: { content: string | null }; finish_reason: string }[]; usage?: { prompt_tokens: number; completion_tokens: number } }>(
        `${o.baseUrl.replace(/\/+$/, "")}/chat/completions`, { authorization: `Bearer ${o.apiKey}` },
        {
          model: o.model, max_tokens: r.maxOutputTokens,
          messages: [{ role: "system", content: r.system }, { role: "user", content: r.user }],
          response_format: { type: "json_schema", json_schema: { name: "comment_answer", strict: true, schema: r.schema } },
        });
      const c = d.choices[0];
      return { text: c?.finish_reason === "stop" ? (c.message.content ?? "") : "", inputTokens: d.usage?.prompt_tokens ?? 0, outputTokens: d.usage?.completion_tokens ?? r.maxOutputTokens };
    },
  };
}
