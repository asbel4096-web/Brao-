/** «توصيل براتشو»: what is stored, its words, and the form of an order (contract: delivery). The server decides everything. Pure code. */
import { resolveCategorySlug } from "../categories";
import { isListingVisible, type Listing } from "../electronics/core";
import { toMillis } from "../listing-expiry/expiry";

export const FLAG = "delivery";
export const SITE = "https://www.bratshocar.com";
export const CATEGORIES: Record<string, string> = { light_cargo: "أغراض خفيفة", medium_cargo: "أغراض متوسطة", vehicle_transport: "نقل مركبات" };
export const CATEGORY_HINTS: Record<string, string> = {
  light_cargo: "قطع صغيرة وطرود، بدراجة أو سيارة", medium_cargo: "أثاث وبضاعة، ببيك أب أو فان", vehicle_transport: "نقل سيارة بساحبة",
};
export const CATEGORY_NEEDS: Record<string, string> = {
  light_cargo: "يحتاج طلبك إلى دراجة نارية أو سيارة.", medium_cargo: "يحتاج طلبك إلى بيك أب أو فان.", vehicle_transport: "يحتاج طلبك إلى ساحبة.",
};
export const VEHICLES: Record<string, string> = { bike: "دراجة نارية", sedan: "سيارة", pickup: "بيك أب", van: "فان", tow_truck: "ساحبة" };
export const PAYMENTS: Record<string, string> = { cod: "نقداً عند التسليم", bank_transfer: "تحويل مصرفي", deposit: "عربون" };
/** The words of the app's pages. */
export const STATUSES: Record<string, string> = {
  pending: "بانتظار سائق", accepted: "السائق في الطريق للاستلام", picked_up: "الغرض في الطريق", delivered: "سُلّم", cancelled: "ملغى",
};
export const STEPS = ["pending", "accepted", "picked_up", "delivered"];
export const STEP_NAMES: Record<string, string> = { pending: "طُلب", accepted: "قبله سائق", picked_up: "استُلم", delivered: "سُلّم" };
export const LIMITS = { images: 4, description: 1000, address: 200, name: 60, pinTries: 5, sameMetres: 50, reasonMin: 3, reason: 300, imagePixels: 1600 };

type Doc = Record<string, unknown>;
export type Errors = Record<string, string>;
const isObj = (v: unknown): v is Doc => typeof v === "object" && v !== null && !Array.isArray(v);
const map = (v: unknown): Doc => (isObj(v) ? v : {});
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const link = (v: unknown) => (text(v)?.startsWith("https://") ? text(v) : null);
const links = (v: unknown): string[] => (Array.isArray(v) ? v.map(link).filter((x): x is string => x !== null) : []);
const has = (o: object, k: unknown): k is string => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);

export interface Point { lat: number; lng: number }
export function pointOf(v: unknown): Point | null {
  const m = map(v), lat = num(m.lat ?? m.latitude), lng = num(m.lng ?? m.longitude);
  return lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180 ? null : { lat, lng };
}
export function metres(a: Point, b: Point): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

