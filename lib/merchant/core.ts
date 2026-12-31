/**
 * Merchants on the website: pure decisions, no Firebase. The same as functions/src/merchants/core.ts of the app repository and
 * its lib/features/merchants/merchant.dart; the cases of contracts/bratsho_contracts.json «merchant» pin the three.
 */
import { maskPhones, toMs } from "../public-listing";

export type Doc = Record<string, unknown>;
export type Errors = Record<string, string>;
export type Hours = Record<string, { open: string; close: string } | { closed: true }>;

export const TYPES = [
  { id: "car_dealership", label: "معرض سيارات", primary: "cars", selectable: true },
  { id: "real_estate_office", label: "مكتب عقاري", primary: "real_estate", selectable: true },
  { id: "electronics_store", label: "متجر إلكترونيات", primary: "electronics", selectable: true },
  { id: "spare_parts_store", label: "متجر قطع غيار", primary: "parts", selectable: true },
  { id: "services_business", label: "شركة خدمات", primary: "services", selectable: true },
  { id: "general_store", label: "متجر متعدد الأقسام", primary: null, selectable: true },
  { id: "furniture_store", label: "متجر أثاث", primary: null, selectable: false },
];
export const DEPARTMENTS = [
  { id: "cars", label: "سيارات ومركبات" },
  { id: "parts", label: "قطع غيار" },
  { id: "real_estate", label: "عقارات" },
  { id: "electronics", label: "إلكترونيات" },
  { id: "services", label: "خدمات" },
];
export const PAYMENT_METHODS = [
  { id: "cash", label: "نقداً" },
  { id: "bank_transfer", label: "تحويل مصرفي" },
  { id: "local_card", label: "بطاقة محلية" },
  { id: "installments", label: "تقسيط" },
  { id: "trade_in", label: "استبدال" },
];
export const SOCIAL = ["facebook", "instagram", "tiktok", "website"];
export const DAYS = ["sat", "sun", "mon", "tue", "wed", "thu", "fri"];
export const DAY_LABELS: Record<string, string> = { sat: "السبت", sun: "الأحد", mon: "الاثنين", tue: "الثلاثاء", wed: "الأربعاء", thu: "الخميس", fri: "الجمعة" };
export const LIMITS = { nameMin: 2, nameMax: 60, bioMax: 500, cityMax: 60, addressMax: 120, branchesMax: 10, linkMax: 300 };
const GENERAL_MIN = 2;
const labelOf = (list: { id: string; label: string }[]) => (id: string) => list.find((x) => x.id === id)?.label ?? "";
export const typeLabel = labelOf(TYPES);
export const departmentLabel = labelOf(DEPARTMENTS);
export const paymentLabel = labelOf(PAYMENT_METHODS);

/** Slug (app) and Arabic name (website): a listing keeps one or the other. */
export const PARTS = new Set([
  "car-parts", "قطع غيار سيارات", "truck-parts", "قطع غيار شاحنات", "electric-parts", "قطع غيار كهربائية", "used-parts", "قطع غيار مستعملة",
  "accessories", "كماليات سيارات", "oils", "زيوت ومواد مضافة", "tires", "إطارات وجنوط", "moto-bus-parts", "قطع غيار دراجات نارية وحافلات",
  "lighting", "إضاءة السيارات", "body-parts", "قطع الهيكل الخارجي", "suspension-brakes", "التعليق والفرامل",
]);
export const SERVICES = new Set([
  "mobile-mechanic", "ميكانيكي متنقل", "tow-truck", "ساحبة سيارات", "bodywork", "سمكرة وزواق", "workshops", "ورش ميكانيكا",
  "auto-electric", "فني كهربائي سيارات", "car-diagnostics", "فحص كمبيوتر السيارات", "oil-change", "تغيير الزيوت والفلاتر",
  "tire-services", "خدمات الإطارات", "car-locksmith", "فتح السيارات والأقفال", "car-ac", "صيانة المكيفات", "detailing", "تلميع وتنظيف السيارات",
  "mobile-wash", "غسيل سيارات متنقل", "auto-glass", "تركيب زجاج السيارات", "accessories-install", "تركيب الإكسسوارات",
  "battery-services", "خدمات البطاريات", "moto-services", "خدمات الدراجات النارية", "heavy-services", "خدمات الشاحنات والمعدات الثقيلة",
]);

