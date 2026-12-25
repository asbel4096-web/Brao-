import { z } from "zod";
import { col, getDoc, plain } from "@/lib/firebase/admin";
import { getPlan, monthKey, usageId, type Usage } from "@/lib/billing/usage";
import { HttpError, route } from "@/lib/security/http";
import { audit } from "@/lib/services/log";
import { createTenant, getSettings, type Tenant } from "@/lib/services/tenants";

export const GET = route({ access: "platform" }, async () => ({
  tenants: await Promise.all((await col("tenants").limit(200).get()).docs.map(async (d) => {
    const [p, u, s] = await Promise.all([getPlan(d.id), getDoc<Usage>("usage", usageId(d.id, monthKey())), getSettings(d.id)]);
    return { ...plain<Tenant>(d.data()), id: d.id, planId: p.subscription?.planId ?? null, subscriptionStatus: p.subscription?.status ?? null, renewsAt: p.subscription?.renewsAt ?? null, comments: u?.comments ?? 0, aiMicros: u?.aiMicros ?? 0, listingSource: s.listingSource };
  })),
}));

const body = z.object({
  // "platform" is the document that holds the platform-wide stop.
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{2,38}$/).refine((x) => x !== "platform"), name: z.string().trim().min(2).max(80), planId: z.string().regex(/^[a-z0-9-]{2,30}$/),
  ownerEmail: z.email().max(200), listingSource: z.enum(["none", "bratsho_car"]).default("none"),
});
export const POST = route({ access: "platform", body }, async ({ body, actor }) => {
  if (body.id === "platform") throw new HttpError(400, "invalid_input");
  if (await getDoc("tenants", body.id)) throw new HttpError(409, "already_exists");
  await createTenant(body);
  await audit(body.id, actor.uid, "tenant.created", body.id);
  return { id: body.id };
});
