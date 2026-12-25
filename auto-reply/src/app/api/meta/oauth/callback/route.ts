import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { facebookPagesFromCode } from "@/lib/meta/facebook";
import { instagramAccountFromCode } from "@/lib/meta/instagram";
import { OAUTH_COOKIE, readState } from "@/lib/meta/oauth";
import { atLeast, getActor, roleIn } from "@/lib/security/session";
import { saveFound, type FoundAccount } from "@/lib/services/accounts";
import { audit, log } from "@/lib/services/log";

export const runtime = "nodejs";
export async function GET(req: NextRequest) {
  const back = (code: string) => {
    const r = NextResponse.redirect(`${env.baseUrl()}/dashboard/accounts?connect=${code}`);
    r.cookies.set(OAUTH_COOKIE, "", { path: "/api/meta/oauth", maxAge: 0 });
    return r;
  };
  try {
    const q = req.nextUrl.searchParams;
    const actor = await getActor();
    if (!actor) return back("signed_out");
    if (q.get("error")) return back("cancelled");
    const s = readState(q.get("state"), req.cookies.get(OAUTH_COOKIE)?.value, actor.uid);
    if (!s) return back("expired");
    // The role may have changed while the person was on Meta's page.
    const role = await roleIn(actor, s.tenantId);
    if (!role || !atLeast(role, "tenant_admin")) return back("forbidden");
    const code = q.get("code");
    if (!code) return back("failed");

    const found: FoundAccount[] = [];
    if (s.provider === "instagram") {
      const a = await instagramAccountFromCode(code);
      found.push({ platform: "instagram", externalId: a.webhookId, name: a.username, username: a.username, connection: "instagram_login", linkedPageId: null, token: a.token, metaUserId: a.userId, expiresAt: a.expiresAt });
    } else {
      const { userId, pages } = await facebookPagesFromCode(code, s.provider === "facebook_instagram");
      for (const p of pages) {
        const base = { connection: "facebook_login" as const, token: p.access_token, metaUserId: userId, expiresAt: null };
        found.push({ ...base, platform: "facebook", externalId: p.id, name: p.name, username: null, linkedPageId: null });
        const ig = p.instagram_business_account;
        if (ig) found.push({ ...base, platform: "instagram", externalId: ig.id, name: ig.username ?? p.name, username: ig.username ?? null, linkedPageId: p.id });
      }
    }
    if (!found.length) return back("none_found");
    const r = await saveFound(s.tenantId, found);
    await audit(s.tenantId, actor.uid, "account.found", s.provider, { ...r });
    return back(r.saved ? "found" : "taken");
  } catch (error) { log.error("oauth_callback_failed", { error }); return back("failed"); }
}
