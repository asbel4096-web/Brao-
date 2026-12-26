import "server-only";
import { DEFAULT_PROMPT, DEFAULT_SETTINGS, DEFAULT_TEMPLATES } from "@/config/defaults";
import { col, db, getDoc, plain } from "@/lib/firebase/admin";
import type { PromptSettings, TenantSettings } from "@/types";
import type { StoredRule } from "@/lib/automation/rules-engine";

export interface Tenant { name: string; status: "active" | "suspended"; createdAt: Date; updatedAt: Date }

export async function getSettings(tenantId: string): Promise<TenantSettings> {
  const s = await getDoc<Partial<TenantSettings>>("settings", tenantId);
  return {
    emergencyStop: s?.emergencyStop ?? DEFAULT_SETTINGS.emergencyStop, ai: { ...DEFAULT_SETTINGS.ai, ...s?.ai },
    retentionDays: s?.retentionDays ?? DEFAULT_SETTINGS.retentionDays, allowedDomains: s?.allowedDomains ?? [],
    shareListingPhone: s?.shareListingPhone ?? false, replyAll: s?.replyAll ?? false, privatePrice: s?.privatePrice ?? false, listingSource: s?.listingSource ?? "none",
  };
}
export async function getPrompt(tenantId: string): Promise<PromptSettings> {
  const p = await getDoc<Partial<PromptSettings>>("prompts", tenantId);
  const out = { ...DEFAULT_PROMPT, templates: { ...DEFAULT_TEMPLATES, ...p?.templates } };
  for (const k of ["businessName", "description", "phone", "address", "hours", "website", "appUrl", "tone", "instructions", "generalReply"] as const) if (p?.[k] !== undefined) out[k] = p[k]!;
  out.version = p?.version ?? 1;
  return out;
}
export async function getRules(tenantId: string): Promise<StoredRule[]> {
  const s = await col("rules").where("tenantId", "==", tenantId).limit(300).get();
  return s.docs.map((d) => ({ ...plain<StoredRule>(d.data()), id: d.id }));
}

/** Platform-wide stop. If it cannot be read, the caller fails and nothing is published. */
export const platformStopped = async () => (await getDoc<{ emergencyStop?: boolean }>("settings", "platform"))?.emergencyStop === true;

export async function createTenant(o: { id: string; name: string; planId: string; ownerEmail: string; listingSource: TenantSettings["listingSource"] }) {
  const now = new Date(), stamp = { tenantId: o.id, createdAt: now, updatedAt: now, status: "active" };
  const b = db().batch();
  b.create(col("tenants").doc(o.id), { ...stamp, name: o.name });
  b.create(col("settings").doc(o.id), { ...stamp, ...DEFAULT_SETTINGS, listingSource: o.listingSource });
  b.create(col("prompts").doc(o.id), { ...stamp, ...DEFAULT_PROMPT, businessName: o.name });
  b.create(col("subscriptions").doc(o.id), { ...stamp, planId: o.planId, status: "trialing", renewsAt: new Date(+now + 30 * 864e5) });
  await b.commit();
  const { invite } = await import("./members");
  await invite(o.id, o.ownerEmail, "tenant_owner");
}
