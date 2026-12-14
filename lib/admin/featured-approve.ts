import { FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";

/**
 * Approve a featured request (2026-12-15, owner-approved permission matrix).
 * Server-side only (Admin SDK): grants `featured` for N days and marks the request approved in ONE
 * transaction. The caller's permission (listings.feature) is checked by the route before this runs.
 * Refuses: unknown duration, a missing or already-reviewed request, a missing listing, and a
 * request for the caller's own listing. Pure module (no "@/" imports) so it can be unit-tested
 * against the Firestore emulator.
 */
export const FEATURED_DAYS: ReadonlySet<number> = new Set([3, 7, 14]);

export class ApproveError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export interface ApproveResult {
  listingId: string;
  ownerId: string;
  untilMs: number;
}

export async function approveFeaturedRequest(
  fs: Firestore,
  callerUid: string,
  requestId: string,
  days: number,
  now: () => number = Date.now
): Promise<ApproveResult> {
  if (!FEATURED_DAYS.has(days)) throw new ApproveError("مدة غير مسموحة", 400);
  if (!requestId) throw new ApproveError("الطلب غير موجود", 404);
  const reqRef = fs.collection("featuredRequests").doc(requestId);

  return fs.runTransaction(async (tx) => {
    const reqSnap = await tx.get(reqRef);
    if (!reqSnap.exists) throw new ApproveError("الطلب غير موجود", 404);
    const req = reqSnap.data() || {};
    if (req.status !== "pending") throw new ApproveError("تمت مراجعة هذا الطلب مسبقاً", 409);
    const listingId = String(req.listingId || "");
    if (!listingId) throw new ApproveError("الطلب بلا إعلان", 400);

    const listingRef = fs.collection("listings").doc(listingId);
    const listingSnap = await tx.get(listingRef);
    if (!listingSnap.exists) throw new ApproveError("الإعلان غير موجود", 404);
    const ownerId = String(listingSnap.data()?.ownerId || "");
    if (ownerId === callerUid || req.ownerId === callerUid) {
      throw new ApproveError("لا يمكنك اعتماد تمييز لإعلانك", 403);
    }

    const untilMs = now() + days * 24 * 60 * 60 * 1000;
    tx.update(listingRef, {
      featured: true,
      featuredAt: FieldValue.serverTimestamp(),
      featuredUntil: Timestamp.fromMillis(untilMs),
      featuredBy: callerUid,
    });
    tx.update(reqRef, {
      status: "approved",
      durationDays: days,
      reviewedBy: callerUid,
      reviewedAt: FieldValue.serverTimestamp(),
    });
    return { listingId, ownerId, untilMs };
  });
}
