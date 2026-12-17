import { NextResponse } from "next/server";
import { jsonError } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction } from "@/lib/wallet/call-function";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * POST /api/wallet/referrals/claim
 * Auth: المستخدم نفسه (أو طاقم الإدارة مع uid عند اعتماد إعلان مستخدم آخر)
 * body: { listingId: string, uid?: string }
 * response:
 *  - { ok: true, rewarded: true, rewardBC, referrerUid }
 *  - { ok: true, rewarded: false, reason, maxPerDay?, status? }
 *    reason ∈ disabled | already_claimed | no_referrer | listing_not_approved | self_referral |
 *             rate_limit | not_pending | referrer_missing | referrer_banned
 *
 * يُستدعى تلقائياً بعد نشر إعلان (أو من الأدمن بعد الاعتماد): 10 د.ل لكل من المُحيل والمُحال مرة واحدة
 * عند أول إعلان معتمد، وبحد 5 مكافآت يومياً لكل مُحيل.
 *
 * Wallet Task 9c (2026-12-18, R46): a proxy to the walletReferralClaim callable. The eligibility
 * checks, the reward and every write run there in one transaction, and both credits go through the
 * ledger, so the website no longer writes balances.
 */
export async function POST(request: Request) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Unauthorized", 401);

  let body: { listingId?: unknown; uid?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  const listingId = typeof body?.listingId === "string" ? body.listingId.trim() : "";
  if (!listingId) return jsonError("الإعلان مطلوب", 400);

  const r = await callWalletFunction("walletReferralClaim", idToken, {
    listingId,
    ...(typeof body?.uid === "string" && body.uid ? { uid: body.uid } : {}),
  });
  return NextResponse.json(r.body, { status: r.status });
}
