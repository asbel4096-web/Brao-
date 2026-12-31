/**
 * Electronics: options, limits, models, validation and lifecycle. Pure code, no Firebase.
 *
 * ONE FILE IN TWO PLACES: functions/src/electronics/core.ts (app repository) and lib/electronics/core.ts
 * (website) are identical; change both together. The app mirrors it in lib/features/electronics/domain.
 * All three run the cases of contracts/bratsho_contracts.json → electronics.
 */
export const CONDITIONS = ["new", "used"];
export const WARRANTY_TYPES = ["none", "store", "agent"];
export const SELLER_TYPES = ["individual", "store"];
export const FIELD_TYPES = ["select", "multi", "number", "text", "bool"];

export const STATUSES = ["pending", "approved", "changesRequested", "rejected", "paused", "expired", "sold", "removed"];
export const PUBLIC_STATUSES = ["approved"];
export const QUOTA_STATUSES = ["pending", "approved", "paused", "changesRequested"];
export const QUOTA_DEFAULTS = { individual: 40, store: 200 };
export const LIFETIME_DAYS = 60;
/** `targetType` in the shared `reports` collection. */
export const REPORT_TARGETS = { listing: "electronics", store: "electronics_store" };

/** Changing one of these sends the listing back to review. */
export const REVIEW_FIELDS = [
  "title", "description", "images", "categoryId", "subcategoryId", "brandId", "brandText", "model", "condition",
  "warranty", "hasInvoice", "specs", "district", "imei", "serial", "invoicePaths",
];
/** Changing one of these drops the "verified invoice" badge: it may be another device now. */
export const INVOICE_FIELDS = [
  "categoryId", "subcategoryId", "brandId", "brandText", "model", "condition", "specs", "images", "imei", "serial", "invoicePaths",
];

export const OWNER_ACTIONS: Record<string, { from: string[]; to: string }> = {
  pause: { from: ["approved"], to: "paused" },
  resume: { from: ["paused"], to: "approved" },
  renew: { from: ["approved", "paused", "expired"], to: "approved" },
  sold: { from: ["approved", "paused"], to: "sold" },
  delete: { from: ["pending", "approved", "changesRequested", "rejected", "paused", "expired", "sold"], to: "removed" },
};

export const LIMITS = {
  titleMin: 5,
  titleMax: 100,
  descriptionMin: 10,
  descriptionMax: 3000,
  brandTextMax: 40,
  modelMax: 60,
  priceMax: 1000000,
  districtMax: 60,
  maxImages: 10,
  warrantyMonthsMax: 60,
  serialMax: 40,
  maxInvoices: 3,
  specTextMax: 80,
  searchTokensMax: 30,
};
export const CATEGORY_LIMITS = { fields: 25, options: 60, subcategories: 40, checklist: 12 };

export const STORE_STATUSES = ["pending", "approved", "rejected", "suspended"];
/** What a store is known by. A shown store keeps the old ones until a reviewer accepts the new. */
export const STORE_RECHECK_FIELDS = ["name", "logo", "cover"];
export const STORE_LIMITS = { nameMin: 2, nameMax: 60, bioMax: 500, addressMax: 120, hoursMax: 120 };
/** The request for the verified badge. It exists once the owner has sent documents. */
export const VERIFICATION_STATUSES = ["pending", "verified", "rejected", "suspended"];
export const VERIFICATION_LIMITS = { documents: 5, noteMax: 500 };
/** Names of a store link one store may take. Old ones keep leading to it, so a printed code never breaks. */
export const STORE_SLUGS_MAX = 3;

/** What a page reports to recordElectronicsEvent → its counter. Shown numbers and favorites are counted by the server. */
export const LISTING_EVENTS: Record<string, string> = { view: "views", whatsapp: "whatsapps", chat: "chats" };
export const STORE_EVENTS: Record<string, string> = { view: "storeViews", whatsapp: "whatsapps", call: "phones" };
/** Every counter in electronicsStats. */
export const STATS_FIELDS = ["views", "storeViews", "favorites", "phones", "whatsapps", "chats"];

/** The app's city list, in its order (lib/core/geo/regions/ly.dart). Listings store the name. */
export const CITIES = [
  "طرابلس", "بنغازي", "مصراتة", "الزاوية", "زليتن", "سبها", "الخمس", "سرت", "البيضاء", "درنة",
  "طبرق", "أجدابيا", "غريان", "صبراتة", "صرمان", "ترهونة", "الجفارة", "بني وليد", "الكفرة", "نالوت",
  "يفرن", "غات", "أوباري", "مرزق", "هون", "ودان", "سوكنة", "المرج", "شحات", "القيقب",
  "رأس لانوف", "البريقة", "راس اجدير", "زوارة", "العجيلات", "جنزور", "تاجوراء", "عين زارة", "قصر بن غشير", "السواني",
  "ورشفانة", "مسلاتة", "سلوق", "توكرة", "قمينس", "القلعة", "الأصابعة", "الرياينة", "مزدة", "العربان",
  "الجميل", "رقدالين", "الماية",
];

export type Doc = Record<string, unknown>;
export type Errors = Record<string, string>;

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isObj = (v: unknown): v is Doc => typeof v === "object" && v !== null && !Array.isArray(v);
const missing = (v: unknown) => v === undefined || v === null;
/** Not filled in: also an empty text or list. */
const blank = (v: unknown) => missing(v) || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && v.length === 0);
const isHttps = (v: unknown) => typeof v === "string" && /^https:\/\/[^\s/]+\/\S+$/.test(v) && v.length <= 2000;
const isPhone = (v: unknown) => typeof v === "string" && /^\+?[0-9]{6,15}$/.test(v);
const isTime = (v: unknown) => typeof v === "string" && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v);

