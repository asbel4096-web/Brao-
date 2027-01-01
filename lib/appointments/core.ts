/** Visits that customers ask a seller for (appointments/{id}): the same states as the app. */
const LABELS: Record<string, string> = { pending: "جديد", accepted: "مقبول", rejected: "مرفوض", rescheduled: "اقترحت موعداً آخر" };
const known = (s: unknown): s is string => typeof s === "string" && Object.prototype.hasOwnProperty.call(LABELS, s);
export const statusLabel = (s: string) => LABELS[known(s) ? s : "pending"];

export interface Appointment {
  id: string; userId: string; name: string; phone: string; date: Date | null;
  /** The time the seller offered instead. */
  proposedDate: Date | null;
  type: string; note: string; status: string; listingId: string | null;
}
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const dateOf = (v: unknown): Date | null => {
  const t = v as { toDate?: () => Date } | null | undefined;
  return typeof t?.toDate === "function" ? t.toDate() : null;
};
export function parseAppointment(id: string, raw: Record<string, unknown> | undefined): Appointment {
  const d = raw ?? {};
  return {
    id, userId: str(d.userId), name: str(d.userName) || "مستخدم", phone: str(d.userPhone), date: dateOf(d.date), proposedDate: dateOf(d.proposedDate),
    type: str(d.type) || "زيارة المعرض", note: str(d.note), status: known(d.status) ? d.status : "pending", listingId: str(d.listingId) || null,
  };
}

export type Answer = "accept" | "reject" | "propose";
/** What an answer writes. Throws RangeError for a proposal without a time still to come. */
export function patchOf(action: Answer, at: Date | null, now: Date): { status: string; proposedDate?: Date } {
  if (action !== "propose") return { status: action === "accept" ? "accepted" : "rejected" };
  if (!at || !(at.getTime() > now.getTime())) throw new RangeError("a time still to come is needed");
  return { status: "rescheduled", proposedDate: at };
}
