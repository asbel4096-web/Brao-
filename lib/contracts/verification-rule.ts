/**
 * Shared contract rule `isVerified` (contracts/bratsho_contracts.json → rules.isVerified).
 *
 * The app implements the same rule in lib/core/contracts/verification_rule.dart and both
 * repos test it against the same cases in the contract file (tests/contracts).
 *
 * Verified when: official account, or the legacy `isVerifiedDealer` flag, or an approved
 * request (`verificationStatus == "verified"`), or a paid/granted subscription that is still
 * running (`verifiedUntil` in the future) and not cancelled/expired/rejected/pending.
 * `publicProfiles` carry no `verificationStatus`; an absent status and "none" are the same.
 *
 * Pure: no Firebase import, so it runs in node:test.
 */

export const VERIFICATION_STATUSES = [
  "none",
  "pending",
  "verified",
  "rejected",
  "expired",
  "active",
  "granted",
  "cancelled",
  "under_review", // F10
  "suspended", // F10
] as const;

export type ContractVerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_STATUS_NOT_VERIFIED: readonly string[] = [
  "pending",
  "rejected",
  "expired",
  "cancelled",
  "under_review", // F10
  "suspended", // F10
];

/** Firestore Timestamp | Date | null → epoch ms (or null). */
export function contractMillis(v: unknown): number | null {
  if (v == null) return null;
  if (v instanceof Date) return v.getTime();
  const anyV = v as { toMillis?: () => number; seconds?: number };
  if (typeof anyV.toMillis === "function") return anyV.toMillis();
  if (typeof anyV.seconds === "number") return anyV.seconds * 1000;
  return null;
}

export interface VerificationFields {
  isOfficial?: boolean | null;
  isVerifiedDealer?: boolean | null;
  verificationStatus?: string | null;
  verifiedUntil?: unknown;
}

export function isVerifiedDoc(d: VerificationFields | null | undefined, nowMs = Date.now()): boolean {
  if (!d) return false;
  if (d.isOfficial === true || d.isVerifiedDealer === true) return true;
  const status = String(d.verificationStatus ?? "").trim().toLowerCase();
  if (status === "verified") return true;
  const until = contractMillis(d.verifiedUntil);
  if (until == null) return false;
  if (VERIFICATION_STATUS_NOT_VERIFIED.includes(status)) return false;
  return until > nowMs;
}
