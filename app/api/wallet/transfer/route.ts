import { NextResponse } from "next/server";
import { jsonError } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction, idempotencyKeyOf, INVALID_IDEMPOTENCY_KEY } from "@/lib/wallet/call-function";
import { readLedgerEntry } from "@/lib/wallet/server-reads";
import { recipientPhoneVariants } from "@/lib/wallet/transfer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 20;

const NO_RECIPIENT = "لا يوجد مستخدم بهذا الرقم";

/**
 * POST /api/wallet/transfer
 * Body: { recipientPhone: string, amount: number, note?: string, idempotencyKey?: string }
 *       (or the `Idempotency-Key` header)
 * Response: { success, amount, recipientName, newBalance }
 *
 * Wallet Task 9 (2026-12-17, R21): a proxy to the transferBalance callable ONLY. The website no
 * longer moves money or keeps its own daily counter: limits, the kill switch (config/wallet p2p)
 * and the one daily counter live in Functions.
 *  1. The recipient phone is resolved to a uid with the findWalletRecipient callable (Auth phone
 *     first, then a unique profile phone) — not found -> 404 as before.
 *  2. transferBalance({toUid, amount, note, idempotencyKey}) moves the money (one ledger pair).
 *  3. newBalance = balanceAfter of the sender's ledger entry (exact, also on a key replay).
 */
export async function POST(request: Request) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("غير مصرّح", 401);

  const body = (await request.json().catch(() => ({}))) || {};
  const recipientPhoneRaw = String(body.recipientPhone || "").trim();
  if (!recipientPhoneRaw) return jsonError("رقم هاتف المستلم مطلوب", 400);

  const idempotencyKey = idempotencyKeyOf(request, body);
  if (idempotencyKey === false) return jsonError(INVALID_IDEMPOTENCY_KEY, 400);

  const phones = recipientPhoneVariants(recipientPhoneRaw);
  if (phones.length === 0) return jsonError(NO_RECIPIENT, 404);
  const found = await callWalletFunction("findWalletRecipient", idToken, { phones });
  if (found.status !== 200) {
    if ((found.body as { code?: string } | null)?.code === "not-found") return jsonError(NO_RECIPIENT, 404);
    return NextResponse.json(found.body, { status: found.status });
  }
  const recipient = found.body as { uid?: string; name?: string | null };
  if (!recipient?.uid) return jsonError(NO_RECIPIENT, 404);

  const amount = Number(body.amount);
  const note = String(body.note || "").trim();
  const sent = await callWalletFunction("transferBalance", idToken, {
    toUid: recipient.uid,
    amount,
    ...(note ? { note } : {}),
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });
  if (sent.status !== 200) return NextResponse.json(sent.body, { status: sent.status });

  const entry = await readLedgerEntry((sent.body as { txId?: unknown } | null)?.txId);
  return NextResponse.json({
    success: true,
    amount,
    recipientName: recipient.name || "مستخدم",
    newBalance: entry?.balanceAfter ?? null,
  });
}
