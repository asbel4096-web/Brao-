/** Car parts shops: what is stored and the words of their pages (contract: partsStores). The server decides everything. Pure code. */
import type { CarLine, Fit } from "./fit";

export const FLAG = "parts_stores";
export const STATUSES: Record<string, string> = { pending: "قيد المراجعة", approved: "معتمد", rejected: "مرفوض", suspended: "موقوف" };
export const CONDITIONS: Record<string, string> = { new: "جديدة", used: "مستعملة", refurbished: "مجددة" };
export const ORIGINALITY: Record<string, string> = { original: "أصلية", aftermarket: "تجارية" };
export const AVAILABILITY: Record<string, string> = { in: "متوفرة", low: "آخر القطع", out: "نفدت" };
export const CATEGORIES: Record<string, string> = {
  engine: "محرك", transmission: "ناقل حركة", brakes: "فرامل", suspension: "تعليق وتوجيه", electrical: "كهرباء", lighting: "إضاءة",
  body: "هيكل", cooling: "تبريد وتكييف", filters_oils: "فلاتر وزيوت", tires_wheels: "إطارات وعجلات", other: "أخرى",
};
export const LIMITS = {
  items: 5000, cars: 20, images: 5, fileRows: 5000, fileBytes: 5242880, fileColumns: 40, importRows: 100, bulkItems: 100,
  quantity: 99999, price: 10000000, lowQuantity: 2,
};
export const PAPERS_MAX = 5, SHOP_BRANDS_MAX = 20;
/** `targetType` in the shared `reports` collection. */
export const REPORT_TARGETS = { item: "parts_item", store: "parts_store" };
/** The site has one country. */
export const COUNTRY = "LY";

type Doc = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const picture = (v: unknown) => (text(v)?.startsWith("https://") ? text(v) : null);
const whole = (v: unknown) => (typeof v === "number" && v > 0 && Number.isFinite(v) ? Math.floor(v) : 0);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const isText = (v: unknown): v is string => typeof v === "string";
const oneOf = (names: Record<string, string>, v: unknown) => (isText(v) && Object.prototype.hasOwnProperty.call(names, v) ? v : null);
const millis = (v: unknown): number | null => (typeof (v as { toMillis?: unknown })?.toMillis === "function" ? (v as { toMillis: () => number }).toMillis() : null);

export interface PartsShop {
  uid: string;
  name: string;
  about: string | null;
  logo: string | null;
  cover: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  hours: string | null;
  brands: string[];
  countryCode: string;
  currency: string;
  status: string;
  /** Approved, not closed, and its account is not blocked. */
  visible: boolean;
  closed: boolean;
  itemsCount: number;
  revision: number;
  updatedAt: number | null;
}
export function parseShop(uid: string, d: Doc): PartsShop | null {
  const name = text(d.name);
  if (!name) return null;
  return {
    uid, name, about: text(d.about), logo: picture(d.logo), cover: picture(d.cover), city: text(d.city), address: text(d.address), phone: text(d.phone),
    whatsapp: text(d.whatsapp), hours: text(d.hours), brands: list(d.brands).filter(isText), countryCode: text(d.countryCode) ?? COUNTRY,
    currency: text(d.currency) ?? "LYD", status: oneOf(STATUSES, d.status) ?? "pending", visible: d.visible === true, closed: d.closed === true,
    itemsCount: whole(d.itemsCount), revision: whole(d.revision), updatedAt: millis(d.updatedAt),
  };
}