const str = (v: unknown) => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown) => str(v) || null;
const numOrNull = (v: unknown) => (isNum(v) ? v : null);
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const objects = (v: unknown) => (Array.isArray(v) ? v.filter(isObj) : []);
function millis(v: unknown): number | null {
  if (isNum(v)) return v;
  if (!isObj(v)) return null;
  if (typeof v.toMillis === "function") return v.toMillis();
  return isNum(v.seconds) ? v.seconds * 1000 : null;
}

// ─── Text ───────────────────────────────────────────────────────────────────

/** Arabic (٠–٩), Persian (۰–۹) and full-width digits as 0–9. */
export const latinDigits = (s: string) =>
  s.replace(/[\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]/g, (c) => String(c.charCodeAt(0) & 15));

/** Fifteen digits with a right check digit (Luhn), typed with any digits, spaces, dashes, dots or slashes. */
export function isImei(v: unknown): boolean {
  return typeof v === "string" && isImeiDigits(compactId(v));
}
function isImeiDigits(d: string): boolean {
  if (!/^[0-9]{15}$/.test(d) || /^0+$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    const n = Number(d[i]) * (i % 2 ? 2 : 1);
    sum += n > 9 ? n - 9 : n;
  }
  return sum % 10 === 0;
}
/** An IMEI as it is stored: 0–9 only when it was typed with separators. */
export const compactId = (s: string) => visible(latinDigits(s)).replace(/[\s\p{Pd}\u2212._/]/gu, "");
/** Without the characters nobody sees: direction marks, zero-width joiners, tatweel. */
const visible = (s: string) => s.replace(/[\p{Cf}\u0640]/gu, "");

/** Libyan mobile numbers, with or without the country code. No look-behind: older Safari cannot read it. */
const PHONES = /(^|[^0-9])(?:(?:00|\+)?218[\s\p{Pd}.]{0,3}|0)9[1-6](?:[\s\p{Pd}.]{0,3}[0-9]){7}(?![0-9])/gu;

/**
 * An IMEI, or the device's own [serial], inside a public text; null when there is none. Only whole groups
 * of digits that add up to fifteen count, and phone numbers are left out first.
 */
export function leakedId(text: string, serial?: string | null): "contains_imei" | "contains_serial" | null {
  const plain = visible(latinDigits(text)).replace(PHONES, "$1|");
  for (const run of plain.match(/[0-9]+(?:[\s\p{Pd}\u2212._/]{1,8}[0-9]+)*/gu) ?? []) {
    const groups = run.match(/[0-9]+/g) ?? [];
    for (let i = 0; i < groups.length; i++) {
      let digits = "";
      for (let j = i; j < groups.length && digits.length < 15; j++) digits += groups[j];
      if (isImeiDigits(digits)) return "contains_imei";
    }
  }
  const key = (s: string) => latinDigits(s).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const wanted = key(serial ?? "");
  return wanted.length >= 6 && key(text).includes(wanted) ? "contains_serial" : null;
}

/** Is this phone number in the text, in any form: with or without the country code, spaces or signs? */
export function containsPhone(text: string, phone: string): boolean {
  const digits = latinDigits(phone).replace(/[^0-9]/g, "").slice(-9);
  return digits.length >= 6 && latinDigits(text).replace(/[^\p{L}0-9]|\u0640/gu, "").includes(digits);
}

/** For comparing and searching: lower case, 0–9, one form of alef, taa and yaa, no diacritics, single spaces. */
export const normalizeText = (s: string) =>
  latinDigits(s.toLowerCase())
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Words stored for search, most telling part first (brand, model, title). No single letters, no phone numbers. */
export const searchTokens = (parts: readonly string[]) =>
  [...new Set(parts.flatMap((p) => normalizeText(p).split(" ")).filter((w) => w.length >= 2 && !/^[0-9]{9,}$/.test(w)))].slice(0, LIMITS.searchTokensMax);

/** The word the server looks up: the longest one, the first of equals. The rest is matched on the device. */
export const queryToken = (text: string): string | null =>
  searchTokens([text]).reduce<string | null>((best, w) => (best === null || w.length > best.length ? w : best), null);

const RESERVED_NAMES = ["official", "admin", "administrator", "support", "help", "moderator", "staff"];
const RESERVED_ARABIC = ["الاداره", "الدعم", "الدعم الفني", "الرسمي"];

/** A store name that reads as the platform itself. */
export function isReservedName(name: string): boolean {
  const latin = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const words = normalizeText(name);
  return (
    /bratsh?o|brasho/.test(latin) || RESERVED_NAMES.includes(latin) ||
    /براتشو|برادشو/.test(words.replace(/ /g, "")) || RESERVED_ARABIC.includes(words)
  );
}
/** A store link name. Nothing in it may read as the platform or its staff: the link is printed and shared. */
export function isStoreSlug(v: unknown): boolean {
  if (typeof v !== "string" || !/^[a-z0-9-]{3,30}$/.test(v)) return false;
  const plain = v.replace(/-/g, "");
  return plain !== "" && !/brat?sh?o/.test(plain) && ![plain, ...v.split("-")].some((w) => RESERVED_NAMES.includes(w));
}

// ─── Categories and brands ──────────────────────────────────────────────────

export interface FieldOption { id: string; ar: string; en: string; active: boolean }
export interface CategoryField {
  key: string;
  type: string;
  labelAr: string;
  labelEn: string;
  required: boolean;
  /** Asked for used items only. */
  usedOnly: boolean;
  options: FieldOption[];
  min: number | null;
  max: number | null;
  unit: string | null;
  filterable: boolean;
  onCard: boolean;
  /** Part of the price statistics key. */
  priceKey: boolean;
  active: boolean;
}
export interface Category {
  id: string;
  nameAr: string;
  nameEn: string;
  icon: string;
  order: number;
  active: boolean;
  version: number;
  subcategories: { id: string; nameAr: string; nameEn: string; active: boolean }[];
  fields: CategoryField[];
  checklist: { id: string; textAr: string; textEn: string }[];
}
export interface Brand {
  id: string;
  nameAr: string;
  nameEn: string;
  logo: string | null;
  categoryIds: string[];
  order: number;
  active: boolean;
}

