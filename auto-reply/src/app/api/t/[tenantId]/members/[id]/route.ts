import { z } from "zod";
import { col, db, plain } from "@/lib/firebase/admin";
import { HttpError, route } from "@/lib/security/http";
import { atLeast, type Member } from "@/lib/security/session";
import { audit } from "@/lib/services/log";
import type { Role } from "@/types";

/** Changes or removes a member, and never leaves a tenant without an owner. */
async function change(tenantId: string, id: string, role: Role, next: Role | null) {
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(id)) throw new HttpError(404, "not_found");
  const ref = col("members").doc(id);
  await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const m = s.exists ? plain<Member>(s.data()) : null;
    if (!m || m.tenantId !== tenantId) throw new HttpError(404, "not_found");
    if (!atLeast(role, m.role) || (next && !atLeast(role, next))) throw new HttpError(403, "forbidden");
    if (m.role === "tenant_owner" && m.status === "active" && next !== "tenant_owner") {
      const owners = await tx.get(col("members").where("tenantId", "==", tenantId).where("role", "==", "tenant_owner").where("status", "==", "active"));
      if (owners.size < 2) throw new HttpError(409, "last_owner");
    }
    if (next) tx.update(ref, { role: next, updatedAt: new Date() }); else tx.delete(ref);
  });
}
const body = z.object({ role: z.enum(["tenant_owner", "tenant_admin", "moderator", "viewer"]) });
export const PATCH = route({ access: "tenant_admin", body }, async ({ tenantId, params, body, role, actor }) => {
  await change(tenantId, params.id!, role, body.role);
  await audit(tenantId, actor.uid, "member.role_changed", "", { role: body.role });
});
export const DELETE = route({ access: "tenant_admin" }, async ({ tenantId, params, role, actor }) => {
  await change(tenantId, params.id!, role, null);
  await audit(tenantId, actor.uid, "member.removed");
});