/** A part as everyone may see it. Quantity, code and shelf are in another document. */
export interface PartsItem {
  id: string;
  ownerId: string;
  name: string;
  categoryId: string;
  condition: string;
  originality: string | null;
  partNumber: string | null;
  maker: string | null;
  cars: CarLine[];
  universal: boolean;
  price: number | null;
  images: string[];
  description: string | null;
  availability: string;
  inStock: boolean;
  hidden: boolean;
  removed: boolean;
  /** Why staff took it away. */
  removal: string | null;
  shown: boolean;
  words: string[];
  storeName: string | null;
  city: string | null;
  currency: string;
  revision: number;
  updatedAt: number | null;
}
const year = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : null);
const carLine = (raw: unknown): CarLine[] => {
  const c = (raw ?? {}) as Doc;
  const brandId = text(c.brandId);
  return brandId ? [{ brandId, modelId: text(c.modelId), model: text(c.model), from: year(c.from), to: year(c.to) }] : [];
};
/** Null for what this version cannot show. */
export function parseItem(id: string, d: Doc): PartsItem | null {
  const name = text(d.name), ownerId = text(d.ownerId), categoryId = oneOf(CATEGORIES, d.categoryId), condition = oneOf(CONDITIONS, d.condition);
  if (!name || !ownerId || !categoryId || !condition) return null;
  const removal = (d.removal ?? {}) as Doc;
  return {
    id, ownerId, name, categoryId, condition, originality: oneOf(ORIGINALITY, d.originality), partNumber: text(d.partNumber), maker: text(d.maker),
    cars: list(d.cars).flatMap(carLine), universal: d.universal === true,
    price: typeof d.price === "number" && d.price > 0 && Number.isFinite(d.price) ? d.price : null,
    images: list(d.images).map(picture).filter((p): p is string => p !== null), description: text(d.description),
    availability: oneOf(AVAILABILITY, d.availability) ?? (d.inStock === true ? "in" : "out"), inStock: d.inStock === true,
    hidden: d.hidden === true, removed: d.removed === true, removal: [text(removal.reason), text(removal.note)].filter(Boolean).join(": ") || null,
    shown: d.shown === true, words: list(d.words).filter(isText), storeName: text(d.storeName), city: text(d.city), currency: text(d.currency) ?? "LYD",
    revision: whole(d.revision), updatedAt: millis(d.updatedAt),
  };
}

/* ------------------------------ words ------------------------------ */
/** «320 قطعة»; null for none. */
export function countLabel(n: number): string | null {
  if (n < 3) return [null, "قطعة واحدة", "قطعتان"][Math.max(0, n)];
  const rest = n % 100;
  return `${n} ${rest >= 3 && rest <= 10 ? "قطع" : "قطعة"}`;
}
const SIGNS: Record<string, string> = { LYD: "د.ل", TND: "د.ت", DZD: "د.ج", EGP: "ج.م", MAD: "د.م" };
export const priceLabel = (i: Pick<PartsItem, "price" | "currency">) =>
  i.price === null ? "السعر عند الطلب" : `${new Intl.NumberFormat("ar-LY").format(i.price)} ${SIGNS[i.currency] ?? i.currency}`;

const FIT_LABELS: Record<Fit, string> = {
  confirmed: "تناسب سيارتك", partial: "قد تناسب سيارتك", unknown: "تحقّق مع البائع", mismatch: "لا تناسب سيارتك",
};
/** What the seller said about this car, never more. */
export const fitLabel = (i: Pick<PartsItem, "universal">, fit: Fit | null) => (i.universal ? "تناسب كل السيارات" : fit && FIT_LABELS[fit]);

/* ------------------------------ addresses ------------------------------ */
const SITE = "https://www.bratshocar.com";
export const shopPath = (uid: string) => `/parts/store/${encodeURIComponent(uid)}`;
export const itemPath = (id: string) => `/parts/item/${encodeURIComponent(id)}`;
/** What people share: always the real site, also from a preview of it. */
export const shopLink = (uid: string) => SITE + shopPath(uid);
export const itemLink = (id: string) => SITE + itemPath(id);

/** The end of the id of a chat about a part. No underscore in it: the rules refuse one after the two accounts. */
export const chatSuffix = (itemId: string) => `part-${itemId}`;
export const itemOfChatSuffix = (suffix: string) => (suffix.startsWith("part-") && suffix.length > 5 ? suffix.slice(5) : null);

/** Where a reported part or shop is decided on; null when the report is about something else. */
export function reportedPath(r: { targetType?: unknown; partsItemId?: unknown; targetUserId?: unknown }, reportId?: string | null): string | null {
  const item = r.targetType === REPORT_TARGETS.item;
  const id = item ? r.partsItemId : r.targetType === REPORT_TARGETS.store ? r.targetUserId : null;
  if (typeof id !== "string" || !id) return null;
  return (item ? itemPath(id) : shopPath(id)) + (reportId ? `?report=${encodeURIComponent(reportId)}` : "");
}
export const isPartsReport = (type: unknown) => Object.values(REPORT_TARGETS).includes(String(type));

/** What only the shop sees of its part (partsItemsPrivate). */
export interface PartsPrivate { quantity: number; sku: string | null; shelf: string | null; stockVersion: number }
export const parsePrivate = (d: Doc): PartsPrivate => ({ quantity: whole(d.quantity), sku: text(d.sku), shelf: text(d.shelf), stockVersion: whole(d.stockVersion) });
