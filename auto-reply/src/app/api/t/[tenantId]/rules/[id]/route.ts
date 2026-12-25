import { col, getDoc } from "@/lib/firebase/admin";
import { HttpError, route } from "@/lib/security/http";
import { ownAccount } from "@/lib/services/accounts";
import { audit } from "@/lib/services/log";
import { ruleInput } from "@/lib/services/rule-input";
import type { Rule } from "@/types";

const own = async (tenantId: string, id: string) => {
  const r = /^[A-Za-z0-9]{1,60}$/.test(id) ? await getDoc<Rule>("rules", id) : null;
  if (r?.tenantId !== tenantId) throw new HttpError(404, "not_found");
};
export const PUT = route({ access: "tenant_admin", body: ruleInput }, async ({ tenantId, params, body, actor }) => {
  await own(tenantId, params.id!);
  for (const id of body.accountIds) if (!(await ownAccount(tenantId, id))) throw new HttpError(400, "invalid_input");
  await col("rules").doc(params.id!).update({ ...body, updatedAt: new Date() });
  await audit(tenantId, actor.uid, "rule.changed", params.id!);
});
export const DELETE = route({ access: "tenant_admin" }, async ({ tenantId, params, actor }) => {
  await own(tenantId, params.id!);
  await col("rules").doc(params.id!).delete();
  await audit(tenantId, actor.uid, "rule.deleted", params.id!);
});
