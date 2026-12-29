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
export const REVIEW_FIELDS = ["title", "price", "images", "video", "propertyType", "purpose", "rentPeriod"];
export const QUOTA_DEFAULT = 40;
export const LIFETIME_DAYS = 60;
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
  if (!missing(d.contactPhone) && !(typeof d.contactPhone === "string" && /^\+?[0-9]{6,15}$/.test(d.contactPhone)))
    errors.contactPhone = "invalid";
  return errors;
}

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
  videoUrl: string | null;
  location: { lat: number; lng: number } | null;
  locationApproximate: boolean;
  contactPhone: string | null;
  /** Milliseconds. */
  expiresAt: number | null;
  createdAt: number | null;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const int = (v: unknown) => (Number.isInteger(v) ? (v as number) : null);
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const label = (o: Record<string, string>, k: unknown) => (has(o, k) ? o[k as string] : null);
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
    videoUrl: isObj(d.video) ? str(d.video.url) || null : null,
    location: parseLocation(d.location),
    locationApproximate: d.locationPrecision === "approximate",
    contactPhone: str(d.contactPhone) || null,
    expiresAt: millis(d.expiresAt),
    createdAt: millis(d.createdAt),
  };
}
