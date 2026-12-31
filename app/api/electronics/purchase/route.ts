import { NextResponse } from "next/server";
import { jsonError } from "@/lib/admin/api-helpers";
import { purchaseRequest } from "@/lib/electronics/deals";
import { bearerToken, callWalletFunction, idempotencyKeyOf, INVALID_IDEMPOTENCY_KEY } from "@/lib/wallet/call-function";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * POST /api/electronics/purchase — promotion, a flash price, an auction or a plan of a store.
 * body: { service, …its fields, price (as shown to them) | usePlan, idempotencyKey }. The callable checks the owner, the flag and
 * the price again and charges the wallet through the ledger. The key is required: a retry after a lost answer must never charge twice.
 */
export async function POST(request: Request) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Unauthorized", 401);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  const asked = purchaseRequest(body);
  if (!asked) return jsonError("خدمة غير معروفة", 400);
  const idempotencyKey = idempotencyKeyOf(request, body);
  if (!idempotencyKey) return jsonError(INVALID_IDEMPOTENCY_KEY, 400);
  const r = await callWalletFunction(asked.callable, idToken, { ...asked.data, idempotencyKey });
  return NextResponse.json(r.body, { status: r.status });
}
