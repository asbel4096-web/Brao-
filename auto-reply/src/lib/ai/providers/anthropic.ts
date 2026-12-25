import "server-only";
import type { AiProvider } from "../types";
import { postJson } from "./http";

/** https://platform.claude.com/docs/en/models/haiku-5-5/overview (read 2026-12-26) */
const PRICES: Record<string, { input: number; output: number }> = { "claude-haiku-5-5": { input: 0.1, output: 0.5 } };

export function anthropic(o: { apiKey: string; model: string; price: AiProvider["price"] }): AiProvider {
  const model = o.model || "claude-haiku-5-5";
  return {
    name: "anthropic", model, price: o.price ?? PRICES[model] ?? null,
    async complete(r) {
      const d = await postJson<{ content: { type: string; text?: string }[]; stop_reason: string; usage: { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number } }>(
        "https://api.anthropic.com/v1/messages",
        { "x-api-key": o.apiKey, "anthropic-version": "2023-06-01" },
        {
          model, max_tokens: r.maxOutputTokens, system: r.system, messages: [{ role: "user", content: r.user }],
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
