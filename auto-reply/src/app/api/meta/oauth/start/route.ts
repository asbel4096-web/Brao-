import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { facebookDialogUrl } from "@/lib/meta/facebook";
import { instagramAuthorizeUrl } from "@/lib/meta/instagram";
import { newState, OAUTH_COOKIE, PROVIDERS, type Provider } from "@/lib/meta/oauth";
import { log } from "@/lib/services/log";
import { atLeast, getActor, roleIn } from "@/lib/security/session";

export const runtime = "nodejs";
export async function GET(req: NextRequest) {
  const back = (code: string) => NextResponse.redirect(`${env.baseUrl()}/dashboard/accounts?connect=${code}`);
  try {
    const tenantId = req.nextUrl.searchParams.get("tenant") ?? "", provider = req.nextUrl.searchParams.get("provider") as Provider;
    const actor = await getActor();
    if (!actor) return NextResponse.redirect(`${env.baseUrl()}/login`);
    const role = /^[A-Za-z0-9-]{3,40}$/.test(tenantId) ? await roleIn(actor, tenantId) : null;
    if (!PROVIDERS.includes(provider) || !role || !atLeast(role, "tenant_admin")) return back("forbidden");
    if (provider === "instagram" ? !env.hasInstagram() : !env.hasFacebook()) return back("not_configured");
    const { nonce, state } = newState(tenantId, actor.uid, provider);
    const res = NextResponse.redirect(provider === "instagram" ? instagramAuthorizeUrl(state) : facebookDialogUrl(state, provider === "facebook_instagram"));
    res.cookies.set(OAUTH_COOKIE, nonce, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/meta/oauth", maxAge: 600 });
    return res;
  } catch (error) { log.error("oauth_start_failed", { error }); return back("failed"); }
}
