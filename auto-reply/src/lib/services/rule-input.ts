import { z } from "zod";
import { PLACEHOLDERS } from "@/lib/automation/templates";
import { normalizeText } from "@/lib/automation/text";
import { INTENTS } from "@/types";

export const knownPlaceholders = (s: string) => [...s.matchAll(/\{([^}]*)\}/g)].every((m) => (PLACEHOLDERS as readonly string[]).includes(m[1]!));
const id = z.string().regex(/^[A-Za-z0-9_-]{1,200}$/);

export const ruleInput = z.object({
  name: z.string().trim().min(1).max(80), enabled: z.boolean(), priority: z.number().int().min(0).max(100), match: z.enum(["exact", "partial", "intent"]),
  keywords: z.array(z.string().trim().min(1).max(80)).max(50), intent: z.enum(INTENTS), action: z.enum(["reply", "review", "ignore"]),
  reply: z.string().trim().max(500), accountIds: z.array(id).max(50), postIds: z.array(id).max(50),
}).strict()
  .refine((r) => r.match === "intent" || r.keywords.some((k) => normalizeText(k)), { path: ["keywords"] })
  .refine((r) => r.action !== "reply" || r.reply, { path: ["reply"] })
  .refine((r) => knownPlaceholders(r.reply), { path: ["reply"] });
