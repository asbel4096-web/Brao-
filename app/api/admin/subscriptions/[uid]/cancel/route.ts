import { NextResponse } from "next/server";
import { jsonError, logAdminAction } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction, uidOfAcceptedToken } from "@/lib/wallet/call-function";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 10;

/**
 * POST /api/admin/subscriptions/[uid]/cancel
 * body: { reason?: string, refund?: boolean }
 * response: { ok, refunded, refundAmount, balanceAfter }
 *
 * يُلغي اشتراك توثيق فوراً: verificationStatus = "cancelled"، verifiedUntil = الآن.
 * refund=true يُعيد آخر خصم توثيق مرة واحدة فقط (type="refund").
 *
 * Wallet Task 9 (2026-12-17, R32): a proxy to the walletVerificationCancel callable (money staff,
 * recent sign-in, never their own subscription; the refund goes through the ledger in the same
 * transaction). adminLogs keeps its entry after success.
 */
export async function POST(
  request: Request,
  { params }: { params: { uid: string } }
) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Missing Authorization Bearer token", 401);

  const targetUid = params.uid;
  if (!targetUid) return jsonError("Missing user id", 400);

  let body: { reason?: unknown; refund?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const reason = (typeof body?.reason === "string" ? body.reason.trim().slice(0, 300) : "") || "إلغاء من الأدمن";
  const wantRefund = body?.refund === true;

  const r = await callWalletFunction("walletVerificationCancel", idToken, {
    uid: targetUid,
    refund: wantRefund,
    reason,
  });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });

  const out = r.body as { refunded?: boolean; refundAmount?: number; balanceAfter?: number };
  await logAdminAction({
    adminUid: uidOfAcceptedToken(idToken) ?? "",
    action: "verification_cancel",
    targetType: "user",
    targetId: targetUid,
    reason,
    after: {
      status: "cancelled",
      refundIssued: out.refunded === true,
      refundAmount: out.refundAmount ?? 0,
    },
  });

  return NextResponse.json({
    ok: true,
    refunded: out.refunded === true,
    refundAmount: out.refundAmount ?? 0,
    balanceAfter: out.balanceAfter,
  });
}
