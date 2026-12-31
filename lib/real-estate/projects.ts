/**
 * «المشاريع السكنية الجديدة»: what a company with accepted documents builds, reviewed by staff first. Same values as
 * contracts/bratsho_contracts.json → realEstate.projects; the server checks again. Pure code.
 */
import {
  AMENITIES, int, isChoices, isHttps, isNum, isPhone, LIMITS, millis, missing, parseLocation, PROPERTY_TYPES, reviewText, str, strings, type Doc,
} from "./core";
import { errorText } from "./form";
import { optionProblem, problemsOf, textProblem } from "./requests";

export const PROJECTS_PATH = "/real-estate/projects";
export const PROJECT_STAGES: Record<string, string> = { planned: "قيد التخطيط", building: "قيد الإنشاء", ready: "جاهز للتسليم" };
export const PROJECT_STATUSES = ["pending", "approved", "changesRequested", "rejected", "paused", "removed"];
/** Changing one of these sends the project back to review. */
export const PROJECT_REVIEW_FIELDS = ["name", "images", "propertyTypes", "stage", "priceFrom", "priceTo"];
export const PROJECT_LIMITS = { nameMin: 3, nameMax: 100, unitsMax: 100000, maxImages: 20, maxActive: 20, savesPerHour: 20 };

const MONTH = /^20\d\d-(0[1-9]|1[0-2])$/;
const number = (v: unknown, max: number, whole = false) =>
  missing(v) ? null : !isNum(v) || (whole && !Number.isInteger(v)) ? "invalid" : v <= 0 || v > max ? "out_of_range" : null;
/** The upper end: at least the lower one, and never alone. */
const upTo = (from: unknown, to: unknown, max: number) =>
  number(to, max) ?? (missing(to) ? null : missing(from) ? "not_applicable" : isNum(from) && (to as number) < from ? "out_of_range" : null);
const empty = (v: unknown) => missing(v) || (Array.isArray(v) && v.length === 0);

/** Problems of a project: field → code. */
export function validateProject(d: Doc): Record<string, string> {
  const images = d.images;
  return problemsOf({
    name: textProblem(d.name, PROJECT_LIMITS.nameMin, PROJECT_LIMITS.nameMax, true),
    description: textProblem(d.description, LIMITS.descriptionMin, LIMITS.descriptionMax, true),
    city: textProblem(d.city, 1, LIMITS.cityMax, true),
    district: textProblem(d.district, 1, LIMITS.districtMax),
    propertyTypes: empty(d.propertyTypes) ? "required" : isChoices(d.propertyTypes, PROPERTY_TYPES) ? null : "invalid",
    stage: optionProblem(d.stage, PROJECT_STAGES),
    deliveryMonth: missing(d.deliveryMonth) ? null
      : d.stage === "ready" ? "not_applicable" : typeof d.deliveryMonth === "string" && MONTH.test(d.deliveryMonth) ? null : "invalid",
    units: number(d.units, PROJECT_LIMITS.unitsMax, true),
    priceFrom: number(d.priceFrom, LIMITS.priceMax),
    priceTo: upTo(d.priceFrom, d.priceTo, LIMITS.priceMax),
    areaFrom: number(d.areaFrom, LIMITS.areaMax),
    areaTo: upTo(d.areaFrom, d.areaTo, LIMITS.areaMax),
    amenities: missing(d.amenities) || isChoices(d.amenities, AMENITIES) ? null : "invalid",
    images: empty(images) ? "required" : !Array.isArray(images) ? "invalid"
      : images.length > PROJECT_LIMITS.maxImages ? "too_many" : images.every(isHttps) ? null : "invalid",
    location: missing(d.location) || parseLocation(d.location) ? null : "invalid",
    contactPhone: missing(d.contactPhone) || isPhone(d.contactPhone) ? null : "invalid",
  });
}

export function projectErrorText(field: string, code: string): string {
  if (field === "name" && code === "too_short") return `اكتب ${PROJECT_LIMITS.nameMin} أحرف على الأقل`;
  if (field === "priceTo" || field === "areaTo") {
    if (code === "out_of_range") return "يجب ألا يقل عن أول رقم";
    if (code === "not_applicable") return "اكتب أول رقم أيضاً";
  }
  return field === "deliveryMonth" ? "اختر الشهر والسنة" : errorText(field, code);
}

/** A field of the project form. Empty values go; a finished project has no delivery month. */
export function setProjectField(d: Doc, field: string, value: unknown): Doc {
  const out: Doc = { ...d, [field]: value };
  if (value === "" || empty(value)) delete out[field];
  if (field === "stage" && value === "ready") delete out.deliveryMonth;
  return out;
}

/** One document of `real_estate_projects`. Written only by Cloud Functions. */
export interface PropertyProject {
  id: string;
  ownerId: string;
  status: string;
  name: string;
  description: string;
  companyName: string;
  city: string;
  district: string;
  stage: string;
  stageLabel: string;
  /** «6/2028», or null. */
  delivery: string | null;
  units: number | null;
  priceFrom: number | null;
  priceTo: number | null;
  areaFrom: number | null;
  areaTo: number | null;
  propertyTypes: string[];
  amenities: string[];
  images: string[];
  location: { lat: number; lng: number } | null;
  contactPhone: string | null;
  revision: number;
  createdAt: number | null;
  /** "owner", "staff" or "account", once removed. */
  removedBy: string | null;
  reviewReason: string | null;
  /** What its form starts with. */
  fields: Doc;
}

const FORM_FIELDS = [
  "name", "description", "city", "district", "propertyTypes", "stage", "deliveryMonth", "units", "priceFrom", "priceTo", "areaFrom", "areaTo",
  "amenities", "location", "contactPhone",
];

/** Reads any stored document; a broken or newer value falls back. */
export function parseProject(id: string, d: Doc): PropertyProject {
  const some = (v: unknown) => (isNum(v) && v > 0 ? v : null);
  const month = str(d.deliveryMonth), status = str(d.status) || "pending";
  return {
    id,
    ownerId: str(d.ownerId),
    status,
    name: str(d.name),
    description: str(d.description),
    companyName: str(d.companyName),
    city: str(d.city),
    district: str(d.district),
    stage: str(d.stage),
    stageLabel: optionProblem(d.stage, PROJECT_STAGES) === null ? PROJECT_STAGES[str(d.stage)] : "",
    delivery: d.stage !== "ready" && MONTH.test(month) ? `${Number(month.slice(5))}/${month.slice(0, 4)}` : null,
    units: some(d.units),
    priceFrom: some(d.priceFrom),
    priceTo: some(d.priceTo),
    areaFrom: some(d.areaFrom),
    areaTo: some(d.areaTo),
    propertyTypes: strings(d.propertyTypes),
    amenities: strings(d.amenities),
    images: strings(d.images).filter(Boolean),
    location: parseLocation(d.location),
    contactPhone: str(d.contactPhone) || null,
    revision: int(d.revision) ?? 0,
    createdAt: millis(d.createdAt),
    removedBy: str(d.removedBy) || null,
    reviewReason: status === "approved" ? null : reviewText(d.review),
    fields: Object.fromEntries(FORM_FIELDS.filter((k) => !missing(d[k])).map((k) => [k, d[k]])),
  };
}

export const isProjectPublic = (p: PropertyProject) => p.status === "approved";
/** In the company's own list: everything but what it deleted itself. */
export const isProjectListed = (p: PropertyProject) => p.status !== "removed" || p.removedBy === "staff";
