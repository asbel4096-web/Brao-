import { getProvider } from "@/lib/ai";
import { route } from "@/lib/security/http";
import { env } from "@/lib/env";
import { col, getDoc } from "@/lib/firebase/admin";
import { membershipsOf } from "@/lib/services/members";
import { platformStopped, type Tenant } from "@/lib/services/tenants";

export const GET = route({ access: "signed_in" }, async ({ actor }) => {
  const mine = await membershipsOf(actor.uid);
  const tenants = actor.superAdmin
    ? (await col("tenants").limit(200).get()).docs.map((d) => ({ id: d.id, name: d.data().name as string, role: "super_admin" }))
    : (await Promise.all(mine.map(async (m) => { const t = await getDoc<Tenant>("tenants", m.tenantId); return t && { id: t.id, name: t.name, role: m.role }; }))).filter(Boolean);
  return {
    user: { email: actor.email, emailVerified: actor.emailVerified, superAdmin: actor.superAdmin }, tenants,
    platform: { stopped: await platformStopped(), publishing: env.publishingEnabled(), facebook: env.hasFacebook(), instagram: env.hasInstagram(), ai: !!getProvider()?.price },
  };
});
