import { NextResponse } from "next/server";
import {
  getAdminApp,
  getAdminFirestore,
  jsonError,
  logAdminAction,
  verifyAdminRequest,
  FieldValue,
} from "@/lib/admin/api-helpers";
import { approveTopupRequest, MoneyError, type ApproveTopupResult } from "@/lib/wallet/server-money";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

/**
 * POST /api/admin/topup/[requestId]/approve
 * body: { note?: string }
 *
 * يقبل طلب شحن:
 *  - يقرأ الطلب + يفحص status=pending
 *  - transactional:
 *      - يكتب walletTransactions/{txId} بـtype=credit
 *      - يُحدّث users/{uid}.balance += amount
 *      - يُحدّث topupRequests/{id}.status=approved, reviewedBy, txId
 *  - يُنشئ notifications/{} للمستخدم بقبول الطلب
 *  - يُسجّل في adminLogs
 */

export async function POST(
  request: Request,
  { params }: { params: { requestId: string } }
) {
  const result = await verifyAdminRequest(request, "finance.manage");
  if (result instanceof NextResponse) return result;
  const caller = result;

  const requestId = params.requestId;
  if (!requestId) return jsonError("Missing requestId", 400);

  let body: { note?: string } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const note = (body.note || "").trim().slice(0, 300) || null;

  const app = getAdminApp();
  const fs = getAdminFirestore(app);

  // Phase 0 (2026-12-17): one transaction + no approving a top-up into your own wallet.
  let txData: ApproveTopupResult;
  try {
    txData = await approveTopupRequest(fs, caller, requestId, note);
  } catch (err: any) {
    const status = err instanceof MoneyError ? err.status : 400;
    return jsonError(err?.message || "فشلت الموافقة", status);
  }

  // Notification (خارج الـtransaction، best-effort)
  try {
    await fs.collection("notifications").add({
      userId: txData.userId,
      type: "wallet_topup_approved",
      title: "تمت الموافقة على طلب الشحن",
      body: `تم إضافة ${txData.amount} BC إلى رصيدك`,
      link: "/profile",
      read: false,
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch {
    /* تجاهل - فشل الإشعار لا يُفشل الموافقة */
  }

  await logAdminAction({
    adminUid: caller.uid,
    action: "topup_approve",
    targetType: "user",
    targetId: txData.userId,
    reason: note || undefined,
    after: {
      requestId,
      amount: txData.amount,
      balanceBefore: txData.balanceBefore,
      balanceAfter: txData.balanceAfter,
      txId: txData.txId,
    },
  });

  return NextResponse.json({
    ok: true,
    requestId,
    amount: txData.amount,
    balanceAfter: txData.balanceAfter,
  });
}