/* ------------------------------ an order ------------------------------ */
export interface Place { point: Point | null; city: string | null; address: string | null }
/** An old order keeps its cities only. */
const placeOf = (v: unknown): Place => ({ point: pointOf(v), city: text(map(v).city), address: text(map(v).address) });
export interface OrderDriver { name: string | null; phone: string | null; vehicle: string; rating: number | null }
export interface Issue { open: boolean; urgent: boolean; text: string | null; answer: string | null }
export interface Order {
  id: string;
  customerId: string;
  driverId: string | null;
  driver: OrderDriver | null;
  status: string;
  category: string;
  description: string;
  images: string[];
  pickup: Place;
  dropoff: Place;
  pickupName: string | null;
  pickupPhone: string | null;
  recipientName: string | null;
  recipientPhone: string | null;
  /** What the driver gets: agreed once there is one, asked until then. */
  price: number;
  payment: string;
  acceptsOffers: boolean;
  /** The server looked for drivers when the order was sent, and none near it fitted. */
  noDriver: boolean;
  inspect: boolean;
  pickupProof: string | null;
  dropoffProof: string | null;
  returnProof: string | null;
  dueAt: number | null;
  delayReason: string | null;
  returning: string | null;
  cancelReason: string | null;
  cancelNote: string | null;
  goods: string | null;
  issue: Issue | null;
  rating: number | null;
  /** The names, places and pictures of an old order are gone. */
  erased: boolean;
  trial: boolean;
  createdAt: number | null;
}
/** Null for what this page cannot show. A plate like 8-4411 is kept in its order inside Arabic text. */
export function parseOrder(id: string, d: Doc): Order | null {
  const customerId = text(d.customerId);
  if (!customerId || !has(STATUSES, d.status) || !has(CATEGORIES, d.category)) return null;
  const driver = map(d.driver), issue = map(d.issue), rating = num(driver.rating);
  return {
    id, customerId, driverId: text(d.driverId), status: d.status, category: d.category, description: text(d.description) ?? "", images: links(d.images),
    driver: text(d.driverId) && text(driver.name) ? {
      name: text(driver.name), phone: text(driver.phone), rating: rating && rating > 0 ? rating : null,
      vehicle: [VEHICLES[String(driver.vehicleType)], text(driver.plateNumber) && `\u2066${text(driver.plateNumber)}\u2069`].filter(Boolean).join(" · "),
    } : null,
    pickup: placeOf(d.pickupLocation), dropoff: placeOf(d.dropoffLocation),
    pickupName: text(d.pickupName), pickupPhone: text(d.pickupPhone), recipientName: text(d.recipientName), recipientPhone: text(d.recipientPhone),
    price: num(d.agreedLYD) ?? num(d.priceLYD) ?? 0, payment: PAYMENTS[String(d.paymentMethod)] ?? "",
    acceptsOffers: d.acceptsOffers === true, noDriver: d.status === "pending" && num(d.driversTold) === 0, inspect: d.inspectOnDelivery === true,
    pickupProof: link(d.pickupProofUrl), dropoffProof: link(d.dropoffProofUrl), returnProof: link(d.returnProofUrl),
    dueAt: toMillis(d.dueAt), delayReason: text(d.delayReason), returning: text(map(d.returning).reason),
    cancelReason: text(d.cancelReason), cancelNote: text(d.cancelNote), goods: text(d.goods),
    issue: has({ open: 1, resolved: 1 }, issue.status) ? { open: issue.status === "open", urgent: issue.urgent === true, text: text(issue.text), answer: issue.status === "open" ? null : text(issue.note) } : null,
    rating: num(d.rating), erased: d.erased === true, trial: d.trial === true, createdAt: toMillis(d.createdAt),
  };
}
export const isActive = (o: Pick<Order, "status">) => o.status === "accepted" || o.status === "picked_up";
export const isOver = (o: Pick<Order, "status">) => o.status === "delivered" || o.status === "cancelled";
/** The pages of the section while it is closed (`open` false): an order that was made is still followed to its end, and nothing new begins. */
export const mayEnter = (open: boolean, page: "new" | "home" | "order", mine: Pick<Order, "status">[] | null): boolean =>
  open || page === "order" || (page === "home" && !!mine?.some((o) => !isOver(o)));
export const isLate = (o: Pick<Order, "status" | "dueAt">, now: number) => isActive(o) && o.dueAt !== null && o.dueAt < now;
export const statusLabel = (o: Pick<Order, "status" | "returning">) => (isActive(o) && o.returning ? "عائد إلى صاحبه" : STATUSES[o.status]);
const CANCELLED: Record<string, string> = {
  expired: "لم يقبله سائق خلال 24 ساعة", returned: "تعذّر تسليمه وأعاد السائق الغرض", account_closed: "أُغلق حساب صاحب الطلب", staff: "ألغته الإدارة",
};
export const cancelText = (o: Pick<Order, "cancelReason">) => CANCELLED[o.cancelReason ?? ""] ?? "ألغاه صاحب الطلب";
export const GOODS: Record<string, string> = { returned: "عاد الغرض إلى صاحبه", with_driver: "الغرض مع السائق", disputed: "مكان الغرض محل نزاع" };
export const placeText = (p: Place) => [p.city, p.address].filter(Boolean).join("، ");

