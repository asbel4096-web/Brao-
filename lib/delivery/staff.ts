/** What staff see and decide about deliveries, and the words of their record. The server decides again. Pure code. */
import { toMillis } from "../listing-expiry/expiry";
import { VEHICLES, type Issue, type Order } from "./core";

type Doc = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export const DESK = "/admin/delivery";
/** Who may open the desk, and who may let accounts in before it opens. */
export const REVIEW_PERMISSION = "listings.approve";
export const canRunTrial = (role: string | null) => role === "super_admin" || role === "admin";

/* ------------------------------ lists ------------------------------ */
export interface StaffQuery { where: [string, "==" | "<" | "in", unknown][]; orderBy: string; dir: "asc" | "desc" }
export const KYC: Record<string, string> = { pending: "قيد المراجعة", approved: "معتمد", rejected: "مرفوض" };
export const DRIVER_TABS = { pending: "بانتظار التوثيق", approved: "المعتمدون", suspended: "الموقوفون", rejected: "المرفوضون" };
export type DriverTab = keyof typeof DRIVER_TABS;
/** Those that wait the longest come first. */
export const driversQuery = (tab: DriverTab): StaffQuery =>
  ({ where: [tab === "suspended" ? ["suspended", "==", true] : ["kycStatus", "==", tab]], orderBy: "updatedAt", dir: "asc" });

export const ORDER_TABS = {
  issues: "المشاكل المفتوحة", late: "المتأخرة", pending: "بانتظار سائق", accepted: "في الطريق للاستلام", picked_up: "في الطريق للتسليم",
  delivered: "سُلّمت", cancelled: "ألغيت", all: "كل الطلبات",
};
export type OrderTab = keyof typeof ORDER_TABS;
export function ordersQuery(tab: OrderTab, now: unknown): StaffQuery {
  if (tab === "issues") return { where: [["issue.status", "==", "open"]], orderBy: "updatedAt", dir: "desc" };
  if (tab === "late") return { where: [["status", "in", ["accepted", "picked_up"]], ["dueAt", "<", now]], orderBy: "dueAt", dir: "asc" };
  return { where: tab === "all" ? [] : [["status", "==", tab]], orderBy: "createdAt", dir: "desc" };
}

/* ------------------------------ a driver ------------------------------ */
export const PAPERS: Record<string, string> = { nationalId: "الهوية", license: "الرخصة", vehiclePhoto: "المركبة" };
export interface Driver {
  uid: string; name: string; vehicle: string; plate: string; kyc: string; suspended: boolean; online: boolean;
  completed: number; earned: number; rating: number | null; activeOrderId: string | null; revision: number;
}
export function parseDriver(uid: string, d: Doc): Driver | null {
  const name = text(d.name), kyc = String(d.kycStatus);
  return !name || !(kyc in KYC) ? null : {
    uid, name, kyc, vehicle: VEHICLES[String(d.vehicleType)] ?? "", plate: text(d.plateNumber) ?? "", suspended: d.suspended === true, online: d.isOnline === true,
    completed: num(d.completedCount), earned: num(d.earnedLYD), rating: num(d.ratingCount) > 0 ? num(d.rating) : null, activeOrderId: text(d.activeOrderId), revision: num(d.revision),
  };
}
/** The phone, which papers there are, and the last answer. The papers themselves come one by one from the server, which writes down who opened them. */
export interface DriverFile { phone: string | null; papers: string[]; answer: string | null }
export function parseDriverFile(d: Doc): DriverFile {
  const papers = (d.documents ?? {}) as Doc, review = (d.review ?? {}) as Doc;
  return { phone: text(d.phone), papers: Object.keys(PAPERS).filter((p) => text(papers[p])), answer: [text(review.reason), text(review.note)].filter(Boolean).join(": ") || null };
}
export type DriverDecision = "approve" | "reject" | "suspend" | "restore";
export function driverDecisions(d: Pick<Driver, "kyc" | "suspended">, papersRead: boolean): DriverDecision[] {
  if (d.suspended) return ["restore"];
  const asked: DriverDecision[] = !papersRead ? [] : d.kyc === "pending" ? ["approve", "reject"] : d.kyc === "rejected" ? ["approve"] : [];
  return [...asked, "suspend"];
}
export const needsReason = (d: DriverDecision) => d === "reject" || d === "suspend";

/* ------------------------------ an order ------------------------------ */
export type OrderDecision = "resolve" | "cancel";
export const orderDecisions = (o: Pick<Order, "status"> & { issue: Pick<Issue, "open"> | null }): OrderDecision[] => [
  ...(o.issue?.open ? (["resolve"] as const) : []),
  ...(["pending", "accepted", "picked_up"].includes(o.status) ? (["cancel"] as const) : []),
];
/** Once the driver has the goods, a cancellation says where they are. */
export const asksGoods = (o: Pick<Order, "status">) => o.status === "picked_up";

const WHO: Record<string, string> = { customer: "صاحب الطلب", driver: "السائق", staff: "الإدارة", system: "النظام" };
const WHAT: Record<string, string> = {
  created: "أنشأ الطلب", accepted: "بدأ التوصيل مع سائق", released: "اعتذر السائق عن الطلب", driver_stopped: "أُوقف السائق وعاد الطلب إلى الانتظار",
  picked_up: "استُلم الغرض", delivered: "سُلّم الغرض", returning: "تعذّر التسليم وبدأ الإرجاع", returned: "عاد الغرض إلى صاحبه", delay: "أُبلغ عن تأخير",
  issue: "فُتحت مشكلة", issue_resolved: "أُغلقت المشكلة", new_pin: "صدر رمز جديد", cancelled: "أُلغي الطلب", expired: "انتهت مهلة الانتظار", account_closed: "أُغلق حساب صاحب الطلب",
};
export interface OrderEvent { id: string; what: string; who: string; by: string | null; reason: string | null; at: number | null }
export const parseEvent = (id: string, d: Doc): OrderEvent =>
  ({ id, what: WHAT[String(d.what)] ?? String(d.what ?? ""), who: WHO[String(d.role)] ?? "", by: text(d.by), reason: text(d.reason), at: toMillis(d.at) });

export const LOG_LABELS: Record<string, string> = {
  delivery_driver_approve: "اعتماد سائق توصيل", delivery_driver_reject: "رفض سائق توصيل", delivery_driver_suspend: "إيقاف سائق توصيل", delivery_driver_restore: "إعادة سائق توصيل",
  delivery_trial_add: "إضافة حساب إلى تجربة التوصيل", delivery_trial_remove: "إزالة حساب من تجربة التوصيل", delivery_view_document: "فتح ورقة سائق توصيل",
  delivery_order_cancel: "إلغاء طلب توصيل", delivery_issue_resolve: "إغلاق مشكلة في توصيل",
};
