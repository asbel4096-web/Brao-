import { NextResponse } from "next/server";
import { jsonError } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction } from "@/lib/wallet/call-function";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

/**
 * POST /api/wallet/boost/resume
 * Auth: مالك الإعلان.
 * body: { listingId }
 * response: { ok, status: "active", boostedUntil (ISO) }
 *
 * Wallet Task 9 (2026-12-17, R30): a proxy to the resumeBoost callable (boostedUntil = now + the
 * frozen remainder; no money moves).
 */
export async function POST(request: Request) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Unauthorized", 401);

  let body: { listingId?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const r = await callWalletFunction("resumeBoost", idToken, { listingId: String(body?.listingId ?? "").trim() });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });

  const out = r.body as { boostedUntil?: string };
  return NextResponse.json({
    ok: true,
    status: "active",
    boostedUntil: out.boostedUntil ?? null,
  });
}
