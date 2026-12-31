/** What staff can decide, and the words of their pages. The server decides again. Pure code. */
import { REPORT_TARGETS, type Category, type Listing, type Store } from "./core";
import { listingPath } from "./text";

export type ListingDecision = "approve" | "requestChanges" | "reject" | "remove" | "restore";
export type StoreDecision = "approve" | "reject" | "suspend" | "restore" | "verify" | "refuse" | "unverify";

/** The same rules as reviewResult on the server. */
export function listingDecisions(l: Pick<Listing, "status" | "removedBy">): ListingDecision[] {
  switch (l.status) {
    case "pending": return ["approve", "requestChanges", "reject", "remove"];
    case "changesRequested":
    case "rejected": return ["approve", "remove"];
    case "removed": return l.removedBy === "staff" ? ["restore"] : [];
    default: return ["remove"];
  }
}

/** The same rules as storeReviewResult on the server. `badge`: the status of the request for the verified badge. */
export function storeDecisions(s: Pick<Store, "status" | "needsRecheck">, badge: string | null): StoreDecision[] {
  const recheck = s.status === "approved" && s.needsRecheck;
  const out: StoreDecision[] = [];
  if (s.status === "pending" || s.status === "rejected" || recheck) out.push("approve");
  if (s.status === "pending" || recheck) out.push("reject");
  if (s.status === "approved" && !recheck && ["pending", "rejected", "suspended"].includes(badge ?? "")) out.push("verify");
  if (badge === "pending") out.push("refuse");
  if (badge === "verified") out.push("unverify");
  out.push(s.status === "suspended" ? "restore" : "suspend");
  return out;
}
export const isBadgeDecision = (d: string) => ["verify", "refuse", "unverify"].includes(d);

const NEEDS_REASON = ["reject", "remove", "suspend", "refuse", "unverify"];
export const needsWords = (decision: string) => decision === "requestChanges" || NEEDS_REASON.includes(decision);
/** What is missing before a decision can be sent; null when complete. */
export function reviewProblem(decision: string, reasonCode: string, note: string): string | null {
  if (decision === "requestChanges") return note.trim() ? null : "اكتب التعديل المطلوب";
  if (!NEEDS_REASON.includes(decision)) return null;
  if (!reasonCode) return "اختر السبب";
  return reasonCode === "other" && note.trim().length < 3 ? "اكتب السبب" : null;
}

export const staffStorePath = (uid: string) => `/electronics/store/${encodeURIComponent(uid)}`;
/** Where a reported listing or store is decided on; null when the report is about something else. */
export function reportedPath(r: { targetType?: unknown; electronicsId?: unknown; targetUserId?: unknown }, reportId?: string | null): string | null {
  const id = r.targetType === REPORT_TARGETS.listing ? r.electronicsId : r.targetType === REPORT_TARGETS.store ? r.targetUserId : null;
  if (typeof id !== "string" || !id) return null;
  const path = r.targetType === REPORT_TARGETS.listing ? listingPath(id) : staffStorePath(id);
  return reportId ? `${path}?report=${encodeURIComponent(reportId)}` : path;
}
export const isElectronicsReport = (type: unknown) => Object.values(REPORT_TARGETS).includes(String(type));

/* ------------------------------ free places ------------------------------ */
export const PROMO_LABELS = { featuredUntil: "مميز", pinnedUntil: "مثبّت في تصنيفه", urgentUntil: "عاجل", vipUntil: "VIP" } as const;
export type PromoKind = keyof typeof PROMO_LABELS;
export const PROMO_KINDS = Object.keys(PROMO_LABELS) as PromoKind[];
export const runningPromos = (l: Listing, now: number) =>
  PROMO_KINDS.flatMap((kind) => ((l[kind] ?? 0) > now ? [{ kind, until: l[kind] as number }] : []));
export const daysText = (n: number) => (n === 1 ? "يوم واحد" : n === 2 ? "يومان" : n <= 10 ? `${n} أيام` : `${n} يوماً`);

/* ------------------------------ categories ------------------------------ */
export const TYPE_LABELS: Record<string, string> = { select: "اختيار واحد", multi: "اختيارات متعددة", number: "رقم", text: "نص قصير", bool: "نعم أو لا" };

/** An id for links and stored listings, from the English name; `taken` ones get a number. */
export function idFrom(name: string, taken: readonly string[], max = 40): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max - 3).replace(/-+$/, "") || "item";
  let id = base.length < 2 ? `${base}-1` : base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}
/** A field's key: letters and digits, like storageGb. */
export function keyFrom(name: string, taken: readonly string[]): string {
  const words = name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const base = words.map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join("").replace(/^[0-9]+/, "").slice(0, 26);
  const start = base.length < 2 ? `field${base}` : base[0].toLowerCase() + base.slice(1);
  let key = start;
  for (let n = 2; taken.includes(key); n++) key = `${start}${n}`;
  return key;
}

