import { NextResponse } from "next/server";
import { jsonError, logAdminAction } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction, uidOfAcceptedToken } from "@/lib/wallet/call-function";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * POST /api/admin/boosts/[listingId]/grant
 * body: { service: BoostServiceKey, days?: number, reason?: string }
 * response: { ok, service, expiresAt (ISO|null) }
 *
 * يمنح أدمن boost/featured/VIP مجاناً لإعلان:
 *  - لا يخصم من الرصيد؛ يمدّد فترة نشطة من نهايتها؛ days (1–365) بدل المدة الافتراضية إن أُرسل؛
 *  - يُسجّل في adminLogs.
 *
 * Wallet Task 9c (2026-12-18, R46): a proxy to the walletGrantBoost callable (money staff, recent
 * sign-in, never one's own listing). No money moves, so no walletTransactions entry is written any
 * more; the callable writes an auditLogs entry, and this route keeps adminLogs.
 */
export async function POST(
  request: Request,
  { params }: { params: { listingId: string } }
) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Missing Authorization Bearer token", 401);

  const listingId = params.listingId;
  if (!listingId) return jsonError("الإعلان مطلوب", 400);

  let body: { service?: unknown; days?: unknown; reason?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  const reason = (typeof body?.reason === "string" ? body.reason.trim().slice(0, 300) : "") || "منح من الأدمن";

  const r = await callWalletFunction("walletGrantBoost", idToken, {
    listingId,
    service: body?.service,
    ...(typeof body?.days === "number" ? { days: body.days } : {}),
    reason,
  });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });

  const out = r.body as { service?: string; expiresAt?: string | null; ownerId?: string; durationDays?: number };
  await logAdminAction({
    adminUid: uidOfAcceptedToken(idToken) ?? "",
    action: "boost_grant",
    targetType: "listing",
    targetId: listingId,
    reason,
    after: {
      service: out.service,
      durationDays: out.durationDays,
      ownerId: out.ownerId,
      expiresAt: out.expiresAt ?? undefined,
    },
  });

  return NextResponse.json({
    ok: true,
    service: out.service,
    expiresAt: out.expiresAt ?? null,
  });
}