export type Action = "offers" | "code" | "share" | "contact" | "cancel" | "issue" | "rate";
/** What `uid` may do on the page of an order. Only the customer acts here; a driver works in the app, staff on their desk. */
export function actionsOf(o: Order, uid: string | null | undefined): Action[] {
  if (!uid || o.customerId !== uid || o.erased) return [];
  const active = isActive(o);
  const all: [Action, boolean][] = [
    ["offers", o.status === "pending" && o.acceptsOffers],
    ["code", active],
    ["share", !isOver(o)],
    ["contact", o.driverId !== null],
    ["cancel", o.status === "pending" || o.status === "accepted"],
    ["issue", o.driverId !== null && !o.issue?.open],
    ["rate", o.status === "delivered"],
  ];
  return all.filter(([, may]) => may).map(([a]) => a);
}

/** The code for the one who receives the goods: {orderId}/private/customer, which only the customer reads. */
export interface OrderCode { code: string; locked: boolean; share: string | null }
export function parseCode(d: Doc): OrderCode | null {
  const code = text(d.pin);
  return code === null ? null : { code, locked: (num(d.attempts) ?? 0) >= LIMITS.pinTries, share: text(d.shareToken) };
}
export interface Offer { driverId: string; name: string; vehicle: string; amount: number; minutes: number; rating: number | null; open: boolean }
export function parseOffer(driverId: string, d: Doc): Offer | null {
  const amount = num(d.amountLYD), minutes = num(d.etaMinutes);
  return amount === null || minutes === null ? null : {
    driverId, amount, minutes, name: text(d.driverName) ?? "", vehicle: VEHICLES[String(d.vehicleType)] ?? "",
    rating: (num(d.ratingCount) ?? 0) > 0 ? num(d.rating) : null, open: d.status === "pending",
  };
}
export interface Fix { point: Point | null; at: number | null }
export const parseFix = (d: Doc): Fix => ({ point: pointOf(d.location), at: toMillis(d.updatedAt) });

/** The answer behind the public link, and nothing else that might come with it. */
export interface Track { status: string; driver: string | null; vehicle: string | null; point: Point | null; at: number | null; dueAt: number | null }
export function parseTrack(d: Doc): Track | null {
  if (!has(STATUSES, d.status)) return null;
  return { status: d.status, driver: text(d.driverFirstName), vehicle: VEHICLES[String(d.vehicleType)] ?? null, point: pointOf(d), at: num(d.at), dueAt: num(d.dueAt) };
}
export const TRACK_EVERY = 30_000;

/* ------------------------------ addresses ------------------------------ */
export const HOME = "/delivery";
export const orderPath = (id: string) => `/delivery/orders/${encodeURIComponent(id)}`;
export const trackLink = (token: string) => `${SITE}/delivery/track/${token}`;
const SOURCES: Record<Draft["kind"], string> = { listing: "listing", partsItem: "part", electronics: "device" };
export const newPath = (d: Pick<Draft, "kind" | "listingId">) => `/delivery/new?${SOURCES[d.kind]}=${encodeURIComponent(d.listingId)}`;
/** What the address of a new order names, if anything. */
export function draftSource(q: { get(name: string): string | null }): { kind: Draft["kind"]; id: string } | null {
  for (const kind of Object.keys(SOURCES) as Draft["kind"][]) {
    const id = q.get(SOURCES[kind]);
    if (id) return { kind, id };
  }
  return null;
}
const ORDER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isOrderId = (s: string) => ORDER_ID.test(s);

