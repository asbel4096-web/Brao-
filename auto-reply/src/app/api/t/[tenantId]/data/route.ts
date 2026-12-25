import { z } from "zod";
import { getDoc } from "@/lib/firebase/admin";
import { HttpError, route } from "@/lib/security/http";
import { deleteTenantData } from "@/lib/services/deletion";
import { audit } from "@/lib/services/log";
import type { Tenant } from "@/lib/services/tenants";

export const maxDuration = 60;
/** The owner types the business name to delete all of its comments, accounts, tokens and rules. */
export const DELETE = route({ access: "tenant_owner", body: z.object({ confirm: z.string() }), perMinute: 5 }, async ({ tenantId, body, actor }) => {
  if (body.confirm.trim() !== (await getDoc<Tenant>("tenants", tenantId))!.name) throw new HttpError(400, "confirm_mismatch");
  await deleteTenantData(tenantId, actor.uid);
  await audit(tenantId, actor.uid, "tenant.data_deleted");
});