/** Reads any stored category. A field of a type this version does not know is left out; it never throws. */
export function parseCategory(id: string, raw: unknown): Category {
  const d = isObj(raw) ? raw : {};
  return {
    id,
    nameAr: str(d.nameAr) || id,
    nameEn: str(d.nameEn) || str(d.nameAr) || id,
    icon: str(d.icon),
    order: numOrNull(d.order) ?? 0,
    active: d.active !== false,
    version: numOrNull(d.version) ?? 1,
    subcategories: objects(d.subcategories).filter((s) => str(s.id)).map((s) => ({
      id: str(s.id),
      nameAr: str(s.nameAr) || str(s.id),
      nameEn: str(s.nameEn) || str(s.nameAr) || str(s.id),
      active: s.active !== false,
    })),
    fields: objects(d.fields).filter((f) => str(f.key) && FIELD_TYPES.includes(str(f.type))).map((f) => ({
      key: str(f.key),
      type: str(f.type),
      labelAr: str(f.labelAr) || str(f.key),
      labelEn: str(f.labelEn) || str(f.labelAr) || str(f.key),
      required: f.required === true,
      usedOnly: f.usedOnly === true,
      options: objects(f.options).filter((o) => str(o.id)).map((o) => ({
        id: str(o.id),
        ar: str(o.ar) || str(o.id),
        en: str(o.en) || str(o.ar) || str(o.id),
        active: o.active !== false,
      })),
      min: numOrNull(f.min),
      max: numOrNull(f.max),
      unit: strOrNull(f.unit),
      filterable: f.filterable === true,
      onCard: f.onCard === true,
      priceKey: f.priceKey === true,
      active: f.active !== false,
    })),
    checklist: objects(d.checklist).filter((c) => str(c.textAr)).map((c) => ({
      id: str(c.id),
      textAr: str(c.textAr),
      textEn: str(c.textEn) || str(c.textAr),
    })),
  };
}

export function parseBrand(id: string, raw: unknown): Brand {
  const d = isObj(raw) ? raw : {};
  return {
    id,
    nameAr: str(d.nameAr) || str(d.nameEn) || id,
    nameEn: str(d.nameEn) || str(d.nameAr) || id,
    logo: strOrNull(d.logo),
    categoryIds: strings(d.categoryIds),
    order: numOrNull(d.order) ?? 0,
    active: d.active !== false,
  };
}

// ─── Validation ─────────────────────────────────────────────────────────────

export interface ListingContext {
  /** The documents that categoryId and brandId point to; null when they do not exist. */
  category: Category | null;
  brand: Brand | null;
  /** The listing before the edit, with its private fields; absent for a new one. */
  stored?: Doc | null;
}

/** Equal for the owner: text without outer spaces, and "not filled in" in any form. */
function same(a: unknown, b: unknown): boolean {
  if (blank(a) || blank(b)) return blank(a) && blank(b);
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => x === b[i]);
  return typeof a === "string" && typeof b === "string" ? a.trim() === b.trim() : a === b;
}

function textError(v: unknown, min: number, max: number, required: boolean): string | null {
  if (!missing(v) && typeof v !== "string") return "invalid";
  const n = ((v as string | null | undefined) ?? "").trim().length;
  if (n === 0) return required ? "required" : null;
  return n < min ? "too_short" : n > max ? "too_long" : null;
}
function imagesError(v: unknown): string | null {
  if (blank(v)) return "required";
  if (!Array.isArray(v)) return "invalid";
  return v.length > LIMITS.maxImages ? "too_many" : v.every(isHttps) ? null : "invalid";
}
function warrantyError(v: unknown): string | null {
  if (missing(v)) return "required";
  if (!isObj(v) || !WARRANTY_TYPES.includes(v.type as string)) return "invalid";
  if (v.type === "none") return missing(v.months) ? null : "invalid";
  if (missing(v.months)) return "required";
  if (!Number.isInteger(v.months)) return "invalid";
  const m = v.months as number;
  return m < 1 || m > LIMITS.warrantyMonthsMax ? "out_of_range" : null;
}
function contactError(v: unknown): string | null {
  if (missing(v)) return null;
  if (!isObj(v) || ![v.phone, v.whatsapp].every((x) => missing(x) || typeof x === "boolean")) return "invalid";
  if (missing(v.from) && missing(v.to)) return null;
  return isTime(v.from) && isTime(v.to) && v.from !== v.to ? null : "invalid";
}

/** The problem of one dynamic value. [old] is its stored value while category and condition stay the same. */
function specError(f: CategoryField, v: unknown, old: unknown): string | null {
  if (blank(v)) return f.required ? "required" : null;
  switch (f.type) {
    case "bool": return typeof v === "boolean" ? null : "invalid";
    case "text": return textError(v, 1, LIMITS.specTextMax, false);
    case "number":
      if (!isNum(v)) return "invalid";
      return (f.min !== null && v < f.min) || (f.max !== null && v > f.max) ? "out_of_range" : null;
    case "select": return f.options.some((o) => o.active && o.id === v) ? null : "invalid";
    default: {
      // An option turned off later stays valid in the listing that already has it.
      const kept = Array.isArray(old) ? old : [];
      const known = (x: unknown) => f.options.some((o) => o.id === x && (o.active || kept.includes(x)));
      return Array.isArray(v) && new Set(v).size === v.length && v.every(known) ? null : "invalid";
    }
  }
}

