/**
 * Real estate: options, limits, validation and lifecycle. Pure code, no Firebase.
 * Same values as contracts/bratsho_contracts.json → realEstate (checked by tests/real-estate) and the
 * app (lib/features/real_estate/domain). Listings are written only by Cloud Functions, which validate again.
 */
export const PROPERTY_TYPES: Record<string, string> = {
  apartment: "شقة",
  villa: "فيلا",
  house: "منزل",
  land: "أرض",
  shop: "محل تجاري",
  office: "مكتب",
  warehouse: "مخزن",
  tourist: "عقار سياحي",
  investment: "عقار استثماري",
};
export const PURPOSES: Record<string, string> = {
  sale: "للبيع",
  rent: "للإيجار",
};
/** What the rent price covers. */
export const RENT_PERIODS: Record<string, string> = {
  daily: "يومي",
  monthly: "شهري",
  yearly: "سنوي",
};
export const ADVERTISER_TYPES: Record<string, string> = {
  individual: "فرد",
  office: "مكتب عقاري",
  company: "شركة",
};
export const AMENITIES: Record<string, string> = {
  parking: "موقف سيارات",
  elevator: "مصعد",
  garden: "حديقة",
  pool: "مسبح",
  ac: "تكييف",
  generator: "مولد كهرباء",
  water_well: "بئر مياه",
  security: "حراسة",
  furnished: "مفروش",
};

export const LOCATION_PRECISIONS = ["exact", "approximate"];
export const STATUSES = ["pending", "approved", "changesRequested", "rejected", "paused", "expired", "removed"];
export const PUBLIC_STATUSES = ["approved"];
export const QUOTA_STATUSES = ["pending", "approved", "paused", "changesRequested"];
/** Changing one of these sends the listing back to review. */
export const REVIEW_FIELDS = ["title", "price", "images", "video", "propertyType", "purpose", "rentPeriod", "advertiserType"];
export const QUOTA_DEFAULT = 40;
export const LIFETIME_DAYS = 60;
/** One paid service: a featured listing. The price is config/app.promoPricing.featured, the same as cars. */
export const FEATURE_DAYS = 3;
export const FEATURE_GRANT_MAX_DAYS = 365;
/** `targetType` in the shared `reports` collection. */
export const REPORT_TARGET = "real_estate";

export const LIMITS = {
  titleMin: 5,
  titleMax: 100,
  descriptionMin: 20,
  descriptionMax: 3000,
  priceMax: 1000000000,
  areaMax: 10000000,
  cityMax: 60,
  districtMax: 60,
  roomsMax: 100,
  bathroomsMax: 100,
  floorMin: -5,
  floorMax: 100,
  maxImages: 20,
  videoMaxSeconds: 60,
  videoMaxBytes: 62914560,
};

/** Limits of an advertiser card. */
export const AGENT_LIMITS = { nameMin: 2, nameMax: 60, bioMax: 500, cityMax: 60 };

/** Fields that depend on the property type. A type in neither list does not take the field. */
export const FIELDS_BY_TYPE: Record<"rooms" | "bathrooms" | "floor", { required: string[]; optional: string[] }> = {
  rooms: {
    required: ["apartment", "villa", "house"],
    optional: ["office", "tourist", "investment"],
  },
  bathrooms: {
    required: ["apartment", "villa", "house"],
    optional: ["shop", "office", "warehouse", "tourist", "investment"],
  },
  floor: {
    required: [],
    optional: ["apartment", "shop", "office", "tourist", "investment"],
  },
};

export const OWNER_ACTIONS: Record<string, { from: string[]; to: string }> = {
  pause: { from: ["approved"], to: "paused" },
  resume: { from: ["paused"], to: "approved" },
  renew: { from: ["approved", "paused", "expired"], to: "approved" },
  delete: { from: ["pending", "approved", "changesRequested", "rejected", "paused", "expired"], to: "removed" },
};

