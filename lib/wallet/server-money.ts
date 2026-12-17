import { FieldValue, type DocumentReference, type Firestore, type Transaction } from "firebase-admin/firestore";

/**
 * Wallet Phase 0 (2026-12-17): server-only money helpers of the website.
 *
 * Wallet Task 9 (2026-12-17): the top-up approve/reject, admin adjust, transfer, purchase and
 * idempotency helpers moved to Cloud Functions (the routes are proxies now). What is left is used by
 * routes outside Task 9: SELF_DEALING_MESSAGE (admin boost/subscription grants) and the daily slot
 * (referrals/claim). Delete this file once those routes move to Functions too.
 *
 * Pure module (no "@/" imports) so it can be tested against the Firestore emulator.
 */

export class MoneyError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message);
  }
}

export const SELF_DEALING_MESSAGE = "لا يمكنك تنفيذ عملية مالية على حسابك أو إعلانك";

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