/** Problems of a listing form, private fields included: field → code. Empty = valid. See the contract. */
export function validateListing(d: Doc, ctx: ListingContext): Errors {
  const errors: Errors = {};
  const put = (field: string, code: string | null) => {
    if (code && !has(errors, field)) errors[field] = code;
  };
  const { category, brand } = ctx;
  const stored = ctx.stored ?? null;
  const sameCategory = stored !== null && same(stored.categoryId, d.categoryId);
  const sameKind = sameCategory && same(stored.condition, d.condition);
  const unchanged = (field: string) => sameCategory && same(stored[field], d[field]);

  put("title", textError(d.title, LIMITS.titleMin, LIMITS.titleMax, true));
  put("description", textError(d.description, LIMITS.descriptionMin, LIMITS.descriptionMax, true));
  put("model", textError(d.model, 1, LIMITS.modelMax, false));
  put("district", textError(d.district, 1, LIMITS.districtMax, false));

  const known = category !== null && category.id === d.categoryId && (category.active || sameCategory);
  if (blank(d.categoryId)) put("categoryId", "required");
  else if (!known) put("categoryId", "invalid");

  if (known && !unchanged("subcategoryId")) {
    const subs = category.subcategories.filter((s) => s.active);
    if (blank(d.subcategoryId)) put("subcategoryId", subs.length ? "required" : null);
    else if (!subs.length) put("subcategoryId", "not_applicable");
    else if (!subs.some((s) => s.id === d.subcategoryId)) put("subcategoryId", "invalid");
  }

  if (blank(d.brandId)) put("brandId", "required");
  else if (d.brandId === "other") put("brandText", textError(d.brandText, 1, LIMITS.brandTextMax, true));
  else {
    if (!blank(d.brandText)) put("brandText", "not_applicable");
    const usable = brand !== null && brand.id === d.brandId && brand.active && (!known || brand.categoryIds.includes(category.id));
    // Exactly the stored id: it is saved as it was sent.
    if (!usable && !(sameCategory && stored.brandId === d.brandId)) put("brandId", "invalid");
  }

  if (blank(d.condition)) put("condition", "required");
  else if (!CONDITIONS.includes(d.condition as string)) put("condition", "invalid");

  if (missing(d.price)) put("price", "required");
  else if (!isNum(d.price)) put("price", "invalid");
  else if (d.price <= 0 || d.price > LIMITS.priceMax) put("price", "out_of_range");
  else if (Math.round(d.price * 100) / 100 !== d.price) put("price", "invalid");

  for (const f of ["negotiable", "acceptsTradeIn", "hasInvoice"]) if (!missing(d[f]) && typeof d[f] !== "boolean") put(f, "invalid");
  put("warranty", warrantyError(d.warranty));
  put("images", imagesError(d.images));
  if (blank(d.city)) put("city", "required");
  else if (!CITIES.includes(d.city as string)) put("city", "invalid");

  put("contact", contactError(d.contact));
  const contact = isObj(d.contact) ? d.contact : {};
  if (!blank(d.contactPhone)) put("contactPhone", isPhone(d.contactPhone) ? null : "invalid");
  else if (contact.phone === true || contact.whatsapp === true) put("contactPhone", "required");

  if (!blank(d.imei)) put("imei", isImei(d.imei) ? null : "invalid");
  put("serial", textError(d.serial, 1, LIMITS.serialMax, false));
  if (!blank(d.invoicePaths)) {
    const p = d.invoicePaths;
    if (!Array.isArray(p) || !p.every((x) => str(x))) put("invoicePaths", "invalid");
    else if (p.length > LIMITS.maxInvoices) put("invoicePaths", "too_many");
  }

  const specs = isObj(d.specs) ? d.specs : {};
  if (!missing(d.specs) && !isObj(d.specs)) put("specs", "invalid");
  else if (known && CONDITIONS.includes(d.condition as string)) {
    const before = sameKind && isObj(stored.specs) ? stored.specs : null;
    const fields = category.fields.filter((f) => f.active && !(f.usedOnly && d.condition === "new"));
    const kept = (key: string) => before !== null && same(own(before, key), own(specs, key));
    for (const f of fields) if (!kept(f.key)) put(`specs.${f.key}`, specError(f, own(specs, f.key), before && own(before, f.key)));
    for (const key of Object.keys(specs)) {
      if (!blank(specs[key]) && !kept(key) && !fields.some((f) => f.key === key)) put(`specs.${key}`, "not_applicable");
    }
  }

  // Everyone reads these: no IMEI, and not this device's serial number, also when the edit clears it.
  // Nor the seller's number while both ways to show it are off; the number before the edit counts too.
  const hidden = contact.phone === true || contact.whatsapp === true ? [] : [str(d.contactPhone), str(stored?.contactPhone)];
  const scan = (field: string, v: unknown) => {
    const text = typeof v === "number" ? String(v) : str(v).trim();
    // What is refused already is not read again: it may be huge.
    if (has(errors, field) || text.length > LIMITS.descriptionMax) return;
    put(field, leakedId(text, strOrNull(d.serial)) ?? leakedId(text, strOrNull(stored?.serial)));
    if (hidden.some((phone) => containsPhone(text, phone))) put(field, "contains_phone");
  };
  for (const f of ["title", "description", "model", "brandText", "district"]) scan(f, d[f]);
  for (const [key, v] of Object.entries(specs)) scan(`specs.${key}`, v);
  return errors;
}
const own = (o: Doc, k: string) => (has(o, k) ? o[k] : undefined);

