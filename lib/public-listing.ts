/**
 * The part of a listing everybody may see: on the server (HTML for visitors and search engines) and
 * in the browser for a visitor who has not signed in. Contact details, exact location, VIN and account
 * data never pass through here. Pure code.
 */
import type { Listing } from "./types";

/** Copied as they are. A field that is not named here is never sent to a guest. */
const PUBLIC_FIELDS = [
  "category", "subcategory", "entityType", "city", "price", "currency", "negotiable", "year", "mileage", "mileageUnit",
  "fuel", "transmission", "brand", "model", "color", "cylinders", "engine", "features", "defects", "bodyType",
  "paintStatus", "condition", "vehicleCondition", "registration", "customsStatus", "importSource", "inspectionStatus",
  "ownershipTransfer", "mechanicalCondition", "ownershipVerified", "images", "sellerName", "sellerKind",
  "sellerVerified", "ownerId", "status", "sold", "featured", "commentsEnabled", "compatibleCar", "compatibleBrand",
  "compatibleModel", "compatibleYear", "partCategory", "originalAftermarket", "seats", "payload", "voltage",
  "usagePercent", "capacity", "oilType", "tireSize", "tireCount", "towType", "coverageAreas", "available24h",
  "availableNow", "damageType", "repairable", "serviceType", "experience",
] as const;

/** Dates, as milliseconds. */
const DATE_FIELDS = ["createdAt", "updatedAt", "expiresAt"] as const;

export type PublicListing = Listing & { id: string; createdAtMs: number | null; updatedAtMs: number | null };
type Doc = Record<string, unknown>;

export const PHONE_HIDDEN = "[الرقم بعد تسجيل الدخول]";
const LATIN: Record<string, string> = Object.fromEntries([..."٠١٢٣٤٥٦٧٨٩"].map((d, i) => [d, String(i)]));
/** Libyan mobile numbers (091–095), with or without the country code, however they are spaced. */
const PHONE = /(?<!\d)(?:(?:\+|00)?218[\s\-.]*)?0?9[1-5](?:[\s\-.]*\d){7}(?!\d)/g;

/** Sellers often write their number in the text too. Digits keep their positions, so the cut is exact. */
export function maskPhones(text: unknown): string {
  if (typeof text !== "string") return "";
  const plain = text.replace(/[٠-٩]/g, (d) => LATIN[d]);
  let out = "", from = 0;
  for (const m of plain.matchAll(PHONE)) {
    out += text.slice(from, m.index) + PHONE_HIDDEN;
    from = m.index! + m[0].length;
  }
  return out + text.slice(from);
}

export function toMs(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const t = v as { toMillis?: () => number; seconds?: number } | null | undefined;
  if (typeof t?.toMillis === "function") return t.toMillis();
  return typeof t?.seconds === "number" ? t.seconds * 1000 : null;
}

/** The same condition as the Firestore rules (approved), and not past its end date or under moderation. */
export function isPubliclyVisible(d: Doc | null | undefined, nowMs: number): boolean {
  if (!d || d.status !== "approved") return false;
  if ((d.moderation as Doc | null)?.state) return false;
  const ends = toMs(d.expiresAt);
  return ends === null || ends > nowMs;
}

const simple = (v: unknown) =>
  typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v)) ||
  (Array.isArray(v) && v.every((x) => typeof x === "string"));
const masked = (v: unknown): unknown =>
  typeof v === "string" ? maskPhones(v) : Array.isArray(v) ? v.map(masked) : v;

/** A plain object (safe to hand from the server to the browser) with the public fields only. */
export function toPublicListing(id: string, d: Doc): PublicListing {
  const out: Doc = { id, title: maskPhones(d.title).trim(), description: maskPhones(d.description).trim(), images: [] };
  for (const k of PUBLIC_FIELDS) {
    if (!simple(d[k])) continue;
    // Links and ids are not text: a long id must not be mistaken for a number.
    out[k] = k === "images" || k === "ownerId" ? d[k] : masked(d[k]);
  }
  out.images = (out.images as string[]).filter((u) => u.startsWith("https://"));
  for (const k of DATE_FIELDS) out[`${k}Ms`] = toMs(d[k]);
  return out as unknown as PublicListing;
}

/** In the browser: signed-in users see the document as before, guests only its public part. */
export function forViewer(l: Listing, signedIn: boolean): Listing {
  if (signedIn) return l;
  const live = l as unknown as Doc;
  return {
    ...toPublicListing(l.id, live),
    // Kept live objects the page already shows to everybody: approved video, reservation badge, promotion.
    video: l.video, reservation: l.reservation, createdAt: l.createdAt,
    vipUntil: live.vipUntil, boostedUntil: live.boostedUntil, urgentUntil: live.urgentUntil,
  } as unknown as Listing;
}
