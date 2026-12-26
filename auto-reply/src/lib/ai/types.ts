import { z } from "zod";
import { INTENTS, type Intent } from "@/types";

export interface AiRequest { system: string; user: string; schema: object; maxOutputTokens: number }
export interface AiResponse { text: string; inputTokens: number; outputTokens: number }
export interface AiProvider {
  name: string;
  model: string;
  /** USD per million tokens. Without a known price there is no spending limit, so AI stays off. */
  price: { input: number; output: number } | null;
  complete(r: AiRequest): Promise<AiResponse>;
}

export const answerSchema = z.object({
  intent: z.string().transform((s) => s.toLowerCase()).pipe(z.enum(INTENTS)),
  language: z.string().transform((s) => s.toLowerCase()).pipe(z.enum(["ar", "en"])),
  confidence: z.number().min(0).max(1),
  reply: z.string().max(1000),
  needs_human: z.boolean(),
  private_message: z.string().max(1000).optional(),
}).strict();
export type AiAnswer = z.infer<typeof answerSchema> & { intent: Intent };

export const ANSWER_JSON_SCHEMA = {
  type: "object",
  properties: {
    intent: { type: "string", enum: [...INTENTS] },
    language: { type: "string", enum: ["ar", "en"] },
    confidence: { type: "number", description: "0 to 1" },
    reply: { type: "string", description: "The public reply, or an empty string when a person should answer" },
    needs_human: { type: "boolean" },
  },
  required: ["intent", "language", "confidence", "reply", "needs_human"],
  additionalProperties: false,
};

/** Asked for only when the price goes to the person's inbox. */
export const ANSWER_WITH_PRIVATE_SCHEMA = {
  ...ANSWER_JSON_SCHEMA,
  properties: { ...ANSWER_JSON_SCHEMA.properties, private_message: { type: "string", description: "The price, for the person's inbox, or an empty string" } },
  required: [...ANSWER_JSON_SCHEMA.required, "private_message"],
};

export function parseAnswer(text: string): AiAnswer | null {
  const s = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try { const r = answerSchema.safeParse(JSON.parse(s)); return r.success ? r.data : null; } catch { return null; }
}
