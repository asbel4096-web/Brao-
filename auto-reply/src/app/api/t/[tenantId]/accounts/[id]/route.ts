import { z } from "zod";
import { col } from "@/lib/firebase/admin";
import { getPlan } from "@/lib/billing/usage";
import { HttpError, route } from "@/lib/security/http";
import { activate, disconnect, ownAccount } from "@/lib/services/accounts";
import { deleteAccountData } from "@/lib/services/deletion";
import { audit } from "@/lib/services/log";
import { knownPlaceholders } from "@/lib/services/rule-input";
import { INTENTS, MODES, POLICIES } from "@/types";

const body = z.object({
  activate: z.literal(true).optional(), automationEnabled: z.boolean().optional(), mode: z.enum(MODES).optional(),
  minConfidence: z.number().min(0.5).max(1).optional(), nestedComments: z.enum(["review", "ignore"]).optional(),
  categoryPolicy: z.partialRecord(z.enum(INTENTS), z.enum(POLICIES)).optional(),
  replyTemplate: z.string().trim().max(500).refine(knownPlaceholders).optional(),
}).strict();

export const PATCH = route({ access: "tenant_admin", body }, async ({ tenantId, params, body, actor }) => {
  const a = await ownAccount(tenantId, params.id!);
  if (!a) throw new HttpError(404, "not_found");
  if (body.activate) {
    const { plan, usable } = await getPlan(tenantId);
    if (!usable) throw new HttpError(402, "subscription_inactive");
    const r = await activate(a, plan.maxAccounts);
    await audit(tenantId, actor.uid, "account.activated", a.id, { result: r });
    if (r === "limit") throw new HttpError(402, "account_limit");
    if (r === "no_token") throw new HttpError(409, "reconnect");
    return { ok: true, subscribed: r === "ok" };
  }
  const { activate: _, categoryPolicy, ...rest } = body;
  await col("accounts").doc(a.id).update({ ...rest, ...(categoryPolicy && { categoryPolicy: { ...a.categoryPolicy, ...categoryPolicy } }), updatedAt: new Date() });
  await audit(tenantId, actor.uid, "account.settings_changed", a.id, body);
});

/** ?data=delete also removes the comments and replies kept here. */
export const DELETE = route({ access: "tenant_admin" }, async ({ tenantId, params, actor, req }) => {
  const a = await ownAccount(tenantId, params.id!);
  if (!a) throw new HttpError(404, "not_found");
  await disconnect(a, actor.uid);
  if (req.nextUrl.searchParams.get("data") === "delete") await deleteAccountData(a.id);
});
