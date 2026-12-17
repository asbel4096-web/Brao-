import { NextResponse } from "next/server";
import { jsonError, logAdminAction } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction, uidOfAcceptedToken } from "@/lib/wallet/call-function";
import { readTopupRequest } from "@/lib/wallet/server-reads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 10;

/**
 * POST /api/admin/topup/[requestId]/reject
 * body: { reason: string }   // 3–300 characters
 * response: { ok: true }
 *
 * Wallet Task 9 (2026-12-17, R12/Task 4): a proxy to the rejectTopup callable (money staff, recent
 * sign-in, not their own request; pending or awaiting_second -> rejected in one transaction; it
 * notifies the user). The balance never changes. adminLogs keeps its entry after success.
 */
export async function POST(
  request: Request,
  { params }: { params: { requestId: string } }
) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Missing Authorization Bearer token", 401);

  const requestId = params.requestId;
  if (!requestId) return jsonError("Missing requestId", 400);

  let body: { reason?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 3) return jsonError("اكتب سبب الرفض", 400);
  if (reason.length > 300) return jsonError("السبب طويل جداً", 400);

  const r = await callWalletFunction("rejectTopup", idToken, { requestId, reason });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });

  const rq = await readTopupRequest(requestId);
  await logAdminAction({
    adminUid: uidOfAcceptedToken(idToken) ?? "",
    action: "topup_reject",
    targetType: "user",
    targetId: rq?.userId ?? "",
    reason,
    after: { requestId, amount: rq?.amount ?? null },
  });

  return NextResponse.json({ ok: true });
}
