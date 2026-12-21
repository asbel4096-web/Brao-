/**
 * F08 — «اطلب قطعة» (reverse marketplace / RFQ): labels, limits and document parsing.
 * Same values as contracts "partRequests" and the app (lib/features/part_requests/part_requests.dart).
 * Every write goes through the server callables; the website reads.
 */
export const PART_REQUEST_STATUSES: Record<string, string> = {
  open: "مفتوح",
  receiving_offers: "يستقبل عروضاً",
  under_review: "قيد المراجعة",
  accepted: "مقبول",
  completed: "مكتمل",
  cancelled: "ملغى",
  expired: "منتهي",
};
export const ACTIVE_STATUSES = ["open", "receiving_offers", "under_review"];
export const ACCEPTS_OFFERS = ["open", "receiving_offers"];
export const PART_CONDITIONS: Record<string, string> = { new: "جديدة", used: "مستعملة", any: "لا يهم" };
export const OFFER_CONDITIONS = ["new", "used"];
export const OFFER_STATUSES: Record<string, string> = { active: "نشط", withdrawn: "مسحوب", accepted: "مقبول" };
export const PART_REQUEST_LIMITS = {
  requestDays: 14,
  maxActivePerBuyer: 5,
  maxNewPerBuyerPerDay: 5,
  maxNewOffersPerSellerPerDay: 30,
  maxOfferImages: 5,
  offerValidDays: [1, 30],
  deliveryDays: [0, 60],
  notifySellers: 40,
};

export const STATUS_TONE: Record<string, string> = {
  open: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  receiving_offers: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  under_review: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  accepted: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  completed: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  cancelled: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  expired: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
};

type Doc = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const n = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);
/** Firestore Timestamp (or anything with toMillis) → ms, else null. */
export function msOf(v: unknown): number | null {
  const t = v as { toMillis?: () => number } | null;
  return t && typeof t.toMillis === "function" ? t.toMillis() : null;
}

export interface PartRequest {
  id: string;
  buyerId: string;
  buyerName: string;
  partName: string;
  imageUrl: string | null;
  brand: string;
  model: string;
  year: number | null;
  engine: string;
  vin: string;
  city: string;
  description: string;
  condition: string;
  status: string;
  offersCount: number;
  currency: string;
  acceptedOfferId: string | null;
  createdAt: number | null;
  expiresAt: number | null;
}

export function parseRequest(id: string, d: Doc): PartRequest {
  return {
    id,
    buyerId: s(d.buyerId),
    buyerName: s(d.buyerName),
    partName: s(d.partName),
    imageUrl: s(d.imageUrl) || null,
    brand: s(d.brand),
    model: s(d.model),
    year: n(d.year),
    engine: s(d.engine),
    vin: s(d.vin),
    city: s(d.city),
    description: s(d.description),
    condition: s(d.condition) || "any",
    status: s(d.status) || "open",
    offersCount: n(d.offersCount) ?? 0,
    currency: s(d.currency) || "LYD",
    acceptedOfferId: s(d.acceptedOfferId) || null,
    createdAt: msOf(d.createdAt),
    expiresAt: msOf(d.expiresAt),
  };
}

export interface PartOffer {
  sellerId: string;
  sellerName: string;
  price: number;
  condition: string;
  images: string[];
  city: string;
  deliveryDays: number | null;
  validUntil: number | null;
  note: string;
  status: string;
  currency: string;
}

export function parseOffer(sellerId: string, d: Doc): PartOffer {
  return {
    sellerId,
    sellerName: s(d.sellerName),
    price: n(d.price) ?? 0,
    condition: s(d.condition),
    images: Array.isArray(d.images) ? d.images.filter((x): x is string => typeof x === "string") : [],
    city: s(d.city),
    deliveryDays: n(d.deliveryDays),
    validUntil: msOf(d.validUntil),
    note: s(d.note),
    status: s(d.status),
    currency: s(d.currency) || "LYD",
  };
}

export const carLine = (r: Pick<PartRequest, "brand" | "model" | "year">) =>
  [r.brand, r.model, r.year ?? ""].filter((x) => x !== "").join(" ");
export const isActive = (r: Pick<PartRequest, "status">) => ACTIVE_STATUSES.includes(r.status);
export const acceptsOffers = (r: Pick<PartRequest, "status" | "expiresAt">, now: number) =>
  ACCEPTS_OFFERS.includes(r.status) && (r.expiresAt == null || r.expiresAt > now);
export const offerValid = (o: Pick<PartOffer, "status" | "validUntil">, now: number) =>
  o.status === "active" && (o.validUntil == null || o.validUntil > now);
/** Active offers first, cheapest first; withdrawn ones are hidden. */
export const sortOffers = (list: PartOffer[]) =>
  list.filter((o) => o.status !== "withdrawn").sort((a, b) => (a.status === "accepted" ? -1 : b.status === "accepted" ? 1 : a.price - b.price));

/** A 20-character idempotency key: a retried submit never creates a second request. */
export function newRequestId(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

/** Same thread id as the app's ChatRepository.openThread without a listing: sorted uids joined by "_". */
export const directChatId = (a: string, b: string) => [a, b].sort().join("_");
