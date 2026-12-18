import type { Timestamp } from "firebase/firestore";

/**
 * Top-up Requests System
 *
 * المستخدم يطلب شحناً → الأدمن يراجع → موافقة أو رفض.
 *
 * البنية في Firestore:
 *   topupRequests/{requestId}:
 *     userId, userEmail, userName,
 *     amount, paymentMethod, contactNumber, note,
 *     status: "pending" | "approved" | "rejected",
 *     reviewedBy, reviewedAt, reviewNote,
 *     txId? (لو approved، الـwallet tx الذي أنشئ),
 *     createdAt
 */

/** awaiting_second (Task 4): approved once, waiting for a second money staff member. */
export type TopupStatus = "pending" | "awaiting_second" | "approved" | "rejected";

export const PAYMENT_METHODS = [
  {
    key: "bank_transfer",
    label: "تحويل بنكي",
    description: "حساب البنك التجاري الوطني",
    icon: "🏦",
  },
  {
    key: "edfaali",
    label: "إدفعلي",
    description: "تطبيق الدفع الإلكتروني",
    icon: "💳",
  },
  {
    key: "tadawul",
    label: "تداول",
    description: "خدمة الدفع الإلكتروني",
    icon: "📱",
  },
  {
    key: "cash",
    label: "كاش (يداً بيد)",
    description: "تسليم مباشر للإدارة",
    icon: "💵",
  },
  {
    key: "other",
    label: "طريقة أخرى",
    description: "اذكر التفاصيل في الملاحظات",
    icon: "📝",
  },
] as const;

export type PaymentMethodKey = (typeof PAYMENT_METHODS)[number]["key"];

/** الحد الأدنى للشحنة الواحدة. */
export const TOPUP_MIN_AMOUNT = 50;
/** الحد الأقصى للشحنة الواحدة. */
export const TOPUP_MAX_AMOUNT = 10000;
/** الحد الأقصى للطلبات المعلّقة في نفس الوقت (anti-spam). */
export const MAX_PENDING_PER_USER = 3;

export interface TopupRequest {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  userPhone?: string;
  amount: number;
  paymentMethod: PaymentMethodKey;
  paymentMethodLabel?: string;
  /** Old website docs only; new docs (requestTopup, Task 5) have senderRef instead. */
  contactNumber?: string;
  note?: string;
  status: TopupStatus;
  // Old website docs (reviewed by the website route):
  reviewedBy?: string;
  reviewedByEmail?: string;
  reviewedAt?: Timestamp | null;
  reviewNote?: string;
  // New docs (Cloud Functions requestTopup / approveTopup / rejectTopup):
  methodId?: string;
  methodLabel?: string;
  senderRef?: string;
  firstApproverId?: string;
  firstApprovedAt?: Timestamp | null;
  approveNote?: string;
  approvedBy?: string;
  rejectedBy?: string;
  reason?: string;
  txId?: string;
  createdAt?: Timestamp | null;
}

export const TOPUP_STATUS_META: Record<
  TopupStatus,
  { label: string; tone: string }
> = {
  pending: { label: "قيد المراجعة", tone: "amber" },
  awaiting_second: { label: "بانتظار موافقة ثانية", tone: "amber" },
  approved: { label: "تمت الموافقة", tone: "emerald" },
  rejected: { label: "مرفوض", tone: "rose" },
};

export function findPaymentMethod(key: PaymentMethodKey | string) {
  return PAYMENT_METHODS.find((m) => m.key === key) || null;
}

/**
 * Wallet Task 9 (2026-12-17): the top-up methods are now set in the panel (walletGetTopupMethods).
 * Older clients send one of the website's PAYMENT_METHODS keys or labels in `paymentMethod`.
 * Returns the panel method id that matches `sent` (its id, its label, or the label of the old
 * website key), else null.
 */
export function matchTopupMethodId(
  sent: string,
  methods: ReadonlyArray<{ id: string; label: string }>
): string | null {
  const s = sent.trim();
  if (!s) return null;
  const byId = methods.find((m) => m.id === s);
  if (byId) return byId.id;
  const legacyLabel = findPaymentMethod(s)?.label;
  const byLabel = methods.find((m) => m.label.trim() === s || (legacyLabel && m.label.trim() === legacyLabel));
  return byLabel ? byLabel.id : null;
}
