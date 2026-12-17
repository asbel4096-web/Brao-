import { NextResponse } from "next/server";
import { jsonError, logAdminAction } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction, uidOfAcceptedToken } from "@/lib/wallet/call-function";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * POST /api/admin/subscriptions/[uid]/grant
 * body: { plan: VerificationPlanKey, days?: number, reason?: string }
 * response: { ok, plan, verifiedUntil (ISO), extended }
 *
 * يمنح أدمن توثيقاً مجاناً لمستخدم:
 *  - لا يخصم من الرصيد؛
 *  - verificationStatus = "granted" (نُفرّق عن "active" للإحصاءات)؛
 *  - يمدّد إذا كان مشتركاً؛ days (1–730) بدل مدة الخطة إن أُرسل؛
 *  - يُسجّل في adminLogs.
 *
 * Wallet Task 9c (2026-12-18, R46): a proxy to the walletGrantVerification callable (money staff,
 * recent sign-in, never one's own account). No money moves, so no walletTransactions entry is
 * written any more; the callable writes an auditLogs entry, and this route keeps adminLogs.
 */
export async function POST(
  request: Request,
  { params }: { params: { uid: string } }
) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Missing Authorization Bearer token", 401);

  const targetUid = params.uid;
  if (!targetUid) return jsonError("المستخدم مطلوب", 400);

  let body: { plan?: unknown; days?: unknown; reason?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  const reason = (typeof body?.reason === "string" ? body.reason.trim().slice(0, 300) : "") || "توثيق مجاني من الأدمن";

  const r = await callWalletFunction("walletGrantVerification", idToken, {
    uid: targetUid,
    plan: body?.plan,
    ...(typeof body?.days === "number" ? { days: body.days } : {}),
    reason,
  });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });

  const out = r.body as { plan?: string; verifiedUntil?: string; extended?: boolean; durationDays?: number };
  await logAdminAction({
    adminUid: uidOfAcceptedToken(idToken) ?? "",
    action: "verification_grant",
    targetType: "user",
    targetId: targetUid,
    reason,
    after: {
      plan: out.plan,
      durationDays: out.durationDays,
      verifiedUntil: out.verifiedUntil,
      extended: out.extended === true,
    },
  });

  return NextResponse.json({
    ok: true,
    plan: out.plan,
    verifiedUntil: out.verifiedUntil,
    extended: out.extended === true,
  });
}
