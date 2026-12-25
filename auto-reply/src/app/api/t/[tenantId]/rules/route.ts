import { col } from "@/lib/firebase/admin";
import { HttpError, route } from "@/lib/security/http";
import { ownAccount } from "@/lib/services/accounts";
import { audit } from "@/lib/services/log";
import { ruleInput } from "@/lib/services/rule-input";
import { getRules } from "@/lib/services/tenants";

export const GET = route({ access: "viewer" }, async ({ tenantId }) => ({ rules: (await getRules(tenantId)).sort((a, b) => b.priority - a.priority) }));

export const POST = route({ access: "tenant_admin", body: ruleInput }, async ({ tenantId, body, actor }) => {
  if ((await getRules(tenantId)).length >= 300) throw new HttpError(409, "too_many_rules");
  for (const id of body.accountIds) if (!(await ownAccount(tenantId, id))) throw new HttpError(400, "invalid_input");
  const now = new Date();
  const ref = await col("rules").add({ ...body, tenantId, status: "active", createdAt: now, updatedAt: now });
  await audit(tenantId, actor.uid, "rule.created", ref.id);
  return { id: ref.id };
});
