/** Paid services, auctions and offers: words and small rules of their pages. The server decides again. Pure code. */
import { AUCTION, FLASH, PLANS, PLAN_DAYS, PROMO_DAYS, bidRange, bidStep, offerStatusNow, type Auction, type Offer, type Priced } from "./core";

/* ------------------------------ services ------------------------------ */
export type PromoService = "featured" | "pinned" | "vip" | "urgent";
export const PROMO_SERVICES: Record<PromoService, { title: string; note: string; until: "featuredUntil" | "pinnedUntil" | "vipUntil" | "urgentUntil" }> = {
  featured: { title: "إعلان مميز", note: "في صف «إعلانات مميزة» وبعلامة «مميز»", until: "featuredUntil" },
  pinned: { title: "مثبّت في تصنيفه", note: "أعلى صفحة التصنيف وبعلامة «مثبّت»", until: "pinnedUntil" },
  vip: { title: "إعلان VIP", note: "في صف المميزة وأعلى التصنيف معاً، وبعلامة «VIP»", until: "vipUntil" },
  urgent: { title: "إعلان عاجل", note: "في صف «إعلانات عاجلة» وبعلامة «عاجل»", until: "urgentUntil" },
};
export const PLAN_LABELS: Record<string, string> = { silver: "الاشتراك الفضي", gold: "الاشتراك الذهبي" };
export const PRICE_LABELS: Record<Priced, string> = {
  featured: `إعلان مميز، ${PROMO_DAYS} أيام`, pinned: `تثبيت في التصنيف، ${PROMO_DAYS} أيام`, vip: `إعلان VIP، ${PROMO_DAYS} أيام`,
  urgent: `إعلان عاجل، ${PROMO_DAYS} أيام`, flash: `عرض فلاش، ${FLASH.hours} ساعة`, auction: "مزاد واحد",
  silver: `الاشتراك الفضي، ${PLAN_DAYS} يوماً`, gold: `الاشتراك الذهبي، ${PLAN_DAYS} يوماً`,
};
export const HOURS_LABELS: Record<string, string> = Object.fromEntries(AUCTION.hours.map((h) => [String(h), h === 24 ? "يوم واحد" : h === 48 ? "يومان" : `${h / 24} أيام`]));

/** What the website may ask the server to charge for, and nothing else of the request. */
const PURCHASES: Record<string, { callable: string; fields: string[] }> = {
  promo: { callable: "purchaseElectronicsPromo", fields: ["listingId", "kind"] },
  flash: { callable: "startElectronicsFlash", fields: ["listingId", "flashPrice"] },
  auction: { callable: "startElectronicsAuction", fields: ["listingId", "hours", "startPrice"] },
  plan: { callable: "purchaseElectronicsPlan", fields: ["plan"] },
};
export type PurchaseService = "promo" | "flash" | "auction" | "plan";
export function purchaseRequest(body: unknown): { callable: string; data: Record<string, unknown> } | null {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const p = typeof b.service === "string" && Object.prototype.hasOwnProperty.call(PURCHASES, b.service) ? PURCHASES[b.service] : null;
  if (!p) return null;
  const pay = b.usePlan === true ? { usePlan: true } : { price: b.price };
  return { callable: p.callable, data: { ...Object.fromEntries(p.fields.map((f) => [f, b[f]])), ...pay } };
}

/** What a plan gives, for its card. */
export function planLines(plan: string): string[] {
  const p = PLANS[plan];
  return [
    `حتى ${p.quota} إعلان`,
    `${p.featured} مرات تمييز مجانية، كل مرة ${PROMO_DAYS} أيام`,
    `${p.flash} عروض فلاش مجانية`,
    ...(p.auction ? [`${p.auction} مزادات مجانية`] : []),
    ...(plan === "gold" ? ["متجرك في أول قائمة المتاجر"] : []),
  ];
}

/* ------------------------------ time ------------------------------ */
/** «يومان و3 ساعات», and 02:05:09 in the last day. */
export function leftText(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const days = Math.floor(s / 86_400), hours = Math.floor((s % 86_400) / 3600);
  if (!days) return `${two(hours)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
  const d = days === 1 ? "يوم" : days === 2 ? "يومان" : `${days} أيام`;
  return hours ? `${d} و${hours} س` : d;
}

/* ------------------------------ auctions ------------------------------ */
/** Ready amounts beside the box: the least, and two bolder ones. */
export function bidChoices(a: Pick<Auction, "startPrice" | "current">): number[] {
  const { min, max } = bidRange(a), step = bidStep(a.current ?? a.startPrice);
  return [min, min + step, min + 4 * step].filter((n) => n <= max);
}

/* ------------------------------ offers ------------------------------ */
export const OFFER_LABELS: Record<string, string> = {
  pending: "ينتظر الرد", counter: "عرض مقابل", accepted: "مقبول", rejected: "لم يُقبل", expired: "انتهى", withdrawn: "سُحب",
};
/** Where an offer stands, said to one of the two. */
export function offerLine(o: Offer, uid: string, nowMs: number): string {
  const status = offerStatusNow(o, nowMs);
  const mineTurn = (o.turn === "buyer" ? o.buyerId : o.sellerId) === uid;
  switch (status) {
    case "pending":
    case "counter": return mineTurn ? "ينتظر ردك" : "ينتظر رد الطرف الآخر";
    case "accepted": return "قُبل العرض. اتفقا على موعد لمعاينة المنتج قبل الدفع.";
    case "rejected": return "لم يُقبل العرض";
    case "withdrawn": return "سُحب العرض";
    default: return "انتهى العرض بلا اتفاق";
  }
}
export const OFFER_ACTIONS: Record<string, string> = { accept: "قبول", reject: "رفض", counter: "عرض مقابل", withdraw: "سحب العرض", make: "عرض جديد" };

/* ------------------------------ rows of paid places ------------------------------ */
export const ROW = 50;
/**
 * A row reads the 50 that end first. When there are more, it reads 50 again from this time on, so everyone who paid is seen. Most end
 * within one purchase; the rest were given or extended.
 */
export const rotationStart = (lastUntil: number, random: () => number = Math.random): number =>
  lastUntil + Math.floor(random() * (random() < 0.7 ? PROMO_DAYS : 30) * 86_400_000);
