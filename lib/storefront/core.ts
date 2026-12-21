/**
 * F06 — showroom mini-store (website side). Mirrors the app and the server
 * (functions/src/storefront/core.ts); constants come from contracts/bratsho_contracts.json "storefront".
 * Pure: no Firebase imports, so the unit tests run in plain Node.
 */

export const HANDLE_RE = /^[a-z0-9_.]{3,20}$/;
export const RESERVED_PREFIX = /^brat?sh?o/;
export const RESERVED_NAMES = ["official", "admin", "administrator", "support", "help", "moderator", "staff"];
export const STORE_EVENTS = ["visit", "whatsapp", "share", "call"] as const;
export type StoreEvent = (typeof STORE_EVENTS)[number];
export const STORE_SORTS = ["newest", "price_asc", "price_desc"] as const;
export type StoreSort = (typeof STORE_SORTS)[number];
export const SORT_LABELS: Record<StoreSort, string> = {
  newest: "الأحدث",
  price_asc: "السعر: الأقل أولاً",
  price_desc: "السعر: الأعلى أولاً",
};

/** "@Noor.Motors" → "noor.motors", or null when it cannot be a store handle. */
export function normalizeHandle(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let h = raw.trim();
  try {
    h = decodeURIComponent(h);
  } catch {
    /* keep as is */
  }
  h = h.replace(/^@/, "").toLowerCase();
  if (!HANDLE_RE.test(h) || h.startsWith(".") || h.endsWith(".") || h.includes("..")) return null;
  if (RESERVED_PREFIX.test(h) || RESERVED_NAMES.includes(h)) return null;
  return h;
}

/** The public store path: /@handle when the account owns a handle, else /traders/{uid}. */
export function storePath(uid: string, handle?: string | null): string {
  const h = handle ? normalizeHandle(handle) : null;
  return h ? `/@${h}` : `/traders/${uid}`;
}

type Doc = Record<string, any>;

/** In stock on the public store: approved, not sold, not under moderation, not a Friday-market post. */
export function inStock(l: Doc): boolean {
  const mod = l?.moderation?.state;
  return l?.status === "approved" && l?.sold !== true && !(typeof mod === "string" && mod !== "") &&
    l?.marketType !== "fridayMarket";
}

const priceOf = (l: Doc) => {
  const n = typeof l.price === "number" ? l.price : Number(String(l.price ?? "").replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const timeOf = (l: Doc) => {
  const c = l.createdAt;
  if (!c) return 0;
  if (typeof c.toMillis === "function") return c.toMillis();
  if (typeof c.seconds === "number") return c.seconds * 1000;
  const t = new Date(c).getTime();
  return Number.isFinite(t) ? t : 0;
};

/** Sorts a copy. Cars without a price go last in both price orders. */
export function sortInventory<T extends Doc>(items: T[], sort: StoreSort): T[] {
  const out = [...items];
  if (sort === "newest") return out.sort((a, b) => timeOf(b) - timeOf(a));
  const dir = sort === "price_asc" ? 1 : -1;
  return out.sort((a, b) => {
    const x = priceOf(a);
    const y = priceOf(b);
    if (x === null && y === null) return timeOf(b) - timeOf(a);
    if (x === null) return 1;
    if (y === null) return -1;
    return (x - y) * dir;
  });
}

export function parseSort(v: unknown): StoreSort {
  return (STORE_SORTS as readonly string[]).includes(String(v)) ? (v as StoreSort) : "newest";
}

export interface ListingRow { id: string; title: string; image: string; price: number; views: number; whatsappClicks: number; shares: number }
export interface StoreStats {
  totals: { visits: number; whatsappClicks: number; shares: number; calls: number };
  daily: { day: string; visits: number; whatsappClicks: number; shares: number; calls: number }[];
  listings: ListingRow[];
  top: ListingRow[];
  carViews: number;
}