/* ------------------------------ what a listing already says ------------------------------ */
export interface Draft {
  listingId: string;
  kind: "listing" | "partsItem" | "electronics";
  title: string;
  category: string;
  images: string[];
  city: string | null;
  point: Point | null;
  phone: string | null;
}
const PARTS = ["car-parts", "truck-parts", "electric-parts", "used-parts"];
/** Null when it cannot be ordered: another kind, sold, not in Libya, or the reader's own. */
export function draftFromListing(id: string, d: Doc, reader: string | null | undefined, now: number): Draft | null {
  const slug = resolveCategorySlug(text(d.category)) || text(d.category) || "";
  const car = slug === "cars", ends = toMillis(d.expiresAt), title = text(d.title);
  if (!title || (!car && !PARTS.includes(slug))) return null;
  if (d.status !== "approved" || d.sold === true || (ends !== null && ends <= now) || (text(d.countryCode) ?? "LY") !== "LY" || !text(d.ownerId) || d.ownerId === reader) return null;
  return {
    listingId: id, kind: "listing", title, category: car ? "vehicle_transport" : "light_cargo", images: links(d.images).slice(0, LIMITS.images),
    city: text(d.city), point: pointOf(d), phone: text(d.phone),
  };
}
/** Devices that need a pickup or a van, and the smaller kinds among them. */
const BULKY = ["appliances", "solar", "tvs"], SMALL = ["monitors", "projectors", "controllers"];
/** The seller's number is not on the page of a device: the customer writes it. A device in an auction has no buyer yet. */
export function draftFromDevice(
  l: Pick<Listing, "id" | "ownerId" | "status" | "title" | "categoryId" | "subcategoryId" | "countryCode" | "city" | "images" | "expiresAt" | "auctionId">,
  reader: string | null | undefined, now: number,
): Draft | null {
  if (!isListingVisible(l.status, l.expiresAt, now) || l.auctionId || l.countryCode !== "LY" || l.ownerId === reader) return null;
  const big = BULKY.includes(l.categoryId) && !SMALL.includes(l.subcategoryId ?? "");
  return {
    listingId: l.id, kind: "electronics", title: l.title, category: big ? "medium_cargo" : "light_cargo", images: links(l.images).slice(0, LIMITS.images), city: l.city || null, point: null, phone: null,
  };
}
export function draftFromPart(
  i: { id: string; ownerId: string; name: string; images: string[]; shown: boolean; inStock: boolean },
  s: { visible: boolean; countryCode: string; city: string | null; phone: string | null }, reader: string | null | undefined,
): Draft | null {
  if (!i.shown || !i.inStock || !s.visible || s.countryCode !== "LY" || i.ownerId === reader) return null;
  return { listingId: i.id, kind: "partsItem", title: i.name, category: "light_cargo", images: links(i.images).slice(0, LIMITS.images), city: s.city, point: null, phone: s.phone };
}

/* ------------------------------ the form ------------------------------ */
export interface FormPlace { point: Point | null; city: string; address: string }
export interface Form {
  /** The same when the order is sent again, so a lost answer leaves one order. */
  id: string;
  draft: Draft | null;
  category: string | null;
  description: string;
  images: string[];
  pickup: FormPlace;
  dropoff: FormPlace;
  pickupName: string;
  pickupPhone: string;
  recipientName: string;
  recipientPhone: string;
  priceLYD: string;
  paymentMethod: string;
  acceptsOffers: boolean;
  inspectOnDelivery: boolean;
  shareTracking: boolean;
  sellerAgreed: boolean;
}
export const emptyForm = (id: string, draft: Draft | null, cities: string[]): Form => ({
  id, draft, category: draft?.category ?? null, description: draft?.title ?? "", images: draft?.images ?? [],
  pickup: { point: draft?.point ?? null, city: draft?.city && cities.includes(draft.city) ? draft.city : "", address: "" },
  dropoff: { point: null, city: "", address: "" },
  pickupName: "", pickupPhone: draft?.phone ?? "", recipientName: "", recipientPhone: "", priceLYD: "", paymentMethod: "cod",
  acceptsOffers: true, inspectOnDelivery: false, shareTracking: false, sellerAgreed: false,
});

