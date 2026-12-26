import { z } from "zod";
import { env } from "@/lib/env";
import { facebookDialogUrl } from "@/lib/meta/facebook";
import { instagramAuthorizeUrl } from "@/lib/meta/instagram";
import { newState, PROVIDERS } from "@/lib/meta/oauth";
import { HttpError, route } from "@/lib/security/http";
import { atLeast, roleIn } from "@/lib/security/session";

const body = z.object({ tenant: z.string().regex(/^[A-Za-z0-9-]{3,40}$/), provider: z.enum(PROVIDERS) }).strict();
/** The address of Meta's own window. The app keeps the nonce, as the website keeps it in a cookie. */
export const POST = route({ access: "signed_in", body, perMinute: 10 }, async ({ actor, body: { tenant, provider } }) => {
  const role = await roleIn(actor, tenant);
  if (!role || !atLeast(role, "tenant_admin")) throw new HttpError(403, "forbidden");
  if (provider === "instagram" ? !env.hasInstagram() : !env.hasFacebook()) throw new HttpError(503, "not_configured");
  const { nonce, state } = newState(tenant, actor.uid, provider, true);
  return { nonce, url: String(provider === "instagram" ? instagramAuthorizeUrl(state) : facebookDialogUrl(state, provider === "facebook_instagram")) };
});
