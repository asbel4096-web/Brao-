import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { APP_RETURN, isAppState, OAUTH_COOKIE, readState } from "@/lib/meta/oauth";
import { getActor } from "@/lib/security/session";
import { finishConnect } from "@/lib/services/connect";
import { log } from "@/lib/services/log";

export const runtime = "nodejs";
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  // Started in the phone app: hand Meta's answer back to it. Nothing is saved here. The app finishes with the
  // signed-in person's own token, so a link sent to somebody else cannot attach their Page to a stranger's business.
  if (isAppState(q.get("state"))) {
    const to = new URLSearchParams({ state: q.get("state")!, ...(q.get("code") && !q.get("error") ? { code: q.get("code")! } : { error: "cancelled" }) });
    return new Response(null, { status: 302, headers: { Location: `${APP_RETURN}?${to}`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  }
  const back = (code: string) => {
    const r = NextResponse.redirect(`${env.baseUrl()}/dashboard/accounts?connect=${code}`);
    r.cookies.set(OAUTH_COOKIE, "", { path: "/api/meta/oauth", maxAge: 0 });
    return r;
  };
  try {
    const actor = await getActor();
    if (!actor) return back("signed_out");
    if (q.get("error")) return back("cancelled");
    const s = readState(q.get("state"), req.cookies.get(OAUTH_COOKIE)?.value, actor.uid);
    if (!s) return back("expired");
    const code = q.get("code");
    return back(code ? await finishConnect(actor, s, code) : "failed");
  } catch (error) { log.error("oauth_callback_failed", { error }); return back("failed"); }
}
