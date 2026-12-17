import {
  FieldValue,
  type DocumentReference,
  type Firestore,
  type Transaction,
} from "firebase-admin/firestore";

/**
 * Wallet Phase 0 (2026-12-17): server-only money helpers shared by the website money routes.
 *
 * - No self-dealing: staff never approve, credit, grant or refund to their own account.
 * - Top-up approve AND reject run in one transaction each (no "rejected but credited" race).
 * - Optional client idempotency key, bound to the caller: a retried purchase/transfer returns
 *   the first result instead of charging again.
 * - Daily limits are counted inside the money transaction (rateLimits/{scope}_{uid}_{day}),
 *   so concurrent requests cannot pass the limit.
 *
 * Pure module (no "@/" imports) so it can be tested against the Firestore emulator.
 */

export class MoneyError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message);
  }
}

export interface Caller {
  uid: string;
  email?: string | null;
}

export const SELF_DEALING_MESSAGE = "لا يمكنك تنفيذ عملية مالية على حسابك أو إعلانك";

export function assertNotSelf(callerUid: string, targetUid: unknown): void {
  if (!callerUid) throw new MoneyError("غير مصرّح", 401);
  if (typeof targetUid === "string" && targetUid !== "" && targetUid === callerUid) {
    throw new MoneyError(SELF_DEALING_MESSAGE, 403);
  }
}

// ---------------------------------------------------------------------------------------------
// Days and daily limits

const LIBYA_OFFSET_MS = 2 * 60 * 60 * 1000; // Africa/Tripoli = UTC+2, no DST

/** The calendar day in Libya, e.g. "2026-12-17". */
export function libyaDayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs + LIBYA_OFFSET_MS).toISOString().slice(0, 10);
}

export interface DailySlot {
  ref: DocumentReference;
  count: number;
}

/** READ step (call before any transaction write). Throws 429 when the day's limit is used up. */
export async function readDailySlot(
  tx: Transaction,
  fs: Firestore,
  scope: string,
  uid: string,
  max: number,
  limitMessage: string,
  nowMs: number = Date.now()
): Promise<DailySlot> {
  const ref = fs.collection("rateLimits").doc(`${scope}_${uid}_${libyaDayKey(nowMs)}`);
  const snap = await tx.get(ref);
  const count = Number(snap.data()?.count) || 0;
  if (count >= max) throw new MoneyError(limitMessage, 429);
  return { ref, count };
}

/** WRITE step: uses one slot. */
export function takeDailySlot(tx: Transaction, slot: DailySlot, scope: string, uid: string): void {
  tx.set(
    slot.ref,
    { scope, uid, count: slot.count + 1, updatedAt: FieldValue.serverTimestamp() },
    { merge: true }
  );
}

// ---------------------------------------------------------------------------------------------
// Idempotency

const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_-]{8,80}$/;

/** The client key from the `Idempotency-Key` header or `body.idempotencyKey`; null when absent. */
export function parseIdempotencyKey(request: Request, body: unknown): string | null {
  const fromHeader = request.headers.get("idempotency-key");
  const fromBody =
    body && typeof body === "object" ? (body as Record<string, unknown>).idempotencyKey : undefined;
  const raw = fromHeader ?? fromBody;
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string" || !IDEMPOTENCY_KEY_RE.test(raw)) {
    throw new MoneyError("مفتاح العملية غير صالح", 400);
  }
  return raw;
}

export function idempotencyRef(fs: Firestore, scope: string, uid: string, key: string): DocumentReference {
  // Prefixed "web_" so it never collides with the Cloud Functions keys in the same collection.
  return fs.collection("idempotencyKeys").doc(`web_${scope}_${uid}_${key}`);
}

/**
 * Thrown inside a money transaction when the key was already used: the transaction aborts with
 * no writes and the route answers with the first response.
 */
export class Replay extends Error {
  constructor(readonly response: Record<string, unknown>) {
    super("replay");
  }
}

/** READ step: throws Replay with the stored response when this key was already used. */
export async function assertNotReplay(
  tx: Transaction,
  ref: DocumentReference | null,
  uid: string
): Promise<void> {
  const stored = await readReplay<Record<string, unknown>>(tx, ref, uid);
  if (stored) throw new Replay(stored);
}

/** READ step: the stored response of an earlier identical request, or null. */
export async function readReplay<T>(
  tx: Transaction,
  ref: DocumentReference | null,
  uid: string
): Promise<T | null> {
  if (!ref) return null;
  const snap = await tx.get(ref);
  if (!snap.exists) return null;
  const data = snap.data() || {};
  if (data.uid !== uid) throw new MoneyError("مفتاح العملية مستخدم", 409);
  return (data.response ?? null) as T | null;
}

/** WRITE step: remembers the response for this key. */
export function rememberResponse(
  tx: Transaction,
  ref: DocumentReference | null,
  uid: string,
  scope: string,
  response: Record<string, unknown>
): void {
  if (!ref) return;
  tx.set(ref, { uid, scope, response, createdAt: FieldValue.serverTimestamp() });
}

// ---------------------------------------------------------------------------------------------
// Top-up requests (admin)

