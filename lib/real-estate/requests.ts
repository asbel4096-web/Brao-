/**
 * «طلب عقار»: what a person looks for, answered by offices and companies with accepted documents. Same values as
 * contracts/bratsho_contracts.json → realEstate.requests; the server checks again. Pure code.
 */
import { FIELDS_BY_TYPE, has, int, isNum, LIMITS, millis, missing, PROPERTY_TYPES, RENT_PERIODS, str, type Doc } from "./core";
import { errorText } from "./form";

export const REQUESTS_PATH = "/real-estate/requests";
/** The same values as a listing's purpose, in the words of whoever is looking. */
export const REQUEST_PURPOSES: Record<string, string> = { sale: "شراء", rent: "إيجار" };
export const REQUEST_STATUSES: Record<string, string> = { open: "مفتوح", closed: "مغلق", expired: "انتهت مدته", removed: "أزالته الإدارة" };
export const REQUEST_LIMITS = {
  days: 30, maxOpen: 3, perDay: 5, noteMax: 500, messageMin: 5, messageMax: 500, repliesPerDay: 30, notify: 40, reasonMin: 5, reasonMax: 500,
};

/** May a request for this type name a number of rooms? */
export const requestTakesRooms = (type: unknown) => Object.values(FIELDS_BY_TYPE.rooms).some((types) => types.includes(type as string));

export function textProblem(v: unknown, min: number, max: number, required = false): string | null {
  if (!missing(v) && typeof v !== "string") return "invalid";
  const n = ((v as string | null | undefined) ?? "").trim().length;
  if (n === 0) return required ? "required" : null;
  return n < min ? "too_short" : n > max ? "too_long" : null;
}
export const optionProblem = (v: unknown, options: object) => (missing(v) || v === "" ? "required" : has(options, v) ? null : "invalid");
export const problemsOf = (all: Record<string, string | null>): Record<string, string> =>
  Object.fromEntries(Object.entries(all).filter((e): e is [string, string] => e[1] !== null));

/** Problems of a request: field → code. */
export function validateRequest(d: Doc): Record<string, string> {
  const whole = (v: unknown, max: number) => (!Number.isInteger(v) ? "invalid" : (v as number) < 1 || (v as number) > max ? "out_of_range" : null);
  return problemsOf({
    purpose: optionProblem(d.purpose, REQUEST_PURPOSES),
    propertyType: optionProblem(d.propertyType, PROPERTY_TYPES),
    rentPeriod: d.purpose === "rent" ? optionProblem(d.rentPeriod, RENT_PERIODS) : missing(d.rentPeriod) ? null : "not_applicable",
    city: textProblem(d.city, 1, LIMITS.cityMax, true),
    district: textProblem(d.district, 1, LIMITS.districtMax),
    budget: missing(d.budget) ? "required" : whole(d.budget, LIMITS.priceMax),
    rooms: missing(d.rooms) ? null : !requestTakesRooms(d.propertyType) ? "not_applicable" : whole(d.rooms, LIMITS.roomsMax),
    note: textProblem(d.note, 1, REQUEST_LIMITS.noteMax),
  });
}

/** A field of the request form. Empty values go, and so does what the new choice does not take. */
export function setRequestField(d: Doc, field: string, value: unknown): Doc {
  const out: Doc = { ...d, [field]: value };
  if (missing(value) || value === "") delete out[field];
  if (field === "purpose" && value !== "rent") delete out.rentPeriod;
  if (field === "propertyType" && !requestTakesRooms(value)) delete out.rooms;
  return out;
}

/** What is wrong with an office's answer, in words; null when it can be sent. */
export function replyProblem(message: string): string | null {
  const code = textProblem(message, REQUEST_LIMITS.messageMin, REQUEST_LIMITS.messageMax, true);
  return code === null ? null : code === "too_short" ? "اكتب رداً أوضح" : errorText("message", code);
}

export interface PropertyRequest {
  id: string;
  ownerId: string;
  status: string;
  purpose: string;
  propertyType: string;
  rentPeriod: string | null;
  city: string;
  district: string;
  budget: number;
  currency: string;
  rooms: number | null;
  note: string;
  /** Why staff removed it. */
  reason: string;
  repliesCount: number;
  /** Milliseconds. */
  createdAt: number | null;
  expiresAt: number | null;
}

/** Broken fields never crash the page. */
export function parseRequest(id: string, d: Doc): PropertyRequest {
  return {
    id,
    ownerId: str(d.ownerId),
    status: has(REQUEST_STATUSES, d.status) ? str(d.status) : "closed",
    purpose: str(d.purpose),
    propertyType: str(d.propertyType),
    rentPeriod: has(RENT_PERIODS, d.rentPeriod) ? str(d.rentPeriod) : null,
    city: str(d.city),
    district: str(d.district),
    budget: isNum(d.budget) ? d.budget : 0,
    currency: str(d.currency) || "LYD",
    rooms: int(d.rooms),
    note: str(d.note),
    reason: str(d.reason),
    repliesCount: int(d.repliesCount) ?? 0,
    createdAt: millis(d.createdAt),
    expiresAt: millis(d.expiresAt),
  };
}
export const isRequestOpen = (r: PropertyRequest, now: number) => r.status === "open" && r.expiresAt !== null && r.expiresAt > now;
/** The hourly job may not have closed it yet. */
export const requestStatusLabel = (r: PropertyRequest, now: number) =>
  REQUEST_STATUSES[r.status === "open" && !isRequestOpen(r, now) ? "expired" : r.status];

export interface RequestReply { officeId: string; businessName: string; message: string; listingId: string | null; updatedAt: number | null }
export const parseReply = (d: Doc): RequestReply => ({
  officeId: str(d.officeId), businessName: str(d.businessName), message: str(d.message), listingId: str(d.listingId) || null, updatedAt: millis(d.updatedAt),
});