export function departmentOf(l: { entityType?: unknown; category?: unknown }): "cars" | "parts" | "services" {
  const category = typeof l.category === "string" ? l.category.trim() : "";
  if (l.entityType === "service" || SERVICES.has(category)) return "services";
  return PARTS.has(category) ? "parts" : "cars";
}

export interface DepartmentFacts {
  signedIn: boolean; counts: Partial<Record<string, number>>; realEstateOpen: boolean; agentVisible: boolean;
  electronicsOpen: boolean; electronicsStoreVisible: boolean; providerVisible: boolean;
}
export function visibleDepartments(chosen: string[], f: DepartmentFacts): string[] {
  const any = (d: string) => (f.counts[d] ?? 0) > 0;
  return chosen.filter((d) => {
    if (d === "real_estate") return f.realEstateOpen && f.agentVisible && (!f.signedIn || any(d));
    if (d === "electronics") return f.electronicsOpen && f.electronicsStoreVisible && any(d);
    return any(d) || (d === "services" && f.providerVisible);
  });
}

/** With those that could not be read: they stay, in their place, to be tried again. */
export function departmentsToShow(chosen: string[], f: DepartmentFacts, failed: string[]): string[] {
  const shown = visibleDepartments(chosen, f);
  return chosen.filter((d) => shown.includes(d) || failed.includes(d));
}

/* ------------------------------ hours ------------------------------ */
const HHMM = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
/** Libya has no summer time. */
const tripoli = (now: Date) => new Date(now.getTime() + 2 * 3_600_000);
// 0 = Sunday for getUTCDay, and Saturday is the first of DAYS.
export const tripoliDay = (now: Date) => DAYS[(tripoli(now).getUTCDay() + 1) % 7];
export interface OpenState { state: "open" | "closed" | "unknown"; until: string | null; opensDay: string | null; opensAt: string | null }
const state = (s: OpenState["state"], more: Partial<OpenState> = {}): OpenState => ({ state: s, until: null, opensDay: null, opensAt: null, ...more });

export function openState(hours: Hours | null | undefined, country: string, now: Date): OpenState {
  if (!hours || country !== "LY") return state("unknown");
  const at = tripoli(now).getUTCHours() * 60 + tripoli(now).getUTCMinutes(), today = DAYS.indexOf(tripoliDay(now));
  const on = (i: number) => {
    const d = hours[DAYS[(i + 7) % 7]];
    return d && "open" in d ? d : null;
  };
  const late = on(today - 1);
  if (late && minutes(late.close) < minutes(late.open) && at < minutes(late.close)) return state("open", { until: late.close });
  if (!hours[DAYS[today]]) return state("unknown");
  const d = on(today);
  if (d && d.open === d.close) return state("open");
  if (d && at >= minutes(d.open) && (at < minutes(d.close) || minutes(d.close) < minutes(d.open))) return state("open", { until: d.close });
  for (let i = d && at < minutes(d.open) ? 0 : 1; i <= 7; i++) {
    const next = on(today + i);
    if (next) return state("closed", { opensDay: DAYS[(today + i) % 7], opensAt: next.open });
  }
  return state("closed");
}

/** Null = nothing is said about the hours. `today` = tripoliDay(now). */
export function openText(s: OpenState, today: string): string | null {
  if (s.state === "unknown") return null;
  if (s.state === "open") return s.until ? `مفتوح الآن، يغلق ${s.until}` : "مفتوح على مدار الساعة اليوم";
  if (!s.opensAt || !s.opensDay) return "مغلق الآن";
  return `مغلق الآن، يفتح ${s.opensDay === today ? "" : DAY_LABELS[s.opensDay] + " "}${s.opensAt}`;
}

/* ------------------------------ the form ------------------------------ */
const isObj = (v: unknown): v is Doc => typeof v === "object" && v !== null && !Array.isArray(v);
const missing = (v: unknown) => v === undefined || v === null || v === "";
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

function textError(v: unknown, min: number, max: number, required = false): string | null {
  if (!missing(v) && typeof v !== "string") return "invalid";
  const n = (text(v) ?? "").length;
  return n === 0 ? (required ? "required" : null) : n < min ? "too_short" : n > max ? "too_long" : null;
}
const phoneOf = (v: unknown): string | null =>
  typeof v === "string" ? v.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[\s()-]/g, "") || null : null;