/** Problems of a store form: field → code. The server checks again. */
export function validateStore(d: Doc): Errors {
  const errors: Errors = {};
  const put = (field: string, code: string | null) => {
    if (code && !has(errors, field)) errors[field] = code;
  };
  put("name", textError(d.name, STORE_LIMITS.nameMin, STORE_LIMITS.nameMax, true));
  put("bio", textError(d.bio, 1, STORE_LIMITS.bioMax, false));
  put("address", textError(d.address, 1, STORE_LIMITS.addressMax, false));
  put("hours", textError(d.hours, 1, STORE_LIMITS.hoursMax, false));
  if (!has(errors, "name") && isReservedName(str(d.name))) put("name", "reserved");
  if (blank(d.city)) put("city", "required");
  else if (!CITIES.includes(d.city as string)) put("city", "invalid");
  for (const f of ["phone", "whatsapp"]) if (!blank(d[f])) put(f, !isPhone(d[f]) ? "invalid" : isImei(d[f]) ? "contains_imei" : null);
  for (const f of ["logo", "cover"]) if (!blank(d[f]) && !isHttps(d[f])) put(f, "invalid");
  for (const f of ["name", "bio", "address", "hours"]) if (!has(errors, f)) put(f, leakedId(str(d[f]).trim()));
  return errors;
}

// ─── Listing ────────────────────────────────────────────────────────────────

export interface Listing {
  id: string;
  ownerId: string;
  status: string;
  title: string;
  description: string;
  categoryId: string;
  subcategoryId: string | null;
  brandId: string;
  brandName: string;
  brandText: string | null;
  model: string | null;
  condition: string;
  price: number;
  currency: string;
  countryCode: string;
  negotiable: boolean;
  acceptsTradeIn: boolean;
  warranty: { type: string; months: number | null };
  hasInvoice: boolean;
  invoiceVerified: boolean;
  /** The platform keeps an IMEI or serial number for it. The number itself is never public. */
  hasDeviceId: boolean;
  specs: Doc;
  images: string[];
  city: string;
  district: string | null;
  contact: { phone: boolean; whatsapp: boolean; from: string | null; to: string | null };
  sellerType: string;
  storeId: string | null;
  storeName: string | null;
  storeVerified: boolean;
  /** Milliseconds. */
  createdAt: number | null;
  publishedAt: number | null;
  expiresAt: number | null;
  soldAt: number | null;
  /** Why a reviewer sent it back, refused it or removed it. */
  reviewReason: string | null;
  /** "owner", "staff" or "account", once removed. */
  removedBy: string | null;
  /** Grows with every edit. A reviewer sends back the one they read. */
  revision: number;
  /** Paid places; set only while the listing is public. */
  featuredUntil: number | null;
  pinnedUntil: number | null;
  urgentUntil: number | null;
  vipUntil: number | null;
  /** A price for one day. `price` stays what it was. */
  flashPrice: number | null;
  flashUntil: number | null;
  /** Set only while an auction runs. */
  auctionId: string | null;
  auctionEndsAt: number | null;
}

const reviewText = (r: unknown) => (isObj(r) ? [str(r.reason), str(r.note)].filter(Boolean).join("\n") || null : null);

/** Reads any stored listing. A broken or newer value falls back; it never throws. */
export function parseListing(id: string, raw: unknown): Listing {
  const d = isObj(raw) ? raw : {};
  const w = isObj(d.warranty) ? d.warranty : {};
  const c = isObj(d.contact) ? d.contact : {};
  const warrantyType = WARRANTY_TYPES.includes(str(w.type)) ? str(w.type) : "none";
  return {
    id,
    ownerId: str(d.ownerId),
    status: str(d.status) || "pending",
    title: str(d.title),
    description: str(d.description),
    categoryId: str(d.categoryId),
    subcategoryId: strOrNull(d.subcategoryId),
    brandId: str(d.brandId) || "other",
    brandName: str(d.brandName) || str(d.brandText),
    brandText: strOrNull(d.brandText),
    model: strOrNull(d.model),
    condition: str(d.condition),
    price: numOrNull(d.price) ?? 0,
    currency: str(d.currency) || "LYD",
    countryCode: str(d.countryCode) || "LY",
    negotiable: d.negotiable === true,
    acceptsTradeIn: d.acceptsTradeIn === true,
    warranty: { type: warrantyType, months: warrantyType === "none" ? null : numOrNull(w.months) },
    hasInvoice: d.hasInvoice === true,
    invoiceVerified: d.invoiceVerified === true,
    hasDeviceId: d.hasDeviceId === true,
    specs: isObj(d.specs) ? d.specs : {},
    images: strings(d.images),
    city: str(d.city),
    district: strOrNull(d.district),
    contact: { phone: c.phone === true, whatsapp: c.whatsapp === true, from: strOrNull(c.from), to: strOrNull(c.to) },
    sellerType: str(d.sellerType) === "store" ? "store" : "individual",
    storeId: strOrNull(d.storeId),
    storeName: strOrNull(d.storeName),
    storeVerified: d.storeVerified === true,
    createdAt: millis(d.createdAt),
    publishedAt: millis(d.publishedAt),
    expiresAt: millis(d.expiresAt),
    soldAt: millis(d.soldAt),
    reviewReason: reviewText(d.review),
    removedBy: strOrNull(d.removedBy),
    revision: numOrNull(d.revision) ?? 0,
    featuredUntil: millis(d.featuredUntil),
    pinnedUntil: millis(d.pinnedUntil),
    urgentUntil: millis(d.urgentUntil),
    vipUntil: millis(d.vipUntil),
    flashPrice: numOrNull(d.flashPrice),
    flashUntil: millis(d.flashUntil),
    auctionId: strOrNull(d.auctionId),
    auctionEndsAt: millis(d.auctionEndsAt),
  };
}

/** The store itself stands behind the warranty: only a verified store may show this badge. */
export const hasStoreWarranty = (l: Listing) => l.storeVerified && l.warranty.type === "store";