type Doc = Record<string, unknown>;
const has = (o: object, k: unknown) => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isObj = (v: unknown): v is Doc => typeof v === "object" && v !== null && !Array.isArray(v);
const isHttps = (v: unknown) => typeof v === "string" && /^https:\/\/[^\s/]+\/\S+$/.test(v) && v.length <= 2000;
const missing = (v: unknown) => v === undefined || v === null;
const isPhone = (v: unknown) => typeof v === "string" && /^\+?[0-9]{6,15}$/.test(v);

/** Problems of a listing form or payload: field → code. Empty = valid. Codes are listed in the contract. */
export function validateProperty(d: Doc): Record<string, string> {
  const errors: Record<string, string> = {};

  const option = (field: string, options: object) => {
    if (missing(d[field]) || d[field] === "") errors[field] = "required";
    else if (!has(options, d[field])) errors[field] = "invalid";
  };
  const text = (field: string, min: number, max: number, required: boolean) => {
    const v = d[field];
    if (!missing(v) && typeof v !== "string") errors[field] = "invalid";
    else {
      const n = ((v as string | null | undefined) ?? "").trim().length;
      if (n === 0) {
        if (required) errors[field] = "required";
      } else if (n < min) errors[field] = "too_short";
      else if (n > max) errors[field] = "too_long";
    }
  };
  const amount = (field: string, max: number) => {
    const v = d[field];
    if (missing(v)) errors[field] = "required";
    else if (!isNum(v)) errors[field] = "invalid";
    else if (v <= 0 || v > max) errors[field] = "out_of_range";
  };

  option("propertyType", PROPERTY_TYPES);
  option("purpose", PURPOSES);
  option("advertiserType", ADVERTISER_TYPES);
  if (d.purpose === "rent") option("rentPeriod", RENT_PERIODS);
  else if (!missing(d.rentPeriod)) errors.rentPeriod = "not_applicable";

  text("title", LIMITS.titleMin, LIMITS.titleMax, true);
  text("description", LIMITS.descriptionMin, LIMITS.descriptionMax, true);
  text("city", 1, LIMITS.cityMax, true);
  text("district", 1, LIMITS.districtMax, false);
  amount("price", LIMITS.priceMax);
  amount("area", LIMITS.areaMax);

  // Without a known type there is nothing to check these against: the type error is enough.
  if (has(PROPERTY_TYPES, d.propertyType)) {
    const type = d.propertyType as string;
    const ranges = {
      rooms: [0, LIMITS.roomsMax],
      bathrooms: [0, LIMITS.bathroomsMax],
      floor: [LIMITS.floorMin, LIMITS.floorMax],
    } as const;
    for (const field of ["rooms", "bathrooms", "floor"] as const) {
      const v = d[field];
      const rule = FIELDS_BY_TYPE[field];
      if (missing(v)) {
        if (rule.required.includes(type)) errors[field] = "required";
      } else if (!rule.required.includes(type) && !rule.optional.includes(type)) errors[field] = "not_applicable";
      else if (!Number.isInteger(v)) errors[field] = "invalid";
      else if ((v as number) < ranges[field][0] || (v as number) > ranges[field][1]) errors[field] = "out_of_range";
    }
  }

  const images = d.images;
  if (missing(images) || (Array.isArray(images) && images.length === 0)) errors.images = "required";
  else if (!Array.isArray(images)) errors.images = "invalid";
  else if (images.length > LIMITS.maxImages) errors.images = "too_many";
  else if (!images.every(isHttps)) errors.images = "invalid";

  if (!missing(d.video)) {
    const v = d.video;
    if (!isObj(v) || !isHttps(v.url) || !isNum(v.durationSec) || !isNum(v.sizeBytes)) errors.video = "invalid";
    else if (
      v.durationSec <= 0 || v.durationSec > LIMITS.videoMaxSeconds ||
      v.sizeBytes <= 0 || v.sizeBytes > LIMITS.videoMaxBytes
    ) errors.video = "out_of_range";
  }

  if (!missing(d.amenities)) {
    const a = d.amenities;
    if (!Array.isArray(a) || new Set(a).size !== a.length || !a.every((x) => has(AMENITIES, x))) errors.amenities = "invalid";
  }
  if (!missing(d.location) && !parseLocation(d.location)) errors.location = "invalid";
  if (!missing(d.locationPrecision) && !LOCATION_PRECISIONS.includes(d.locationPrecision as string))
    errors.locationPrecision = "invalid";
  if (!missing(d.contactPhone) && !isPhone(d.contactPhone)) errors.contactPhone = "invalid";
  return errors;
}