export interface ApproveTopupResult {
  userId: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  txId: string;
}

export async function approveTopupRequest(
  fs: Firestore,
  caller: Caller,
  requestId: string,
  note: string | null
): Promise<ApproveTopupResult> {
  if (!requestId) throw new MoneyError("الطلب غير موجود", 404);
  const reqRef = fs.collection("topupRequests").doc(requestId);

  return fs.runTransaction(async (tx) => {
    const reqSnap = await tx.get(reqRef);
    if (!reqSnap.exists) throw new MoneyError("الطلب غير موجود", 404);
    const reqData = reqSnap.data() || {};
    if (reqData.status !== "pending") {
      throw new MoneyError(`الطلب ليس قيد المراجعة (الحالة: ${reqData.status})`, 409);
    }

    const userId = String(reqData.userId || "");
    if (!userId) throw new MoneyError("الطلب بلا مستخدم", 400);
    assertNotSelf(caller.uid, userId);

    const amount = Number(reqData.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new MoneyError("مبلغ غير صالح", 400);

    const userRef = fs.collection("users").doc(userId);
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) throw new MoneyError("المستخدم غير موجود", 404);

    const balanceBefore = Number(userSnap.data()?.balance) || 0;
    const balanceAfter = balanceBefore + amount;

    const walletTxRef = fs.collection("walletTransactions").doc();
    tx.set(walletTxRef, {
      userId,
      amount,
      type: "credit",
      reason: `شحن رصيد - ${reqData.paymentMethodLabel || reqData.paymentMethod}`,
      balanceAfter,
      createdBy: caller.uid,
      createdByEmail: caller.email || null,
      metadata: {
        topupRequestId: requestId,
        paymentMethod: reqData.paymentMethod ?? null,
        contactNumber: reqData.contactNumber ?? null,
      },
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.update(userRef, { balance: balanceAfter, walletUpdatedAt: FieldValue.serverTimestamp() });
    tx.update(reqRef, {
      status: "approved",
      reviewedBy: caller.uid,
      reviewedByEmail: caller.email || null,
      reviewedAt: FieldValue.serverTimestamp(),
      reviewNote: note,
      txId: walletTxRef.id,
    });

    return { userId, amount, balanceBefore, balanceAfter, txId: walletTxRef.id };
  });
}

export interface RejectTopupResult {
  userId: string;
  amount: number;
}

export async function rejectTopupRequest(
  fs: Firestore,
  caller: Caller,
  requestId: string,
  reason: string
): Promise<RejectTopupResult> {
  if (!requestId) throw new MoneyError("الطلب غير موجود", 404);
  const reqRef = fs.collection("topupRequests").doc(requestId);

  return fs.runTransaction(async (tx) => {
    const reqSnap = await tx.get(reqRef);
    if (!reqSnap.exists) throw new MoneyError("الطلب غير موجود", 404);
    const reqData = reqSnap.data() || {};
    if (reqData.status !== "pending") {
      throw new MoneyError(`الطلب ليس قيد المراجعة (الحالة: ${reqData.status})`, 409);
    }
    const userId = String(reqData.userId || "");
    assertNotSelf(caller.uid, userId);

    tx.update(reqRef, {
      status: "rejected",
      reviewedBy: caller.uid,
      reviewedByEmail: caller.email || null,
      reviewedAt: FieldValue.serverTimestamp(),
      reviewNote: reason,
    });
    return { userId, amount: Number(reqData.amount) || 0 };
  });
}

// ---------------------------------------------------------------------------------------------
// Manual balance adjustment (admin)

export interface AdjustResult {
  balanceBefore: number;
  balanceAfter: number;
  txId: string;
}

export async function adjustWalletBalance(
  fs: Firestore,
  caller: Caller,
  targetUid: string,
  amount: number,
  type: string,
  reason: string,
  metadata: Record<string, unknown> | null
): Promise<AdjustResult> {
  if (!targetUid) throw new MoneyError("Missing user id", 400);
  assertNotSelf(caller.uid, targetUid);
  if (!Number.isFinite(amount) || amount === 0) {
    throw new MoneyError("amount يجب أن يكون رقماً غير صفر", 400);
  }

  const userRef = fs.collection("users").doc(targetUid);
  const txRef = fs.collection("walletTransactions").doc();

  return fs.runTransaction(async (tx) => {
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) throw new MoneyError("المستخدم غير موجود", 404);
    const currentBalance = Number(userSnap.data()?.balance) || 0;
    const newBalance = currentBalance + amount;
    if (newBalance < 0) {
      throw new MoneyError(
        `الرصيد غير كافٍ. الحالي: ${currentBalance} د.ل، المطلوب: ${Math.abs(amount)} د.ل`,
        400
      );
    }
    tx.set(txRef, {
      userId: targetUid,
      amount,
      type,
      reason,
      balanceAfter: newBalance,
      createdBy: caller.uid,
      createdByEmail: caller.email || null,
      metadata,
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.update(userRef, { balance: newBalance, walletUpdatedAt: FieldValue.serverTimestamp() });
    return { balanceBefore: currentBalance, balanceAfter: newBalance, txId: txRef.id };
  });
}
