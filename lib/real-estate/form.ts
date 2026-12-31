/** The add and edit form, step by step. Same steps, rules and texts as the app's PropertyForm. Pure code. */
import { FIELDS_BY_TYPE, isDailyRent, KEPT_WHEN_ABSENT, LIMITS, validateProperty, type Property } from "./core";

/** Steps with fields: kind, details, place, media. The review step comes after them. */
export const FORM_STEPS = 4;
const STEPS = [
  ["propertyType", "purpose", "rentPeriod", "advertiserType"],
  ["title", "description", "price", "area", "rooms", "bathrooms", "floor", "amenities", ...KEPT_WHEN_ABSENT],
  ["city", "district", "location", "locationPrecision", "contactPhone"],
  ["images", "video"],
];

export interface PropertyForm {
  /** Chosen here and kept, so sending twice never makes two listings. */
  listingId: string;
  countryCode: string;
  /** Names and types of the server payload, without media. */
  fields: Record<string, unknown>;
  /** Links, or "local:…" keys of files not uploaded yet. The first is the cover. */
  images: string[];
  video: { url: string; durationSec: number; sizeBytes: number } | null;
}

export const emptyForm = (listingId: string, countryCode: string): PropertyForm => ({
  listingId, countryCode, fields: {}, images: [], video: null,
});

type TypeField = keyof typeof FIELDS_BY_TYPE;
export const requiresField = (type: unknown, field: TypeField) => FIELDS_BY_TYPE[field].required.includes(type as string);
export const takesField = (type: unknown, field: TypeField) =>
  requiresField(type, field) || FIELDS_BY_TYPE[field].optional.includes(type as string);

/** Empty values and "no" are removed, and so is what the new type or purpose does not take. */
export function setField(form: PropertyForm, field: string, value: unknown): PropertyForm {
  const fields = { ...form.fields };
  const empty = value === null || value === undefined || value === false || value === "" || (Array.isArray(value) && value.length === 0);
  if (empty) delete fields[field];
  else fields[field] = value;
  if (field === "propertyType")
    for (const k of Object.keys(FIELDS_BY_TYPE) as TypeField[]) if (!takesField(value, k)) delete fields[k];
  if (field === "purpose" && value !== "rent") delete fields.rentPeriod;
  if (!isDailyRent(fields.purpose, fields.rentPeriod)) delete fields.maxGuests, delete fields.deposit;
  if (field === "legalStatus" && empty) delete fields.papersReady;
  if (field === "location" && empty) delete fields.locationPrecision;
  return { ...form, fields };
}

export function stepOf(field: string): number {
  return Math.max(0, STEPS.findIndex((s) => s.includes(field)));
}

/** What the server gets. `links` gives the download link of a local file. */
export function formPayload(form: PropertyForm, links: Record<string, string> = {}): Record<string, unknown> {
  const link = (u: string) => links[u] ?? u;
  return {
    // Named even when empty: the server keeps the stored value of one that is missing.
    ...Object.fromEntries(KEPT_WHEN_ABSENT.map((k) => [k, null])),
    ...form.fields,
    countryCode: form.countryCode,
    images: form.images.map(link),
    ...(form.video && { video: { ...form.video, url: link(form.video.url) } }),
  };
}

/** Problems of one step: field → code. Local files stand in for their links until they are uploaded. */
export function stepErrors(form: PropertyForm, step: number): Record<string, string> {
  const links: Record<string, string> = {};
  [...form.images, form.video?.url ?? ""].filter((u) => u.startsWith("local:")).forEach((u, i) => (links[u] = `https://local/${i}`));
  return Object.fromEntries(Object.entries(validateProperty(formPayload(form, links))).filter(([k]) => stepOf(k) === step));
}

/** The form of a stored listing. `exact` is the private point when the public one is rounded. */
export function formOf(p: Property, exact: { lat: number; lng: number } | null): PropertyForm {
  const point = exact ?? p.location;
  let form: PropertyForm = { ...emptyForm(p.id, p.countryCode), images: [...p.images], video: p.video && { ...p.video } };
  const values: Record<string, unknown> = {
    propertyType: p.propertyType, purpose: p.purpose, rentPeriod: p.rentPeriod, advertiserType: p.advertiserType,
    title: p.title, description: p.description, price: p.price, area: p.area,
    rooms: p.rooms, bathrooms: p.bathrooms, floor: p.floor, amenities: [...p.amenities],
    infrastructure: [...p.infrastructure], parkingCovered: p.parkingCovered, parkingCapacity: p.parkingCapacity, truckEntrance: p.truckEntrance,
    legalStatus: p.legalStatus, papersReady: p.papersReady, maxGuests: p.maxGuests, deposit: p.deposit,
    city: p.city, district: p.district, contactPhone: p.contactPhone,
    location: point && { lat: point.lat, lng: point.lng },
  };
  for (const [k, v] of Object.entries(values)) form = setField(form, k, v);
  return point ? setField(form, "locationPrecision", p.locationApproximate ? "approximate" : "exact") : form;
}

/** Names of the fields that differ. */
export function changedFields(before: PropertyForm, now: PropertyForm): string[] {
  const flat = (f: PropertyForm): Record<string, unknown> => ({ ...f.fields, images: f.images, video: f.video?.url });
  const a = flat(before), b = flat(now);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
}

const latin = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/٫/g, ".");

/** A typed number, with Arabic digits and separators; null when it is not one. */
export function parseNumber(raw: string): number | null {
  const s = latin(raw).replace(/[,٬\s]/g, "");
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

export const cleanPhone = (raw: string) => latin(raw).replace(/[^0-9+]/g, "");

/** What to tell the user about a problem of a field. */
export function errorText(field: string, code: string): string {
  switch (code) {
    case "required": return field === "images" ? "أضف صورة واحدة على الأقل" : "مطلوب";
    case "too_short": return `اكتب ${field === "title" ? LIMITS.titleMin : field === "description" ? LIMITS.descriptionMin : 2} حرفاً على الأقل`;
    case "too_long": return "النص أطول من المسموح";
    case "too_many": return "عدد الصور أكبر من المسموح";
    case "out_of_range": return "القيمة خارج الحد المسموح";
    case "not_applicable": return "لا ينطبق على هذا النوع";
    default: return "قيمة غير صالحة";
  }
}