/** Problems of an advertiser card: field → code. The server checks again. */
export function validateAgent(d: Doc): Record<string, string> {
  const errors: Record<string, string> = {};
  const text = (field: string, min: number, max: number, required = false) => {
    const v = d[field];
    if (!missing(v) && typeof v !== "string") return void (errors[field] = "invalid");
    const n = ((v as string | null | undefined) ?? "").trim().length;
    if (n === 0) {
      if (required) errors[field] = "required";
    } else if (n < min) errors[field] = "too_short";
    else if (n > max) errors[field] = "too_long";
  };
  if (missing(d.type) || d.type === "") errors.type = "required";
  else if (!has(ADVERTISER_TYPES, d.type)) errors.type = "invalid";
  text("name", AGENT_LIMITS.nameMin, AGENT_LIMITS.nameMax, true);
  text("city", 1, AGENT_LIMITS.cityMax, true);
  text("bio", 1, AGENT_LIMITS.bioMax);
  if (!missing(d.phone) && !isPhone(d.phone)) errors.phone = "invalid";
  if (!missing(d.logo) && !isHttps(d.logo)) errors.logo = "invalid";
  return errors;
}

/* Proof of business: an office or a company sends its commercial registry once (contract → realEstate.business). */
/** The server's error code when the proof is missing or not accepted yet. */
export const BUSINESS_ERROR = "business-docs";
export const BUSINESS_PATH = "/real-estate/business";
export const BUSINESS_TYPES = ["office", "company"];
export const BUSINESS_STATUSES: Record<string, string> = { pending: "قيد المراجعة", verified: "مقبولة", rejected: "مرفوضة", suspended: "موقوفة" };
export const BUSINESS_LIMITS = { nameMin: 2, nameMax: 100, registryMax: 40, cityMax: 60, reasonMin: 5, reasonMax: 500 };
export const BUSINESS_ACTIONS: Record<string, { from: string[]; to: string }> = {
  submit: { from: ["none", "rejected"], to: "pending" },
  approve: { from: ["pending"], to: "verified" },
  reject: { from: ["pending"], to: "rejected" },
  suspend: { from: ["verified"], to: "suspended" },
  reinstate: { from: ["suspended"], to: "verified" },
};
const REGISTRY = /^[A-Za-z0-9\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF\s/-]*$/;
const BUSINESS_DOC = /^private-docs\/[A-Za-z0-9_-]{1,128}\/real-estate-business\/[A-Za-z0-9_-]{8,64}[.](jpg|jpeg|png|webp)$/;

/** Problems of a proof: field → code. The server checks again. */
export function validateBusiness(d: Doc): Record<string, string> {
  const pattern = (v: unknown, re: RegExp) => (missing(v) || v === "" ? "required" : typeof v === "string" && re.test(v) ? null : "invalid");
  const text = (v: unknown, min: number, max: number) => {
    if (!missing(v) && typeof v !== "string") return "invalid";
    const n = ((v as string | null | undefined) ?? "").trim().length;
    return n === 0 ? "required" : n < min ? "too_short" : n > max ? "too_long" : null;
  };
  const L = BUSINESS_LIMITS, registry = d.registryNumber;
  const problems: Record<string, string | null> = {
    type: missing(d.type) || d.type === "" ? "required" : BUSINESS_TYPES.includes(d.type as string) ? null : "invalid",
    businessName: text(d.businessName, L.nameMin, L.nameMax),
    registryNumber: text(registry, 1, L.registryMax) ?? pattern(typeof registry === "string" ? registry.trim() : registry, REGISTRY),
    phone: missing(d.phone) || d.phone === "" ? "required" : isPhone(d.phone) ? null : "invalid",
    city: text(d.city, 1, L.cityMax),
    registryDoc: pattern(d.registryDoc, BUSINESS_DOC),
    licenseDoc: missing(d.licenseDoc) ? null : pattern(d.licenseDoc, BUSINESS_DOC),
  };
  return Object.fromEntries(Object.entries(problems).filter((e): e is [string, string] => e[1] !== null));
}