const phoneError = (v: unknown) => (missing(v) || /^\+?[0-9]{7,15}$/.test(phoneOf(v) ?? "") ? null : "invalid");
const isHttps = (v: unknown) => {
  if (typeof v !== "string" || /\s/.test(v)) return false;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
};
/** Links of pictures carry a token, so they are longer than the owner's own links. */
const linkError = (v: unknown, max: number) => (missing(v) || (isHttps(v) && (v as string).length <= max) ? null : "invalid");
const listError = (v: unknown, known: string[]) =>
  !Array.isArray(v) || !v.every((x) => known.includes(x as string)) ? "invalid" : new Set(v).size !== v.length ? "duplicate" : null;
function hoursError(v: unknown): string | null {
  if (missing(v)) return null;
  const ok = isObj(v) && Object.entries(v).every(([day, d]) => DAYS.includes(day) && isObj(d)
    && (d.closed === true || [d.open, d.close].every((t) => typeof t === "string" && HHMM.test(t))));
  return ok ? null : "invalid";
}
function locationError(v: unknown): string | null {
  if (missing(v)) return null;
  const ok = isObj(v) && [v.lat, v.lng].every((n) => typeof n === "number" && Number.isFinite(n))
    && Math.abs(v.lat as number) <= 90 && Math.abs(v.lng as number) <= 180 && !(v.lat === 0 && v.lng === 0);
  return ok ? null : "invalid";
}

function departmentsError(d: Doc): string | null {
  const v = d.departments;
  if (missing(v) || (Array.isArray(v) && !v.length)) return "required";
  const bad = listError(v, DEPARTMENTS.map((x) => x.id));
  if (bad) return bad;
  const primary = TYPES.find((t) => t.id === d.type)?.primary;
  if (primary && !(v as string[]).includes(primary)) return "invalid";
  return d.type === "general_store" && (v as string[]).length < GENERAL_MIN ? "too_short" : null;
}

/** Field → code. The place of a picture is checked where the owner is known, on the server. */
export function validateMerchant(d: Doc): Errors {
  const errors: Errors = {};
  const put = (field: string, code: string | null) => { if (code) errors[field] = code; };
  put("type", missing(d.type) ? "required" : TYPES.some((t) => t.id === d.type && t.selectable) ? null : "invalid");
  put("departments", departmentsError(d));
  put("name", textError(d.name, LIMITS.nameMin, LIMITS.nameMax, true));
  put("bio", textError(d.bio, 1, LIMITS.bioMax));
  put("city", textError(d.city, 2, LIMITS.cityMax, true));
  put("countryCode", missing(d.countryCode) || /^[A-Z]{2}$/.test(String(d.countryCode)) ? null : "invalid");
  for (const f of ["phone", "whatsapp"]) put(f, phoneError(d[f]));
  for (const f of ["logo", "cover"]) put(f, linkError(d[f], 1000));
  put("hours", hoursError(d.hours));
  if (!missing(d.paymentMethods)) put("paymentMethods", listError(d.paymentMethods, PAYMENT_METHODS.map((p) => p.id)));
  if (!missing(d.social)) {
    put("social", isObj(d.social) && Object.entries(d.social).every(([k, v]) => SOCIAL.includes(k) && !linkError(v, LIMITS.linkMax)) ? null : "invalid");
  }
  if (!missing(d.branches)) {
    const list = d.branches;
    if (!Array.isArray(list)) put("branches", "invalid");
    else if (list.length > LIMITS.branchesMax) put("branches", "too_many");
    else if (new Set(list.map((b) => (isObj(b) ? b.id : b))).size !== list.length) put("branches", "duplicate");
    else {
      list.forEach((raw, i) => {
        const b = isObj(raw) ? raw : {}, at = (field: string, code: string | null) => put(`branches.${i}.${field}`, code);
        at("id", typeof b.id === "string" && /^[a-z0-9]{1,20}$/.test(b.id) ? null : "invalid");
        at("name", textError(b.name, LIMITS.nameMin, LIMITS.nameMax, true));
        at("city", textError(b.city, 2, LIMITS.cityMax, true));
        at("address", textError(b.address, 1, LIMITS.addressMax));
        for (const f of ["phone", "whatsapp"]) at(f, phoneError(b[f]));
        at("location", locationError(b.location));
        at("hours", hoursError(b.hours));
      });
    }
  }
  return errors;
}