/** Arabic and Persian digits as 0-9, and the Arabic decimal point. */
export const latinDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0)).replace(/٫/g, ".");

const REQUIRED = ["pickupName", "pickupPhone", "recipientName", "recipientPhone", "priceLYD"] as const;
/** What can be known here; the server looks again. */
export function formErrors(f: Form): Errors {
  const e: Errors = {};
  if (!f.category) e.category = "required";
  if (!f.description.trim()) e.description = "required";
  for (const p of ["pickup", "dropoff"] as const) {
    if (!f[p].point) e[p] = "required";
    else if (!f[p].city) e[p] = "city";
    else if (f[p].address.trim().length < 3) e[p] = "address";
  }
  if (f.pickup.point && f.dropoff.point && metres(f.pickup.point, f.dropoff.point) < LIMITS.sameMetres) e.dropoff = "same_place";
  for (const k of REQUIRED) if (!f[k].trim()) e[k] = "required";
  if (f.draft && !f.sellerAgreed) e.sellerAgreed = "required";
  return e;
}
/** `online`: links of the pictures that were chosen here. */
export function orderPayload(f: Form, online: Record<string, string> = {}): Doc {
  const place = (p: FormPlace) => ({ ...p.point, city: p.city, address: p.address.trim() });
  return {
    orderId: f.id, category: f.category, description: f.description.trim(), images: f.images.map((i) => online[i] ?? i),
    pickup: place(f.pickup), dropoff: place(f.dropoff),
    ...Object.fromEntries(REQUIRED.map((k) => [k, k.endsWith("Name") ? f[k].trim() : latinDigits(f[k]).trim()])),
    paymentMethod: f.paymentMethod, acceptsOffers: f.acceptsOffers, inspectOnDelivery: f.inspectOnDelivery, shareTracking: f.shareTracking,
    ...(f.draft && { listingId: f.draft.listingId, listingKind: f.draft.kind, sellerAgreed: true }),
  };
}
const PLACE: Record<string, string> = {
  required: "حدّد المكان على الخريطة", outside: "المكان خارج ليبيا", address: "اكتب العنوان", city: "اختر المدينة",
  same_place: "مكان التسليم هو مكان الاستلام نفسه", too_long: "العنوان أطول من المسموح",
};
export function errorText(field: string, code: string): string {
  if (field === "pickup" || field === "dropoff") return PLACE[code] ?? "قيمة غير صالحة";
  if (field === "listingId") return code === "own" ? "هذا إعلانك. أنشئ طلب توصيل عادياً." : "هذا الإعلان غير متاح الآن";
  if (field === "sellerAgreed") return "اتفق مع البائع أولاً ثم أكّد ذلك هنا";
  if (field === "category") return "اختر النوع";
  if (code === "required") return "مطلوب";
  if (field === "description" && code === "phone") return "احذف رقم الهاتف من الوصف، فهو يظهر لكل السائقين";
  if (field === "images") return code === "too_many" ? "عدد الصور أكبر من المسموح" : "تعذّر قبول هذه الصورة. اختر غيرها.";
  if (code === "too_long") return "النص أطول من المسموح";
  if (field === "priceLYD") return "اكتب مبلغاً من 1 إلى 100000";
  return field.endsWith("Phone") ? "اكتب رقماً صحيحاً، مثل 0912345678" : "قيمة غير صالحة";
}
export const reasonProblem = (s: string) => (s.trim().length < LIMITS.reasonMin ? "اكتب 3 أحرف على الأقل" : s.trim().length > LIMITS.reason ? "النص أطول من المسموح" : null);
