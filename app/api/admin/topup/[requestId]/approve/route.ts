import { NextResponse } from "next/server";
import { jsonError, logAdminAction } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction, uidOfAcceptedToken } from "@/lib/wallet/call-function";
import { readLedgerEntry, readTopupRequest } from "@/lib/wallet/server-reads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

const AWAITING_SECOND_MESSAGE = "بانتظار موافقة ثانية";

/**
 * POST /api/admin/topup/[requestId]/approve
 * body: { note?: string }
 * response: { ok, requestId, amount, balanceAfter, status, txId? , message? }
 *
 * Wallet Task 9 (2026-12-17, R12/Task 4): a proxy to the approveTopup callable — money staff only,
 * signed in within config/wallet.recentLoginSec, never their own request; it credits through the
 * ledger in one transaction and notifies the user.
 *  - status "approved": amount and balanceAfter come from the ledger entry.
 *  - status "awaiting_second" (amount over the second-approval threshold): 200 with the request
 *    amount, balanceAfter null (no money moved) and the message «بانتظار موافقة ثانية».
 * adminLogs keeps its entry (the app's and website's audit-log screens read it) after success.
 */
export async function POST(
  request: Request,
  { params }: { params: { requestId: string } }
) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Missing Authorization Bearer token", 401);

  const requestId = params.requestId;
  if (!requestId) return jsonError("Missing requestId", 400);

  let body: { note?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 300) : "";

  const r = await callWalletFunction("approveTopup", idToken, { requestId, ...(note ? { note } : {}) });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });

  const out = r.body as { status?: string; txId?: string };
  const adminUid = uidOfAcceptedToken(idToken) ?? "";

  if (out.status === "awaiting_second") {
    const rq = await readTopupRequest(requestId);
    await logAdminAction({
      adminUid,
      action: "topup_first_approve",
      targetType: "user",
      targetId: rq?.userId ?? "",
      reason: note || undefined,
      after: { requestId, amount: rq?.amount ?? null, status: "awaiting_second" },
    });
    return NextResponse.json({
      ok: true,
      requestId,
      amount: rq?.amount ?? null,
      balanceAfter: null,
      status: "awaiting_second",
      message: AWAITING_SECOND_MESSAGE,
    });
  }

  const entry = await readLedgerEntry(out.txId);
  await logAdminAction({
    adminUid,
    action: "topup_approve",
    targetType: "user",
    targetId: entry?.userId ?? "",
    reason: note || undefined,
    after: {
      requestId,
      amount: entry?.amount ?? null,
      balanceAfter: entry?.balanceAfter ?? null,
      txId: out.txId ?? null,
    },
  });

  return NextResponse.json({
    ok: true,
    requestId,
    amount: entry?.amount ?? null,
    balanceAfter: entry?.balanceAfter ?? null,
    status: "approved",
    txId: out.txId ?? null,
  });
}