/* ------------------------------ a stored merchant ------------------------------ */
export interface Branch {
  id: string; name: string; city: string; address: string; phone: string; whatsapp: string; location: { lat: number; lng: number } | null; hours: Hours | null;
}
export interface Merchant {
  uid: string; type: string; departments: string[]; name: string; bio: string; logo: string | null; cover: string | null; city: string;
  countryCode: string; phone: string; whatsapp: string; hours: Hours | null; branches: Branch[]; paymentMethods: string[];
  social: Record<string, string>; status: string; visible: boolean; needsRecheck: boolean; revision: number; reviewReason: string | null; createdAt: number | null;
}
const str = (v: unknown) => (typeof v === "string" ? v : "");
const safeLink = (v: unknown) => (isHttps(v) ? (v as string) : null);
const known = (v: unknown, ids: string[]) => (Array.isArray(v) ? (v as string[]).filter((x) => ids.includes(x)) : []);
const safeHours = (v: unknown): Hours | null => (isObj(v) && Object.keys(v).length && !hoursError(v) ? (v as Hours) : null);
/** Why a reviewer refused or stopped it. */
export const reviewReasonOf = (review: unknown): string | null =>
  isObj(review) ? [str(review.reason), str(review.note)].filter(Boolean).join("\n") || null : null;

/** Any stored document; it never throws, and anything doubtful is hidden. */
export function parseMerchant(uid: string, d: Doc): Merchant {
  return {
    uid, type: str(d.type), departments: known(d.departments, DEPARTMENTS.map((x) => x.id)), name: str(d.name), bio: str(d.bio),
    logo: safeLink(d.logo), cover: safeLink(d.cover), city: str(d.city), countryCode: str(d.countryCode) || "LY", phone: str(d.phone), whatsapp: str(d.whatsapp),
    hours: safeHours(d.hours),
    branches: (Array.isArray(d.branches) ? d.branches : []).filter((b) => isObj(b) && str(b.name)).map((b: Doc) => ({
      id: str(b.id), name: str(b.name), city: str(b.city), address: str(b.address), phone: str(b.phone), whatsapp: str(b.whatsapp),
      location: isObj(b.location) && !locationError(b.location) ? { lat: b.location.lat as number, lng: b.location.lng as number } : null, hours: safeHours(b.hours),
    })),
    paymentMethods: known(d.paymentMethods, PAYMENT_METHODS.map((x) => x.id)),
    social: Object.fromEntries(Object.entries(isObj(d.social) ? d.social : {}).filter(([k, v]) => SOCIAL.includes(k) && isHttps(v))) as Record<string, string>,
    status: str(d.status) || "pending", visible: d.status === "approved" && d.visible === true, needsRecheck: d.needsRecheck === true,
    revision: typeof d.revision === "number" ? d.revision : 0, reviewReason: reviewReasonOf(d.review), createdAt: toMs(d.createdAt),
  };
}

/** No switch could be read: a browser without a connection, not a closed section. */
export const sectionOpen = (open: boolean | null, flagsRead: boolean): boolean | null | "failed" => (open === false && !flagsRead ? "failed" : open);

/** A link that gives a number: written in it, or a WhatsApp page, which shows one. */
function givesPhone(link: string): boolean {
  try {
    const url = decodeURIComponent(link.replace(/\+/g, " "));
    return maskPhones(url) !== url || /(^|\.)(wa\.me|whatsapp\.com)$/i.test(new URL(link).hostname);
  } catch {
    return true;
  }
}

/** What a guest gets, and what the server puts in the page: no number, also not inside the texts. */
export const withoutPhones = (m: Merchant): Merchant => ({
  ...m, phone: "", whatsapp: "", name: maskPhones(m.name), bio: maskPhones(m.bio), city: maskPhones(m.city),
  social: Object.fromEntries(Object.entries(m.social).filter(([, link]) => !givesPhone(link))),
  branches: m.branches.map((b) => ({ ...b, phone: "", whatsapp: "", name: maskPhones(b.name), city: maskPhones(b.city), address: maskPhones(b.address) })),
});
