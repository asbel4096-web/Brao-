import { z } from "zod";
import { getPlan } from "@/lib/billing/usage";
import { HttpError, route } from "@/lib/security/http";
import { atLeast } from "@/lib/security/session";
import { audit } from "@/lib/services/log";
import { invite, listMembers } from "@/lib/services/members";

export const GET = route({ access: "tenant_admin" }, async ({ tenantId, actor }) => ({
  members: (await listMembers(tenantId)).map((m) => ({ id: m.id, email: m.email, role: m.role, status: m.status, me: m.uid === actor.uid })),
  max: (await getPlan(tenantId)).plan.maxMembers,
}));

const body = z.object({ email: z.email().max(200), role: z.enum(["tenant_owner", "tenant_admin", "moderator", "viewer"]) });
export const POST = route({ access: "tenant_admin", body, perMinute: 10 }, async ({ tenantId, body, actor, role }) => {
  // Nobody hands out more power than they have.
  if (!atLeast(role, body.role)) throw new HttpError(403, "forbidden");
  const [members, { plan }] = await Promise.all([listMembers(tenantId), getPlan(tenantId)]);
  if (members.some((m) => m.email === body.email.toLowerCase())) throw new HttpError(409, "already_exists");
  if (members.length >= plan.maxMembers) throw new HttpError(402, "member_limit");
  await invite(tenantId, body.email, body.role);
  await audit(tenantId, actor.uid, "member.invited", "", { role: body.role });
});
