import { NextResponse } from "next/server";
import { jsonError, logAdminAction } from "@/lib/admin/api-helpers";
import {
  bearerToken,
  callWalletFunction,
  idempotencyKeyOf,
  INVALID_IDEMPOTENCY_KEY,
  uidOfAcceptedToken,
} from "@/lib/wallet/call-function";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const AWAITING_SECOND_MESSAGE = "بانتظار موافقة ثانية";
const REASON_MAX = 300;

/**
 * POST /api/admin/wallet/[uid]/adjust
 * body: {
 *   amount: number,      // integer: الموجب=إيداع، السالب=خصم
 *   reason: string,      // 3–300 characters, for the audit trail
 *   type?, metadata?     // accepted and ignored (the history type is always "admin_adjust")
 * }
 * response (posted):          { ok, txId, balanceBefore, balanceAfter, status: "posted" }
 * response (awaiting_second): { ok, txId: null, balanceBefore: null, balanceAfter: null,
 *                               status: "awaiting_second", requestId, message }
 *
 * Wallet Task 9 (2026-12-17, R37): a proxy to the walletAdjust callable — money staff, recent
 * sign-in, never their own balance, |amount| ≤ 100,000, never below zero. An amount that brings the
 * staff member's day total to config/wallet.secondApprovalAt waits for a second money-staff
 * approver (walletAdjustApprove) and raises a `large_adjust` alert. adminLogs keeps its entry.
 */
export async function POST(
  request: Request,
  { params }: { params: { uid: string } }
) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Missing Authorization Bearer token", 401);

  const targetUid = params.uid;
  if (!targetUid) return jsonError("Missing user id", 400);

  let body: { amount?: unknown; reason?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const amount = Number(body?.amount);
  if (!Number.isSafeInteger(amount) || amount === 0) {
    return jsonError("المبلغ يجب أن يكون عدداً صحيحاً غير صفر", 400);
  }
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (reason.length > REASON_MAX) return jsonError("السبب طويل جداً", 400);

  const idempotencyKey = idempotencyKeyOf(request, body);
  if (idempotencyKey === false) return jsonError(INVALID_IDEMPOTENCY_KEY, 400);

  const r = await callWalletFunction("walletAdjust", idToken, {
    uid: targetUid,
    amount,
    reason,
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });

  const out = r.body as {
    status?: string;
    txId?: string;
    balanceBefore?: number;
    balanceAfter?: number;
    requestId?: string;
  };
  const adminUid = uidOfAcceptedToken(idToken) ?? "";

  if (out.status === "awaiting_second") {
    await logAdminAction({
      adminUid,
      action: "wallet_adjust_request",
      targetType: "user",
      targetId: targetUid,
      reason,
      after: { amount, requestId: out.requestId ?? null, status: "awaiting_second" },
    });
    return NextResponse.json({
      ok: true,
      txId: null,
      balanceBefore: null,
      balanceAfter: null,
      status: "awaiting_second",
      requestId: out.requestId,
      message: AWAITING_SECOND_MESSAGE,
    });
  }

  await logAdminAction({
    adminUid,
    action: "wallet_adjust",
    targetType: "user",
    targetId: targetUid,
    reason,
    before: { balance: out.balanceBefore },
    after: { balance: out.balanceAfter, amount, type: "admin_adjust", txId: out.txId },
  });

  return NextResponse.json({
    ok: true,
    txId: out.txId,
    balanceBefore: out.balanceBefore,
    balanceAfter: out.balanceAfter,
    status: "posted",
  });
}
