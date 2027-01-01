/** What staff can decide about parts shops, and the words of their record. The server decides again. Pure code. */
import type { PartsShop } from "./core";
import type { PartsReview } from "./desk";
import { latinDigits } from "./fit";

export type ShopDecision = "approve" | "reject" | "suspend" | "restore";

/** `r`: null until the papers, or the new name and pictures, were read; nothing is accepted or refused before. */
export function shopDecisions(status: string, r: Pick<PartsReview, "waiting"> | null): ShopDecision[] {
  if (status === "suspended") return ["restore"];
  const asked: ShopDecision[] = !r ? [] : status === "pending" || (status === "approved" && r.waiting) ? ["approve", "reject"] : status === "rejected" ? ["approve"] : [];
  return [...asked, "suspend"];
}

type Why = { reasonCode: string; note: string };
export const reasonOf = (why: Why | null, reportId: string | null) => ({ ...why, ...(reportId && { reportId }) });
/** About the shop as the reviewer saw it: the server refuses when the owner saved another one meanwhile. */
export const reviewPayload = (s: Pick<PartsShop, "uid" | "revision">, decision: ShopDecision, why: Why | null, reportId: string | null) =>
  ({ storeId: s.uid, decision, revision: s.revision, ...reasonOf(why, reportId) });

export const LIMIT_MAX = 50000;
export function parseLimit(typed: string): number | null {
  const s = latinDigits(typed).trim(), n = Number(s);
  return /^\d+$/.test(s) && n >= 1 && n <= LIMIT_MAX ? n : null;
}

export const LOG_LABELS: Record<string, string> = {
  parts_store_approve: "قبول محل قطع أو تعديله", parts_store_reject: "رفض محل قطع أو تعديله", parts_store_suspend: "إيقاف محل قطع",
  parts_store_restore: "استعادة محل قطع", parts_store_limit: "تغيير الحد الأعلى لقطع محل", parts_item_remove: "إزالة قطعة غيار", parts_item_restore: "إعادة قطعة غيار",
  parts_trial_add: "إضافة حساب إلى تجربة القطع", parts_trial_remove: "إزالة حساب من تجربة القطع", parts_view_document: "فتح ورقة محل قطع",
};
