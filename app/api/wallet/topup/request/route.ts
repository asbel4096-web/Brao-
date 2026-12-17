import { NextResponse } from "next/server";
import { jsonError } from "@/lib/admin/api-helpers";
import { bearerToken, callWalletFunction, idempotencyKeyOf, INVALID_IDEMPOTENCY_KEY } from "@/lib/wallet/call-function";
import { matchTopupMethodId } from "@/lib/wallet/topup";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

const SENDER_REF_MAX = 64;
const METHOD_UNAVAILABLE = "طريقة الشحن غير متاحة";

/**
 * POST /api/wallet/topup/request
 * Auth: المستخدم نفسه
 * body (old clients): { amount, paymentMethod, contactNumber, note? }
 * body (new clients): { amount, methodId, senderRef, idempotencyKey? }
 * response: { ok, requestId, amount, status: "pending" }
 *
 * Wallet Task 9 (2026-12-17): a proxy to the requestTopup callable (Functions is the only money
 * backend). The old fields are mapped:
 *  - paymentMethod -> methodId: a panel method id as is; otherwise the panel method whose label
 *    matches it (or the label of the old website key, e.g. "bank_transfer" -> "تحويل بنكي");
 *    no match -> 409 "طريقة الشحن غير متاحة". With no enabled method the callable answers 409.
 *  - contactNumber (+ " - " + note) -> senderRef, cut to 64 characters.
 * لا يُضاف رصيد هنا - فقط طلب. الرصيد يُضاف عند موافقة طاقم المال.
 */
export async function POST(request: Request) {
  const idToken = bearerToken(request);
  if (!idToken) return jsonError("Unauthorized", 401);

  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  if (!body || typeof body !== "object") body = {};

  const idempotencyKey = idempotencyKeyOf(request, body);
  if (idempotencyKey === false) return jsonError(INVALID_IDEMPOTENCY_KEY, 400);

  const amount = Number(body.amount);
  const sentMethod = String(body.methodId ?? body.paymentMethod ?? "");

  const methods = await callWalletFunction("walletGetTopupMethods", idToken, {});
  if (methods.status !== 200) return NextResponse.json(methods.body, { status: methods.status });
  const list = (methods.body as { methods?: Array<{ id: string; label: string }> } | null)?.methods ?? [];
  const methodId = matchTopupMethodId(sentMethod, list);
  // An empty list = top-up unavailable: the callable gives its own message for that.
  if (!methodId && list.length > 0) return jsonError(METHOD_UNAVAILABLE, 409);

  const senderRef = typeof body.senderRef === "string"
    ? body.senderRef
    : [String(body.contactNumber ?? "").trim(), String(body.note ?? "").trim()]
        .filter(Boolean)
        .join(" - ")
        .slice(0, SENDER_REF_MAX);

  const r = await callWalletFunction("requestTopup", idToken, {
    amount,
    methodId: methodId ?? sentMethod,
    senderRef,
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });

  const out = r.body as { requestId?: string };
  return NextResponse.json({
    ok: true,
    requestId: out.requestId,
    amount,
    status: "pending",
  });
}
