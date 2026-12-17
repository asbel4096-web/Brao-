import { NextResponse } from "next/server";
import {
  getAdminApp,
  getAdminFirestore,
  jsonError,
  logAdminAction,
  verifyAdminRequest,
  FieldValue,
} from "@/lib/admin/api-helpers";
import { rejectTopupRequest, MoneyError } from "@/lib/wallet/server-money";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 10;

/**
 * POST /api/admin/topup/[requestId]/reject
 * body: { reason: string }
 *
 * يرفض طلب شحن:
 *  - يُحدّث status=rejected + reviewNote
 *  - لا يُغيّر الرصيد
 *  - يُرسل إشعاراً للمستخدم بالرفض + السبب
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

  let body: { reason?: string } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const reason = (body.reason || "").trim();
  if (!reason || reason.length < 3) {
    return jsonError("اكتب سبب الرفض", 400);
  }
  if (reason.length > 300) {
    return jsonError("السبب طويل جداً", 400);
  }

  const app = getAdminApp();
  const fs = getAdminFirestore(app);

  // Phase 0 (2026-12-17): read + update in ONE transaction, so an approve landing at the same
  // moment can never leave a request marked "rejected" whose money was credited.
  let reqData: { userId: string; amount: number };
  try {
    reqData = await rejectTopupRequest(fs, caller, requestId, reason);
  } catch (err: any) {
    const status = err instanceof MoneyError ? err.status : 400;
    return jsonError(err?.message || "فشل الرفض", status);
  }

  // Notification
  try {
    await fs.collection("notifications").add({
      userId: reqData.userId,
      type: "wallet_topup_rejected",
      title: "تم رفض طلب الشحن",
      body: `سبب الرفض: ${reason}`,
      link: "/profile",
      read: false,
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch {
    /* تجاهل */
  }

  await logAdminAction({
    adminUid: caller.uid,
    action: "topup_reject",
    targetType: "user",
    targetId: reqData.userId,
    reason,
    after: { requestId, amount: reqData.amount },
  });

  return NextResponse.json({ ok: true });
}
