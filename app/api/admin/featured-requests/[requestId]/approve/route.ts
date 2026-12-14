import { NextResponse } from "next/server";
import {
  getAdminApp,
  getAdminFirestore,
  jsonError,
  verifyAdminRequest,
  logAdminAction,
} from "@/lib/admin/api-helpers";
import { ApproveError, approveFeaturedRequest } from "@/lib/admin/featured-approve";

/**
 * POST /api/admin/featured-requests/[requestId]/approve   Body: { days: 3 | 7 | 14 }
 *
 * 2026-12-15 (owner-approved permission matrix): approving a featured request grants a paid
 * promotion, so it runs here (Admin SDK) instead of the browser. Firestore rules stop staff from
 * writing promotion fields from a client. Requires listings.feature (super_admin, admin; banned
 * accounts and revoked tokens are refused by verifyAdminRequest); nobody approves a request for
 * their own listing; one approval per request; logged in adminLogs.
 */
const PERMISSION = "listings.feature";

export async function POST(
  request: Request,
  { params }: { params: { requestId: string } }
) {
  const res = await verifyAdminRequest(request, PERMISSION);
  if (res instanceof NextResponse) return res;
  const caller = res;

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonError("بيانات غير صالحة", 400);
  }
  const days = Number(body?.days);

  let result;
  try {
    result = await approveFeaturedRequest(getAdminFirestore(getAdminApp()), caller.uid, params.requestId, days);
  } catch (e: any) {
    if (e instanceof ApproveError) return jsonError(e.message, e.status);
    return jsonError(e?.message || "تعذّر اعتماد الطلب", 500);
  }

  await logAdminAction({
    adminUid: caller.uid,
    action: "featured_request_approve",
    targetType: "listing",
    targetId: result.listingId,
    after: { requestId: params.requestId, days, featuredUntilMs: result.untilMs, role: caller.role },
  });

  return NextResponse.json({ ok: true, featuredUntilMs: result.untilMs });
}