/** The dynamic values to show, in the category's order. Unknown fields and options are left out. */
export function specRows(category: Category, specs: Doc, lang: "ar" | "en"): { key: string; label: string; value: string; onCard: boolean }[] {
  const rows = [];
  for (const f of category.fields) {
    const v = own(specs, f.key);
    if (blank(v)) continue;
    const name = (id: unknown) => f.options.find((o) => o.id === id)?.[lang] ?? "";
    let value = "";
    if (f.type === "select") value = name(v);
    else if (f.type === "multi") value = strings(v).map(name).filter(Boolean).join(lang === "ar" ? "، " : ", ");
    else if (f.type === "bool") value = typeof v !== "boolean" ? "" : lang === "ar" ? (v ? "نعم" : "لا") : v ? "Yes" : "No";
    else if (f.type === "text") value = str(v).trim();
    else if (isNum(v)) value = f.unit ? `${v} ${unitLabel(f.unit, lang)}` : String(v);
    if (value) rows.push({ key: f.key, label: lang === "ar" ? f.labelAr : f.labelEn, value, onCard: f.onCard });
  }
  return rows;
}
const UNITS_AR: Record<string, string> = { inch: "بوصة", W: "واط", hour: "ساعة", Ah: "أمبير ساعة", kWh: "كيلوواط ساعة", GB: "جيجابايت", mAh: "مللي أمبير ساعة", MP: "ميجابكسل", Mbps: "ميجابت/ث" };
export const unitLabel = (unit: string, lang: "ar" | "en") => (lang === "ar" && has(UNITS_AR, unit) ? UNITS_AR[unit] : unit);

// ─── Lifecycle ──────────────────────────────────────────────────────────────

/** The status an owner action leads to, or null when it is not allowed from this status. */
export function ownerActionResult(action: string, status: string): string | null {
  if (!has(OWNER_ACTIONS, action)) return null;
  const a = OWNER_ACTIONS[action];
  return a.from.includes(status) ? a.to : null;
}

/** The status after the owner saved an edit; null when the listing can no longer be edited. */
export function statusAfterEdit(status: string, changed: readonly string[]): string | null {
  if (status === "removed" || status === "sold" || !STATUSES.includes(status)) return null;
  if (changed.length === 0) return status;
  const resubmits = status === "changesRequested" || status === "rejected";
  return resubmits || changed.some((f) => REVIEW_FIELDS.includes(f)) ? "pending" : status;
}

/** Does the "verified invoice" badge survive an edit of these fields? */
export const invoiceStillVerified = (verified: boolean, changed: readonly string[]) =>
  verified && !changed.some((f) => INVOICE_FIELDS.includes(f));

/** Fails closed: an approved listing without an end date is not shown. */
export const isListingVisible = (status: string, expiresAtMs: number | null, nowMs: number) =>
  PUBLIC_STATUSES.includes(status) && expiresAtMs !== null && expiresAtMs > nowMs;

/** The status to show: the expiry job runs hourly, so a listing can be over and still marked approved. */
export const listingStatusNow = (l: Listing, nowMs: number) =>
  l.status === "approved" && !isListingVisible(l.status, l.expiresAt, nowMs) ? "expired" : l.status;

/** What its owner can do now, "edit" first. The server decides again. */
export function ownerActionsNow(l: Listing, nowMs: number): string[] {
  const status = listingStatusNow(l, nowMs);
  // What people bid on does not change and is not taken away.
  if (l.auctionId) return ownerActionResult("renew", status) ? ["renew"] : [];
  const over = l.expiresAt === null || l.expiresAt <= nowMs;
  const actions = Object.keys(OWNER_ACTIONS).filter((a) => ownerActionResult(a, status) !== null && !(a === "resume" && over));
  return statusAfterEdit(status, []) !== null ? ["edit", ...actions] : actions;
}

// ─── Links ──────────────────────────────────────────────────────────────────

/** No underscore: the chat id is split on it. */
export const isListingId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9-]{8,64}$/.test(v);

/** Last part of the chat id. */
export const chatSuffix = (listingId: string) => `el-${listingId}`;
export const listingIdOfChatSuffix = (suffix: string): string | null =>
  suffix.startsWith("el-") && suffix.length > 3 ? suffix.slice(3) : null;

// ─── Store ──────────────────────────────────────────────────────────────────

export interface Store {
  uid: string;
  name: string;
  bio: string | null;
  logo: string | null;
  cover: string | null;
  city: string;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  hours: string | null;
  slug: string | null;
  status: string;
  /** Everyone may see it: approved by a reviewer and the account is not banned. */
  visible: boolean;
  verified: boolean;
  needsRecheck: boolean;
  productsCount: number;
  reviewReason: string | null;
  createdAt: number | null;
  /** The paid plan, until planUntil. */
  plan: string | null;
  planUntil: number | null;
}

/** Reads any stored store; it never throws. Fails closed: hidden unless approved and marked visible. */
export function parseStore(uid: string, raw: unknown): Store {
  const d = isObj(raw) ? raw : {};
  const status = STORE_STATUSES.includes(str(d.status)) ? str(d.status) : "pending";
  const visible = status === "approved" && d.visible === true;
  return {
    uid,
    name: str(d.name),
    bio: strOrNull(d.bio),
    logo: strOrNull(d.logo),
    cover: strOrNull(d.cover),
    city: str(d.city),
    address: strOrNull(d.address),
    phone: strOrNull(d.phone),
    whatsapp: strOrNull(d.whatsapp),
    hours: strOrNull(d.hours),
    slug: strOrNull(d.slug),
    status,
    visible,
    verified: visible && d.verified === true,
    needsRecheck: d.needsRecheck === true,
    productsCount: numOrNull(d.productsCount) ?? 0,
    reviewReason: reviewText(d.review),
    createdAt: millis(d.createdAt),
    plan: has(PLANS, str(d.plan)) ? str(d.plan) : null,
    planUntil: millis(d.planUntil),
  };
}

/** Shown before the others in the list of stores. */
export const isGoldStore = (s: Store, nowMs: number) => s.visible && s.plan === "gold" && (s.planUntil ?? 0) > nowMs;