/**
 * `fresh`: added in the editor and not saved yet, so its id still follows its name and it can be taken out again.
 * `row`: its place on the page.
 */
type Fresh = { fresh?: boolean; row?: number };
export type EditCategory = Omit<Category, "subcategories" | "fields" | "checklist"> & {
  subcategories: (Category["subcategories"][number] & Fresh)[];
  fields: (Omit<Category["fields"][number], "options"> & Fresh & { options: (Category["fields"][number]["options"][number] & Fresh)[] })[];
  checklist: (Category["checklist"][number] & Fresh)[];
};
const named = <T extends Fresh>(all: T[], key: keyof T, make: (x: T, taken: string[]) => string): T[] => {
  const taken = all.filter((x) => !x.fresh).map((x) => String(x[key]));
  return all.map((x) => {
    if (!x.fresh) return x;
    const id = make(x, taken);
    taken.push(id);
    return { ...x, [key]: id };
  });
};
/** Gives what was added its ids. */
export const withIds = (c: EditCategory): EditCategory => ({
  ...c,
  subcategories: named(c.subcategories, "id", (s, t) => idFrom(s.nameEn, t)),
  checklist: named(c.checklist, "id", (s, t) => idFrom(s.textEn, t, 30)),
  fields: named(c.fields, "key", (f, t) => keyFrom(f.labelEn, t)).map((f) => ({ ...f, options: named(f.options, "id", (o, t) => idFrom(o.en, t)) })),
});
/** As the server takes it. */
export function categoryPayload(c: EditCategory): Record<string, unknown> {
  const plain = <T extends Fresh>({ fresh: _fresh, row: _row, ...x }: T) => x;
  const { id: _id, version: _v, ...rest } = c;
  return {
    ...rest, subcategories: c.subcategories.map(plain), checklist: c.checklist.map(plain),
    fields: c.fields.map((f) => ({ ...plain(f), options: f.options.map(plain) })),
  };
}

export function catalogError(code: string): string {
  switch (code) {
    case "required": return "مطلوب";
    case "too_many": return "العدد أكبر من المسموح";
    case "too_long": return "الاسم أطول من المسموح";
    case "removed": return "تستعمله إعلانات محفوظة. أوقفه بدلاً من حذفه.";
    case "type_changed": return "لا يتغيّر نوع خانة محفوظة. أوقفها وأضف خانة جديدة.";
    case "out_of_range": return "الحد الأدنى أكبر من الأعلى";
    default: return "غير صالح";
  }
}

/* ------------------------------ record of staff actions ------------------------------ */
export const LOG_LABELS: Record<string, string> = {
  electronics_approve: "نشر إعلان إلكترونيات", electronics_requestChanges: "طلب تعديل إعلان إلكترونيات", electronics_reject: "رفض إعلان إلكترونيات",
  electronics_remove: "حذف إعلان إلكترونيات", electronics_restore: "استعادة إعلان إلكترونيات",
  electronics_store_approve: "قبول متجر أو تعديله", electronics_store_reject: "رفض متجر أو تعديله", electronics_store_suspend: "إيقاف متجر",
  electronics_store_restore: "استعادة متجر", electronics_store_verify: "توثيق متجر", electronics_store_refuse: "رفض توثيق متجر",
  electronics_store_unverify: "سحب توثيق متجر", electronics_store_slug_retire: "إزالة رابط متجر",
  electronics_category_save: "حفظ تصنيف إلكترونيات", electronics_brand_save: "حفظ ماركة إلكترونيات", electronics_seed: "إضافة التصنيفات والماركات الأولى",
  electronics_promo_grant: "ترويج مجاني لإعلان إلكترونيات", electronics_promo_stop: "إيقاف ترويج إعلان إلكترونيات",
  electronics_prices: "تعديل أسعار الخدمات", electronics_winner_confirm: "إيقاف مزايدة فائز لم يشترِ", electronics_winner_dismiss: "ردّ بلاغ عن فائز بمزاد",
  electronics_bid_ban_lift: "السماح لحساب بالمزايدة من جديد", electronics_quota: "تعديل حصة حساب", electronics_quota_default: "تعديل الحصص العامة", electronics_view_document: "فتح مستند خاص",
};
/** The page of what an entry is about. */
export function logPath(e: { targetType: string; targetId: string }): string | null {
  switch (e.targetType) {
    case "electronics": return listingPath(e.targetId);
    case "electronics_store": return staffStorePath(e.targetId);
    case "user": return `/admin/users/${encodeURIComponent(e.targetId)}`;
    default: return null;
  }
}