/**
 * Does an advertiser of this type still have to send a proof, or wait for it? No status: none was sent.
 * [verified]: publishing needs an accepted one; sending a listing needs only a sent one.
 */
export const businessBlocks = (type: unknown, status: string | null | undefined, verified = false): boolean =>
  BUSINESS_TYPES.includes(type as string) && status !== "verified" && (verified || status !== "pending");

/** A usable point, or null. (0,0) is what a failed GPS read looks like, never a property. */
export function parseLocation(v: unknown): { lat: number; lng: number } | null {
  if (!isObj(v) || !isNum(v.lat) || !isNum(v.lng)) return null;
  if (Math.abs(v.lat) > 90 || Math.abs(v.lng) > 180 || (v.lat === 0 && v.lng === 0)) return null;
  return { lat: v.lat, lng: v.lng };
}

/** The status an owner action leads to, or null when it is not allowed from this status. */
export function ownerActionResult(action: string, status: string): string | null {
  if (!has(OWNER_ACTIONS, action)) return null;
  const a = OWNER_ACTIONS[action];
  return a.from.includes(status) ? a.to : null;
}

/** The status after the owner saved an edit; null when the listing can no longer be edited. */
export function statusAfterEdit(status: string, changed: readonly string[]): string | null {
  if (status === "removed" || !STATUSES.includes(status)) return null;
  if (changed.length === 0) return status;
  const resubmits = status === "changesRequested" || status === "rejected";
  return resubmits || changed.some((f) => REVIEW_FIELDS.includes(f)) ? "pending" : status;
}

/** Fails closed: an approved listing without an end date is not shown. */
export function isPropertyVisible(status: string, expiresAtMs: number | null, nowMs: number): boolean {
  return PUBLIC_STATUSES.includes(status) && expiresAtMs !== null && expiresAtMs > nowMs;
}

/** The status to show: the expiry job runs hourly, so a listing can be over and still marked approved. */
export function propertyStatusNow(p: Property, nowMs: number): string {
  return p.status === "approved" && !isPropertyVisible(p.status, p.expiresAt, nowMs) ? "expired" : p.status;
}

/** What its owner can do now, "edit" first. The server decides again. */
export function ownerActionsNow(p: Property, nowMs: number): string[] {
  const status = propertyStatusNow(p, nowMs);
  const over = p.expiresAt === null || p.expiresAt <= nowMs;
  const actions = Object.keys(OWNER_ACTIONS).filter(
    (a) => ownerActionResult(a, status) !== null && !(a === "resume" && over),
  );
  return statusAfterEdit(status, []) !== null ? ["edit", ...actions] : actions;
}

export type ReviewDecision = "approve" | "requestChanges" | "reject" | "remove" | "restore";

/** What a reviewer can decide about a listing now. The server decides again. */
export function reviewDecisions(p: Property): ReviewDecision[] {
  switch (p.status) {
    case "pending": return ["approve", "requestChanges", "reject", "remove"];
    case "changesRequested":
    case "rejected": return ["approve", "remove"];
    case "approved":
    case "paused":
    case "expired": return ["remove"];
    case "removed": return p.removedBy === "staff" ? ["restore"] : [];
    default: return [];
  }
}

/** What is missing before a decision can be sent, in words for the reviewer; null when complete. */
export function reviewProblem(decision: ReviewDecision, reasonCode: string, note: string): string | null {
  if (decision === "requestChanges") return note.trim() ? null : "اكتب التعديل المطلوب";
  if (decision !== "reject" && decision !== "remove") return null;
  if (!reasonCode) return "اختر السبب";
  return reasonCode === "other" && note.trim().length < 3 ? "اكتب السبب" : null;
}

/** Belongs in "my listings": everything but what the owner deleted. */
export const isListedForOwner = (p: Property) => p.status !== "removed" || p.removedBy === "staff";

export const isFeatured = (p: Property, nowMs: number) => p.featuredUntil !== null && p.featuredUntil > nowMs;

