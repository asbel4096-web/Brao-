import { z } from "zod";
import { col, db, getDoc } from "@/lib/firebase/admin";
import { HttpError, route } from "@/lib/security/http";
import { audit } from "@/lib/services/log";
import { SUBSCRIPTION_STATUSES } from "@/types";

const body = z.object({
  status: z.enum(["active", "suspended"]).optional(), planId: z.string().regex(/^[a-z0-9-]{2,30}$/).optional(),
  subscriptionStatus: z.enum(SUBSCRIPTION_STATUSES).optional(), renewsAt: z.coerce.date().optional(), listingSource: z.enum(["none", "bratsho_car"]).optional(),
}).strict();
export const PATCH = route({ access: "platform", body }, async ({ params, body, actor }) => {
  const id = params.id!;
  if (!/^[a-z0-9-]{3,40}$/.test(id) || !(await getDoc("tenants", id))) throw new HttpError(404, "not_found");
  const now = new Date(), b = db().batch();
  if (body.status) b.update(col("tenants").doc(id), { status: body.status, updatedAt: now });
  const sub = { ...(body.planId && { planId: body.planId }), ...(body.subscriptionStatus && { status: body.subscriptionStatus }), ...(body.renewsAt && { renewsAt: body.renewsAt }) };
  if (Object.keys(sub).length) b.set(col("subscriptions").doc(id), { ...sub, tenantId: id, updatedAt: now }, { merge: true });
  if (body.listingSource) b.set(col("settings").doc(id), { listingSource: body.listingSource, tenantId: id, updatedAt: now }, { merge: true });
  await b.commit();
  await audit(id, actor.uid, "tenant.changed", id, { ...body, renewsAt: body.renewsAt?.toISOString() });
});
