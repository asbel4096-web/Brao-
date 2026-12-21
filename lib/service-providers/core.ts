/**
 * F09 — «دليل الورش والخدمات»: labels, limits, card parsing and sorting.
 * Same values as contracts "serviceProviders" and the app (lib/features/service_providers/service_providers.dart).
 * Cards and reviews are written only by the server callables; the website reads.
 */
export const SERVICE_CATEGORIES: Record<string, string> = {
  mechanic: "ميكانيكا",
  auto_electric: "كهرباء سيارات",
  body_work: "سمكرة",
  paint: "دهان",
  inspection: "فحص سيارات",
  ac: "تكييف",
  oil_filters: "زيوت وفلاتر",
  tires: "إطارات",
  parts: "قطع غيار",
  towing: "سطحات ونقل سيارات",
  mobile: "خدمات متنقلة",
};
export const SERVICE_DAYS = ["sat", "sun", "mon", "tue", "wed", "thu", "fri"];
export const DAY_LABELS: Record<string, string> = {
  sat: "السبت", sun: "الأحد", mon: "الاثنين", tue: "الثلاثاء", wed: "الأربعاء", thu: "الخميس", fri: "الجمعة",
};
export const PROVIDER_ACCOUNT_TYPES = ["service"];
export const SERVICE_LIMITS = {
  maxCategories: 5,
  maxServices: 30,
  maxPhotos: 10,
  aboutMax: 1000,
  reviewCommentMax: 500,
  minAccountAgeDays: 3,
  maxReviewsPerDay: 10,
  geohashPrecision: 7,
};

type Doc = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v : "");
const n = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);

export interface ServiceItem {
  name: string;
  price: number | null;
}
export type DayHours = { open: string; close: string } | { closed: true };
export interface Rating {
  avg: number;
  count: number;
  verifiedCount: number;
}

export interface ServiceProvider {
  uid: string;
  name: string;
  logo: string | null;
  ownLogo: string | null;
  photos: string[];
  categories: string[];
  services: ServiceItem[];
  about: string;
  city: string;
  address: string;
  phone: string;
  whatsapp: string;
  lat: number | null;
  lng: number | null;
  hours: Record<string, DayHours>;
  verified: boolean;
  visible: boolean;
  listed: boolean;
  rating: Rating;
}

export function parseProvider(uid: string, d: Doc): ServiceProvider {
  const loc = (d.location ?? null) as Doc | null;
  const hoursRaw = (d.hours ?? {}) as Doc;
  const hours: Record<string, DayHours> = {};
  for (const day of SERVICE_DAYS) {
    const v = hoursRaw[day] as Doc | undefined;
    if (!v || typeof v !== "object") continue;
    hours[day] = v.closed === true ? { closed: true } : { open: s(v.open), close: s(v.close) };
  }
  const r = (d.rating ?? {}) as Doc;
  return {
    uid,
    name: s(d.name) || "مقدم خدمة",
    logo: s(d.logo) || s(d.accountPhoto) || null,
    ownLogo: s(d.logo) || null,
    photos: Array.isArray(d.photos) ? d.photos.filter((x): x is string => typeof x === "string") : [],
    categories: Array.isArray(d.categories) ? d.categories.filter((x): x is string => typeof x === "string") : [],
    services: Array.isArray(d.services)
      ? d.services.filter((x: any) => x && typeof x.name === "string").map((x: any) => ({ name: x.name, price: n(x.price) }))
      : [],
    about: s(d.about),
    city: s(d.city),
    address: s(d.address),
    phone: s(d.phone),
    whatsapp: s(d.whatsapp),
    lat: loc ? n(loc.lat) : null,
    lng: loc ? n(loc.lng) : null,
    hours,
    verified: d.verified === true,
    visible: d.visible === true,
    listed: d.listed !== false,
    rating: { avg: n(r.avg) ?? 0, count: n(r.count) ?? 0, verifiedCount: n(r.verifiedCount) ?? 0 },
  };
}

export interface ServiceReview {
  raterId: string;
  raterName: string;
  raterPhoto: string | null;
  rating: number;
  comment: string;
  verifiedExperience: boolean;
}

export function parseReview(raterId: string, d: Doc): ServiceReview {
  return {
    raterId,
    raterName: s(d.raterName) || "مستخدم",
    raterPhoto: s(d.raterPhoto) || null,
    rating: n(d.rating) ?? 0,
    comment: s(d.comment),
    verifiedExperience: d.verifiedExperience === true,
  };
}

export const categoriesLabel = (p: Pick<ServiceProvider, "categories">) =>
  p.categories.map((c) => SERVICE_CATEGORIES[c] ?? c).join(" · ");

/** Kilometres between two points (haversine), or null without both. */
export function distanceKm(p: Pick<ServiceProvider, "lat" | "lng">, lat: number | null, lng: number | null): number | null {
  if (p.lat == null || p.lng == null || lat == null || lng == null) return null;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(p.lat - lat);
  const dLng = rad(p.lng - lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat)) * Math.cos(rad(p.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

/** Nearest first when the distance is known, then verified, then rating — same order as the app. */
export function sortProviders(list: ServiceProvider[], lat: number | null = null, lng: number | null = null): ServiceProvider[] {
  return [...list].sort((a, b) => {
    const da = distanceKm(a, lat, lng);
    const db = distanceKm(b, lat, lng);
    if (da != null && db != null && da !== db) return da - db;
    if ((da == null) !== (db == null)) return da == null ? 1 : -1;
    if (a.verified !== b.verified) return a.verified ? -1 : 1;
    return b.rating.avg - a.rating.avg || b.rating.count - a.rating.count;
  });
}

/** wa.me number: digits only, Libyan local numbers get 218. */
export function waDigits(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "218" + d.slice(1);
  return d;
}
