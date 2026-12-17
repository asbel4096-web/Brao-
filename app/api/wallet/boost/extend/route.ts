import { NextResponse } from "next/server";
import { jsonError } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction, idempotencyKeyOf, INVALID_IDEMPOTENCY_KEY } from "@/lib/wallet/call-function";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * POST /api/wallet/boost/extend
 * Auth: مالك الإعلان.
 * body: { listingId, days, idempotencyKey? }   // days ∈ {3, 7, 15, 30}
 * response: { ok, addedDays, balanceAfter }
 *
 * Wallet Task 9 (2026-12-17, R30): a proxy to purchaseService({service: "boost_extend", target,
 * package: days}). The callable charges through the ledger, adds the days (active / paused /
 * expired campaign, as before) and sends the "تم تمديد حملتك" notification.
 */
export async function POST(request: Request) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Unauthorized", 401);

  let body: { listingId?: unknown; days?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  const idempotencyKey = idempotencyKeyOf(request, body);
  if (idempotencyKey === false) return jsonError(INVALID_IDEMPOTENCY_KEY, 400);

  const r = await callWalletFunction("purchaseService", idToken, {
    service: "boost_extend",
    target: String(body?.listingId ?? "").trim(),
    package: String(body?.days ?? ""),
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });

  const out = r.body as { addedDays?: number; balanceAfter?: number };
  return NextResponse.json({
    ok: true,
    addedDays: out.addedDays,
    balanceAfter: out.balanceAfter,
  });
}