// ─── Paid services ──────────────────────────────────────────────────────────

const HOUR = 3_600_000, DAY = 24 * HOUR;
/** Days of one bought promotion, and of one month of a plan. */
export const PROMO_DAYS = 3;
export const PLAN_DAYS = 30;
/** LYD. config/electronics.prices replaces them one by one. */
export const PRICE_DEFAULTS = { featured: 60, pinned: 100, vip: 150, urgent: 200, flash: 20, auction: 30, silver: 100, gold: 250 };
export type Priced = keyof typeof PRICE_DEFAULTS;
export const PRICE_LIMIT = 100_000;
export const isPrice = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= PRICE_LIMIT;
export function pricesOf(config: unknown): Record<Priced, number> {
  const own = isObj(config) && isObj(config.prices) ? config.prices : {};
  return Object.fromEntries(Object.entries(PRICE_DEFAULTS).map(([k, v]) => [k, isPrice(own[k]) ? own[k] : v])) as Record<Priced, number>;
}

/** What a store gets with a plan: listings it may have, and free uses every 30 days. */
export const PLANS: Record<string, { quota: number; featured: number; flash: number; auction: number }> = {
  silver: { quota: 400, featured: 3, flash: 2, auction: 0 },
  gold: { quota: 1000, featured: 10, flash: 6, auction: 4 },
};
export const PLAN_USES = ["featured", "flash", "auction"] as const;
export type PlanUse = (typeof PLAN_USES)[number];
export interface Subscription {
  plan: string;
  startsAt: number;
  until: number;
  /** What was paid for how much time, as of the last purchase. */
  paid: { ms: number; lyd: number };
  used: { period: number } & Record<PlanUse, number>;
}
export function parseSubscription(raw: unknown): Subscription | null {
  const d = isObj(raw) ? raw : {};
  const startsAt = millis(d.startsAt), until = millis(d.until);
  if (!has(PLANS, str(d.plan)) || startsAt === null || until === null) return null;
  const paid = isObj(d.paid) ? d.paid : {}, used = isObj(d.used) ? d.used : {};
  const count = (v: unknown) => Math.max(0, numOrNull(v) ?? 0);
  return {
    plan: str(d.plan), startsAt, until, paid: { ms: count(paid.ms), lyd: count(paid.lyd) },
    used: { period: count(used.period), featured: count(used.featured), flash: count(used.flash), auction: count(used.auction) },
  };
}
/** The uses so far in the running 30 days. What was not used does not go on to the next. */
export function planUsed(s: Subscription, nowMs: number): Subscription["used"] {
  const period = Math.max(0, Math.floor((nowMs - s.startsAt) / (PLAN_DAYS * DAY)));
  return s.used.period === period ? s.used : { period, featured: 0, flash: 0, auction: 0 };
}
export const planLeft = (s: Subscription | null, use: PlanUse, nowMs: number) =>
  s && s.until > nowMs ? Math.max(0, PLANS[s.plan][use] - planUsed(s, nowMs)[use]) : 0;

export type PlanQuote =
  | { ok: false; reason: "too_early" | "lower" }
  | { ok: true; kind: "new" | "renew" | "upgrade"; price: number; credit: number; startsAt: number; until: number; paid: { ms: number; lyd: number } };
/**
 * What buying a plan now costs and gives. The same plan again adds 30 days, once 30 or fewer are left. Silver to gold starts 30 new
 * days, and the whole days left of silver come off the price. Gold to silver has to wait for the end.
 */
export function planQuote(s: Subscription | null, plan: string, prices: Record<Priced, number>, nowMs: number): PlanQuote {
  const full = prices[plan as "silver" | "gold"], month = PLAN_DAYS * DAY;
  const left = s ? s.until - nowMs : 0;
  if (!s || left <= 0) return { ok: true, kind: "new", price: full, credit: 0, startsAt: nowMs, until: nowMs + month, paid: { ms: month, lyd: full } };
  const worth = (ms: number) => (s.paid.ms > 0 ? (s.paid.lyd * Math.min(ms, s.paid.ms)) / s.paid.ms : 0);
  if (s.plan === plan) {
    if (left > month) return { ok: false, reason: "too_early" };
    return { ok: true, kind: "renew", price: full, credit: 0, startsAt: s.startsAt, until: s.until + month, paid: { ms: left + month, lyd: worth(left) + full } };
  }
  if (plan !== "gold") return { ok: false, reason: "lower" };
  const credit = Math.min(full, Math.floor(worth(Math.floor(left / DAY) * DAY)));
  return { ok: true, kind: "upgrade", price: full - credit, credit, startsAt: nowMs, until: nowMs + month, paid: { ms: month, lyd: full } };
}

// ─── Flash prices ───────────────────────────────────────────────────────────

export const FLASH = { hours: 24, minOff: 5, maxOff: 90, daysAfterRaise: 7 };
export const isFlash = (l: Listing, nowMs: number) => l.flashPrice !== null && l.flashPrice < l.price && (l.flashUntil ?? 0) > nowMs;
export const priceNow = (l: Listing, nowMs: number) => (isFlash(l, nowMs) ? (l.flashPrice as number) : l.price);
/** Whole percent off, rounded down. */
export const percentOff = (price: number, now: number) => (price > 0 ? Math.floor(((price - now) / price) * 100 + 1e-9) : 0);
const isAmount = (v: unknown): v is number => isNum(v) && v > 0 && v <= LIMITS.priceMax && Math.round(v * 100) / 100 === v;
/** Auctions run in whole dinars. */
export const isWholeAmount = (v: unknown): v is number => isAmount(v) && Number.isInteger(v);
export const isFlashPrice = (price: number, flash: unknown) =>
  isAmount(flash) && flash <= price * (1 - FLASH.minOff / 100) + 1e-9 && flash >= price * (1 - FLASH.maxOff / 100) - 1e-9;