/** The public point when the owner hides the exact one: two decimals, about 1 km. */
export function approximateLocation(lat: number, lng: number): { lat: number; lng: number } {
  const r = (v: number) => Math.round(v * 100) / 100;
  return { lat: r(lat), lng: r(lng) };
}

/** Last part of the chat id. No underscore: the chat rules split the id on it. */
export const propertyChatSuffix = (listingId: string) => `re-${listingId}`;
export function propertyIdOfChatSuffix(suffix: string): string | null {
  return suffix.startsWith("re-") && suffix.length > 3 ? suffix.slice(3) : null;
}

/** The same thread the app opens: sorted uids, then the property. The rules accept no other id. */
export const propertyChatId = (a: string, b: string, listingId: string) => `${[a, b].sort().join("_")}_${propertyChatSuffix(listingId)}`;

/** Where staff handle a report about a property or an advertiser card; null for other reports. */
export function reportedPropertyPath(r: { targetType?: unknown; propertyId?: unknown; targetUserId?: unknown }, reportId?: string | null): string | null {
  if (r.targetType !== REPORT_TARGET) return null;
  const path = str(r.propertyId) ? propertyPath(str(r.propertyId)) : str(r.targetUserId) ? agentPath(str(r.targetUserId)) : null;
  return path && (reportId ? `${path}?report=${encodeURIComponent(reportId)}` : path);
}

/** A chat's listing: a property, or a car. */
export function chatListingPath(listingId: string): string {
  const id = propertyIdOfChatSuffix(listingId);
  return id === null ? `/listings/${listingId}` : propertyPath(id);
}

export const propertyPath = (id: string) => `/real-estate/${encodeURIComponent(id)}`;
export const agentPath = (uid: string) => `/real-estate/advertiser/${encodeURIComponent(uid)}`;
/** Kept out of /real-estate/: Android opens those addresses in the app, which must not sell anything. */
export const promotePath = (id: string) => `/promote-property/${encodeURIComponent(id)}`;

/** A phone number as wa.me wants it: country code first, digits only. */
export function whatsappDigits(raw: string | null, dialCode = "218"): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^0-9]/g, "");
  if (raw.startsWith("+") || digits.startsWith(dialCode)) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  return dialCode + (digits.startsWith("0") ? digits.slice(1) : digits);
}

