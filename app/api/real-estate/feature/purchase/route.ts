import { NextResponse } from "next/server";
import { jsonError } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction, idempotencyKeyOf, INVALID_IDEMPOTENCY_KEY } from "@/lib/wallet/call-function";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * POST /api/real-estate/feature/purchase — the signed-in owner features their listing.
 * body: { listingId, price (as shown to them), idempotencyKey } → purchaseRealEstateFeature, which checks the
 * owner, the flag, the listing and the price again and charges the wallet through the ledger. The key is required:
 * a retry after a lost answer must never charge twice.
 */
export async function POST(request: Request) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Unauthorized", 401);
  let body: { listingId?: unknown; price?: unknown };
  try {
    body = (await request.json()) ?? {};
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  const idempotencyKey = idempotencyKeyOf(request, body);
  if (!idempotencyKey) return jsonError(INVALID_IDEMPOTENCY_KEY, 400);
  const r = await callWalletFunction("purchaseRealEstateFeature", idToken, {
    listingId: String(body.listingId ?? ""),
    price: body.price,
    idempotencyKey,
  });
  return NextResponse.json(r.body, { status: r.status });
}