// ─── Auctions ───────────────────────────────────────────────────────────────

export const AUCTION = { hours: [24, 48, 72], extendMs: 3 * 60_000, extendMaxMs: 2 * HOUR, reportDays: 14, recent: 10 };
/** The least a bid must add. */
export const bidStep = (current: number) => (current < 100 ? 5 : current < 1000 ? 10 : current < 5000 ? 50 : 100);
export interface Auction {
  id: string;
  listingId: string;
  sellerId: string;
  status: string;
  startPrice: number;
  current: number | null;
  /** Bidders are numbers, not names. */
  leader: number | null;
  bidders: number;
  bids: number;
  recent: { n: number; amount: number; at: number }[];
  startsAt: number | null;
  endsAt: number | null;
}
export function parseAuction(id: string, raw: unknown): Auction {
  const d = isObj(raw) ? raw : {};
  return {
    id, listingId: str(d.listingId), sellerId: str(d.sellerId), status: ["live", "ended", "cancelled"].includes(str(d.status)) ? str(d.status) : "ended",
    startPrice: numOrNull(d.startPrice) ?? 0, current: numOrNull(d.current), leader: numOrNull(d.leader), bidders: numOrNull(d.bidders) ?? 0, bids: numOrNull(d.bids) ?? 0,
    recent: objects(d.recent).map((b) => ({ n: numOrNull(b.n) ?? 0, amount: numOrNull(b.amount) ?? 0, at: millis(b.at) ?? 0 })),
    startsAt: millis(d.startsAt), endsAt: millis(d.endsAt),
  };
}
export const isAuctionLive = (a: Auction, nowMs: number) => a.status === "live" && (a.endsAt ?? 0) > nowMs;
/** The lowest and the highest bid accepted now. Far above the current one is most likely a slip of the finger. */
export function bidRange(a: Pick<Auction, "startPrice" | "current">): { min: number; max: number } {
  const base = a.current ?? a.startPrice, step = bidStep(base);
  return { min: a.current === null ? base : base + step, max: Math.max(base * 2, base + 10 * step) };
}

// ─── Offers ─────────────────────────────────────────────────────────────────

export const OFFER = { hours: 48, rounds: 6 };
export const OFFER_STATUSES = ["pending", "accepted", "rejected", "counter", "expired", "withdrawn"];
export const OPEN_OFFERS = ["pending", "counter"];
export const offerId = (listingId: string, buyerId: string) => `${listingId}_${buyerId}`;
export interface Offer {
  id: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  chatId: string;
  amount: number;
  listPrice: number;
  status: string;
  /** Who has to answer: "buyer" or "seller". */
  turn: string;
  round: number;
  /** Grows with every step: an answer names the one it was given to. */
  rev: number;
  expiresAt: number | null;
}
export function parseOffer(id: string, raw: unknown): Offer {
  const d = isObj(raw) ? raw : {};
  return {
    id, listingId: str(d.listingId), buyerId: str(d.buyerId), sellerId: str(d.sellerId), chatId: str(d.chatId),
    amount: numOrNull(d.amount) ?? 0, listPrice: numOrNull(d.listPrice) ?? 0, status: OFFER_STATUSES.includes(str(d.status)) ? str(d.status) : "expired",
    turn: str(d.turn) === "buyer" ? "buyer" : "seller", round: numOrNull(d.round) ?? 1, rev: numOrNull(d.rev) ?? 0, expiresAt: millis(d.expiresAt),
  };
}
export const isOfferOpen = (o: Offer, nowMs: number) => OPEN_OFFERS.includes(o.status) && (o.expiresAt ?? 0) > nowMs;
/** The status to show: the job that ends offers can be late. */
export const offerStatusNow = (o: Offer, nowMs: number) => (OPEN_OFFERS.includes(o.status) && !isOfferOpen(o, nowMs) ? "expired" : o.status);
/** What this person can do with an offer now. */
export function offerActions(o: Offer, uid: string, nowMs: number): string[] {
  const role = uid === o.buyerId ? "buyer" : uid === o.sellerId ? "seller" : null;
  if (!role) return [];
  if (!isOfferOpen(o, nowMs)) return role === "buyer" ? ["make"] : [];
  return [
    ...(o.turn === role ? ["accept", "reject", ...(o.round < OFFER.rounds ? ["counter"] : [])] : []),
    ...(role === "buyer" ? ["withdraw"] : []),
  ];
}
/** An offer is at least one dinar and never more than the shown price. */
export const isOfferAmount = (v: unknown, shownPrice: number) => isAmount(v) && v >= 1 && v <= shownPrice;

// ─── Asked prices ───────────────────────────────────────────────────────────

export const PRICE_STATS = { windowDays: 90, minCount: 5, minSellers: 3 };
/** Which listings are the same thing for the statistics; null when they cannot be compared. */
export function priceKey(category: Category | null, d: Doc): string | null {
  const model = normalizeText(str(d.model)).replace(/ /g, "");
  const brand = str(d.brandId);
  if (!category || category.id !== d.categoryId || !model || !brand || brand === "other" || !CONDITIONS.includes(str(d.condition))) return null;
  const field = category.fields.find((f) => f.priceKey && f.active);
  const v = field && isObj(d.specs) ? own(d.specs, field.key) : null;
  if (field && blank(v)) return null;
  return [category.id, brand, model, str(d.condition), field ? String(v) : ""].join("|");
}
export interface PriceStats { count: number; median: number; p25: number; p75: number }
export function parsePriceStats(raw: unknown): PriceStats | null {
  const d = isObj(raw) ? raw : {};
  return isNum(d.count) && isNum(d.median) && isNum(d.p25) && isNum(d.p75) && d.count >= PRICE_STATS.minCount
    ? { count: d.count, median: d.median, p25: d.p25, p75: d.p75 } : null;
}
