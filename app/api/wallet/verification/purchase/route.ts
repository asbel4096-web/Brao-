import { NextResponse } from "next/server";
import { jsonError } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction, idempotencyKeyOf, INVALID_IDEMPOTENCY_KEY } from "@/lib/wallet/call-function";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * POST /api/wallet/verification/purchase
 * Auth: المستخدم نفسه (بـidToken)
 * body: { plan: "basic" | "gold" | "vip" | "business" | "annual", idempotencyKey? }
 * response: { ok, plan, balanceBefore, balanceAfter, verifiedUntil (ISO), extended }
 *
 * Wallet Task 9 (2026-12-17, R30): a proxy to purchaseService({service: "verification", package}).
 * The callable keeps the website's rules (verification_paid flag, fixed plan prices, extend an
 * active subscription from its end) and charges through the ledger.
 */
export async function POST(request: Request) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Unauthorized", 401);

  let body: { plan?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  const idempotencyKey = idempotencyKeyOf(request, body);
  if (idempotencyKey === false) return jsonError(INVALID_IDEMPOTENCY_KEY, 400);

  const r = await callWalletFunction("purchaseService", idToken, {
    service: "verification",
    target: "",
    package: String(body?.plan ?? ""),
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });

  const out = r.body as {
    plan?: string;
    balanceBefore?: number;
    balanceAfter?: number;
    until?: string;
    extended?: boolean;
  };
  return NextResponse.json({
    ok: true,
    plan: out.plan,
    balanceBefore: out.balanceBefore,
    balanceAfter: out.balanceAfter,
    verifiedUntil: out.until,
    extended: out.extended === true,
  });
}
