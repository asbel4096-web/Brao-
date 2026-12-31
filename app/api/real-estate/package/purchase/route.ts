import { NextResponse } from "next/server";
import { jsonError } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction, idempotencyKeyOf, INVALID_IDEMPOTENCY_KEY } from "@/lib/wallet/call-function";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * POST /api/real-estate/package/purchase — an office or a company buys 30 days of a package.
 * body: { packageId, price (as shown to them), idempotencyKey } → purchaseRealEstatePackage, which checks the
 * accepted documents, the flag, the package and the price again and charges the wallet through the ledger. The key is required:
 * a retry after a lost answer must never charge twice.
 */
export async function POST(request: Request) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Unauthorized", 401);
  let body: { packageId?: unknown; price?: unknown };
  try {
    body = (await request.json()) ?? {};
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  const idempotencyKey = idempotencyKeyOf(request, body);
  if (!idempotencyKey) return jsonError(INVALID_IDEMPOTENCY_KEY, 400);
  const r = await callWalletFunction("purchaseRealEstatePackage", idToken, {
    packageId: String(body.packageId ?? ""),
    price: body.price,
    idempotencyKey,
  });
  return NextResponse.json(r.body, { status: r.status });
}
