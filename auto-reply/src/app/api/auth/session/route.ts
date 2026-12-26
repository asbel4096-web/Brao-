import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { adminAuth } from "@/lib/firebase/admin";
import { acceptInvites } from "@/lib/services/members";
import { allow } from "@/lib/security/rate-limit";
import { checkOrigin, failure, HttpError, json } from "@/lib/security/http";
import { getActor, isBanned, SESSION_COOKIE, SESSION_MS } from "@/lib/security/session";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    checkOrigin(req);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    if (!(await allow(`login:${ip}`, 20))) throw new HttpError(429, "too_many_requests");
    const { idToken } = (await req.json().catch(() => ({}))) as { idToken?: unknown };
    if (typeof idToken !== "string" || idToken.length > 5000) throw new HttpError(400, "invalid_input");
    let d;
    try { d = await adminAuth().verifyIdToken(idToken, true); } catch { throw new HttpError(401, "signed_out"); }
    // A stolen old token cannot be turned into a long session.
    if (Date.now() / 1000 - d.auth_time > 300) throw new HttpError(401, "sign_in_again");
    if (await isBanned(d.uid)) throw new HttpError(403, "forbidden");
    const cookie = await adminAuth().createSessionCookie(idToken, { expiresIn: SESSION_MS });
    (await cookies()).set(SESSION_COOKIE, cookie, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_MS / 1000 });
    await acceptInvites({ uid: d.uid, email: d.email ?? null, emailVerified: d.email_verified === true, superAdmin: false });
    return json({ ok: true });
  } catch (e) { return failure(e, req); }
}

export async function DELETE(req: NextRequest) {
  try {
    checkOrigin(req);
    if (req.nextUrl.searchParams.get("everywhere") === "1") {
      const actor = await getActor(req);
      if (!actor) throw new HttpError(401, "signed_out");
      await adminAuth().revokeRefreshTokens(actor.uid);
    }
    (await cookies()).delete(SESSION_COOKIE);
    return json({ ok: true });
  } catch (e) { return failure(e, req); }
}
