import { z } from "zod";
import { col } from "@/lib/firebase/admin";
import { getPlan } from "@/lib/billing/usage";
import { HttpError, route } from "@/lib/security/http";
import { atLeast } from "@/lib/security/session";
import { audit } from "@/lib/services/log";
import { knownPlaceholders } from "@/lib/services/rule-input";
import { getPrompt, getSettings } from "@/lib/services/tenants";
import { getProvider } from "@/lib/ai";
import { TEMPLATE_KEYS } from "@/types";

export const GET = route({ access: "viewer" }, async ({ tenantId }) => {
  const [settings, prompt, { plan }] = await Promise.all([getSettings(tenantId), getPrompt(tenantId), getPlan(tenantId)]);
  const p = getProvider();
  return { settings, prompt, planAi: plan.aiEnabled, planAiLimitUsd: plan.aiMonthlyLimitUsd, provider: p?.price ? { name: p.name, model: p.model } : null };
});

const url = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(300)]);
const text = z.string().max(500).refine(knownPlaceholders);
const body = z.object({
  emergencyStop: z.boolean().optional(),
  ai: z.object({ enabled: z.boolean(), dailyLimitUsd: z.number().min(0).max(1000), monthlyLimitUsd: z.number().min(0).max(10000) }).optional(),
  retentionDays: z.number().int().min(7).max(365).optional(),
  allowedDomains: z.array(z.string().toLowerCase().regex(/^([a-z0-9-]+\.)+[a-z]{2,}$/)).max(20).optional(),
  shareListingPhone: z.boolean().optional(),
  replyAll: z.boolean().optional(),
  privatePrice: z.boolean().optional(),
  prompt: z.object({
    businessName: z.string().max(100), description: z.string().max(2000), phone: z.string().max(40).regex(/^[0-9+() -]*$/), address: z.string().max(200), hours: z.string().max(200),
    website: url, appUrl: url, tone: z.string().max(200), instructions: z.string().max(2000), generalReply: text,
    templates: z.partialRecord(z.enum(TEMPLATE_KEYS), z.object({ ar: text, en: text })),
  }).partial().optional(),
}).strict();

export const PATCH = route({ access: "moderator", body }, async ({ tenantId, body, actor, role }) => {
  const { prompt, ...settings } = body;
  // Any moderator can stop publishing. Everything else, resuming included, needs an administrator.
  const onlyStop = body.emergencyStop === true && Object.keys(body).length === 1;
  if (!onlyStop && !atLeast(role, "tenant_admin")) throw new HttpError(403, "forbidden");
  const now = new Date();
  if (Object.keys(settings).length) await col("settings").doc(tenantId).set({ ...settings, tenantId, updatedAt: now }, { merge: true });
  if (prompt) {
    const cur = await getPrompt(tenantId);
    await col("prompts").doc(tenantId).set({ ...prompt, tenantId, version: cur.version + 1, updatedAt: now }, { merge: true });
  }
  await audit(tenantId, actor.uid, body.emergencyStop === true ? "tenant.stopped" : body.emergencyStop === false ? "tenant.resumed" : "settings.changed", tenantId, { fields: Object.keys(body) });
});