export interface Property {
  id: string;
  ownerId: string;
  status: string;
  propertyType: string;
  typeLabel: string;
  purpose: string;
  purposeLabel: string;
  rentPeriod: string | null;
  periodLabel: string | null;
  title: string;
  description: string;
  price: number;
  currency: string;
  countryCode: string;
  area: number;
  city: string;
  district: string;
  rooms: number | null;
  bathrooms: number | null;
  floor: number | null;
  advertiserType: string;
  amenities: string[];
  images: string[];
  video: { url: string; durationSec: number; sizeBytes: number } | null;
  location: { lat: number; lng: number } | null;
  locationApproximate: boolean;
  contactPhone: string | null;
  /** Milliseconds. */
  expiresAt: number | null;
  createdAt: number | null;
  publishedAt: number | null;
  /** Why a reviewer sent it back, refused it or removed it. */
  reviewReason: string | null;
  /** "owner", "staff" or "account", once removed. */
  removedBy: string | null;
  /** Grows with every edit. A reviewer sends back the one they read. */
  revision: number;
  /** Set only while the listing is public; featuredWaiting when days are left for when it is public again. */
  featuredUntil: number | null;
  featuredWaiting: boolean;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const int = (v: unknown) => (Number.isInteger(v) ? (v as number) : null);
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const label = (o: Record<string, string>, k: unknown) => (has(o, k) ? o[k as string] : null);
const reviewText = (review: unknown) =>
  isObj(review) ? [str(review.reason), str(review.note)].filter(Boolean).join("\n") || null : null;
function parseVideo(v: unknown): Property["video"] {
  return isObj(v) && str(v.url) && isNum(v.durationSec) && isNum(v.sizeBytes)
    ? { url: str(v.url), durationSec: v.durationSec, sizeBytes: v.sizeBytes }
    : null;
}
function millis(v: unknown): number | null {
  if (isNum(v)) return v;
  if (!isObj(v)) return null;
  if (typeof v.toMillis === "function") return v.toMillis();
  return isNum(v.seconds) ? v.seconds * 1000 : null;
}

/** Reads any stored document. A broken or newer value falls back; it never throws. */
export function parseProperty(id: string, d: Doc): Property {
  return {
    id,
    ownerId: str(d.ownerId),
    status: str(d.status) || "pending",
    propertyType: str(d.propertyType),
    typeLabel: label(PROPERTY_TYPES, d.propertyType) ?? "عقار",
    purpose: str(d.purpose),
    purposeLabel: label(PURPOSES, d.purpose) ?? "",
    rentPeriod: str(d.rentPeriod) || null,
    periodLabel: label(RENT_PERIODS, d.rentPeriod),
    title: str(d.title),
    description: str(d.description),
    price: isNum(d.price) ? d.price : 0,
    currency: str(d.currency) || "LYD",
    countryCode: str(d.countryCode) || "LY",
    area: isNum(d.area) ? d.area : 0,
    city: str(d.city),
    district: str(d.district),
    rooms: int(d.rooms),
    bathrooms: int(d.bathrooms),
    floor: int(d.floor),
    advertiserType: str(d.advertiserType),
    amenities: strings(d.amenities),
    images: strings(d.images),
    video: parseVideo(d.video),
    location: parseLocation(d.location),
    locationApproximate: d.locationPrecision === "approximate",
    contactPhone: str(d.contactPhone) || null,
    expiresAt: millis(d.expiresAt),
    createdAt: millis(d.createdAt),
    publishedAt: millis(d.publishedAt),
    reviewReason: reviewText(d.review),
    removedBy: str(d.removedBy) || null,
    revision: int(d.revision) ?? 0,
    featuredUntil: millis(d.featuredUntil),
    featuredWaiting: isNum(d.featuredLeftMs) && d.featuredLeftMs > 0,
  };
}

/** What an advertiser says about themselves. A card hidden by staff may have no name. */
export interface PropertyAgent {
  uid: string;
  type: string;
  typeLabel: string | null;
  name: string;
  city: string;
  bio: string | null;
  phone: string | null;
  logo: string | null;
  staffHidden: boolean;
  hiddenReason: string | null;
}

/** One document of real_estate_business: read by its owner and by reviewers, written only by the server. */
export interface PropertyBusiness {
  uid: string;
  type: string;
  typeLabel: string;
  name: string;
  registryNumber: string;
  phone: string;
  city: string;
  status: string;
  /** Goes up with every send: a decision is about the version that was read. */
  revision: number;
  registryDoc: string | null;
  licenseDoc: string | null;
  reason: string | null;
  submittedAt: number | null;
}
export function parseBusiness(uid: string, d: Doc): PropertyBusiness {
  const at = d.submittedAt as { toMillis?: () => number } | null | undefined;
  return {
    uid,
    type: str(d.type),
    typeLabel: label(ADVERTISER_TYPES, d.type) ?? "",
    name: str(d.businessName),
    registryNumber: str(d.registryNumber),
    phone: str(d.phone),
    city: str(d.city),
    status: str(d.status) || "pending",
    revision: isNum(d.revision) ? d.revision : 0,
    registryDoc: str(d.registryDoc) || null,
    licenseDoc: str(d.licenseDoc) || null,
    reason: str(d.reason) || null,
    submittedAt: typeof at?.toMillis === "function" ? at.toMillis() : null,
  };
}

export function parseAgent(uid: string, d: Doc): PropertyAgent {
  return {
    uid,
    type: str(d.type),
    typeLabel: label(ADVERTISER_TYPES, d.type),
    name: str(d.name).trim(),
    city: str(d.city),
    bio: str(d.bio).trim() || null,
    phone: str(d.phone) || null,
    logo: isHttps(d.logo) ? str(d.logo) : null,
    staffHidden: d.staffHidden === true,
    hiddenReason: reviewText(d.review),
  };
}
