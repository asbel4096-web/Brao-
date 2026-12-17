import { NextResponse } from "next/server";
import { jsonError } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction, idempotencyKeyOf, INVALID_IDEMPOTENCY_KEY } from "@/lib/wallet/call-function";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

/**
 * POST /api/wallet/boost/purchase
 * Auth: المستخدم نفسه (مالك الإعلان)
 * body: { listingId: string, service: "featured" | "boost" | "vip" | "urgent", idempotencyKey? }
 * response: { ok, service, balanceBefore, balanceAfter, expiresAt (ISO|null), listingTitle }
 *
 * Wallet Task 9 (2026-12-17, R30): a proxy to purchaseService({service: "boost", target, package}).
 * The callable keeps the website's rules (feature flag, approved own listing, stacking, prices from
 * config/app.promoPricing) and charges through the ledger. expiresAt = the callable's `until`
 * (for a paused campaign: the end if resumed now).
 */
export async function POST(request: Request) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Unauthorized", 401);

  let body: { listingId?: unknown; service?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  const idempotencyKey = idempotencyKeyOf(request, body);
  if (idempotencyKey === false) return jsonError(INVALID_IDEMPOTENCY_KEY, 400);

  const r = await callWalletFunction("purchaseService", idToken, {
    service: "boost",
    target: String(body?.listingId ?? "").trim(),
    package: String(body?.service ?? ""),
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });

  const out = r.body as {
    service?: string;
    balanceBefore?: number;
    balanceAfter?: number;
    until?: string;
    listingTitle?: string;
  };
  return NextResponse.json({
    ok: true,
    service: out.service,
    balanceBefore: out.balanceBefore,
    balanceAfter: out.balanceAfter,
    expiresAt: out.until ?? null,
    listingTitle: out.listingTitle ?? "",
  });
}
