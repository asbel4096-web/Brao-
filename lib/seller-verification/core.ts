/**
 * F10 — two-stage seller verification: labels, statuses, staff moves. Same values as contracts
 * "sellerVerification", the app (lib/features/seller_verification) and the server
 * (functions/src/sellerVerification). The website only reads; every write goes through a callable.
 */
export const VERIFICATION_STATUSES = ["unverified", "pending", "under_review", "verified", "rejected", "suspended"] as const;
export type VStatus = (typeof VERIFICATION_STATUSES)[number];
export const VERIFICATION_TYPES = ["account", "dealer", "showroom"] as const;
export type VType = (typeof VERIFICATION_TYPES)[number];

export const STATUS_LABELS: Record<VStatus, string> = {
  unverified: "غير موثّق",
  pending: "بانتظار المراجعة",
  under_review: "قيد المراجعة",
  verified: "موثّق",
  rejected: "مرفوض",
  suspended: "موقوف",
};
export const TYPE_LABELS: Record<VType, string> = { account: "بائع (حساب شخصي)", dealer: "تاجر", showroom: "معرض" };
export const BADGES: Record<string, string> = {
  account: "بائع موثّق",
  dealer: "بائع موثّق",
  showroom: "معرض موثّق",
  official: "الحساب الرسمي",
  ownership: "ملكية موثّقة",
};
export const REGISTRY_REQUIRED_FOR: VType[] = ["dealer", "showroom"];
export const LIMITS = {
  minDocs: 1,
  maxDocs: 5,
  businessNameMin: 2,
  businessNameMax: 100,
  registryMax: 40,
  taxMax: 40,
  reasonMin: 5,
  reasonMax: 500,
  noteMax: 500,
  signedUrlMinutes: 10,
};
export const REVIEWER_ROLES = ["super_admin", "admin", "moderator"];
export const SUSPEND_ROLES = ["super_admin", "admin"];

export const ACTION_LABELS: Record<string, string> = {
  submit: "إرسال الطلب",
  start_review: "بدء المراجعة",
  approve: "اعتماد",
  reject: "رفض",
  suspend: "إيقاف التوثيق",
  reinstate: "إعادة التوثيق",
  listing_changed: "تغيّرت بيانات السيارة",
};

const STAFF_MOVES: Record<string, string[]> = {
  pending: ["start_review", "approve", "reject"],
  under_review: ["approve", "reject"],
  verified: ["suspend"],
  suspended: ["reinstate"],
};

export const statusOf = (v: unknown): VStatus =>
  (VERIFICATION_STATUSES as readonly string[]).includes(v as string) ? (v as VStatus) : "unverified";
export const canSubmit = (s: VStatus) => s === "unverified" || s === "rejected";
export const needsReason = (a: string) => a === "reject" || a === "suspend";
export const needsAdmin = (a: string) => a === "suspend" || a === "reinstate";

/** Moves a staff member with `role` may make from `status` (ownership proofs cannot be suspended). */
export function staffActionsFor(status: VStatus, role: string | null, ownership = false): string[] {
  return (STAFF_MOVES[status] ?? []).filter(
    (a) => !(ownership && needsAdmin(a)) && (needsAdmin(a) ? SUSPEND_ROLES : REVIEWER_ROLES).includes(role ?? ""),
  );
}

export const accountFolder = (uid: string) => `private-docs/${uid}/verification/`;
export const ownershipFolder = (uid: string, listingId: string) => `private-docs/${uid}/ownership/${listingId}/`;

/** Badge for a public profile: official first, then showroom/seller when verified. */
export function badgeFor(p: { isOfficial?: boolean; verified: boolean; accountType?: string; verificationType?: string }): string | null {
  if (p.isOfficial) return BADGES.official;
  if (!p.verified) return null;
  return p.verificationType === "showroom" || p.accountType === "dealer" || p.accountType === "showroom" ? BADGES.showroom : BADGES.account;
}
