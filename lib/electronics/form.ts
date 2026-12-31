/** The add and edit form, step by step. Same steps, rules and texts as the app's ElectronicsForm. Pure code. */
import { LIMITS, STORE_LIMITS, validateListing, type Brand, type Category, type CategoryField, type Doc, type Errors, type Listing } from "./core";

/** Steps with fields: device, details, price and contact, photos and proof. The review step comes after them. */
export const FORM_STEPS = 4;
const STEPS = [
  ["categoryId", "subcategoryId", "brandId", "brandText", "model", "condition"],
  ["title", "description", "warranty", "specs"],
  ["price", "negotiable", "acceptsTradeIn", "city", "district", "contact", "contactPhone"],
  ["images", "hasInvoice", "invoicePaths", "imei", "serial"],
];

/** The private document of a listing. Only its owner and staff can read it. */
export interface Private { contactPhone: string | null; imei: string | null; serial: string | null; invoicePaths: string[] }

export interface Form {
  /** Chosen here and kept, so sending twice never makes two listings. */
  listingId: string;
  /** The listing before the edit; null for a new one. */
  stored: Doc | null;
  /** Names and types of the server payload, without files. */
  fields: Doc;
  /** Links, or "local:…" keys of files not uploaded yet; the first is the cover. */
  photos: string[];
  /** Places in Storage, or "local:…" keys. */
  invoices: string[];
}

export const isLocalFile = (key: string) => key.startsWith("local:");
const map = (v: unknown): Doc => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Doc) : {});
const blank = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && v.length === 0);

export const emptyForm = (listingId: string): Form => ({ listingId, stored: null, fields: {}, photos: [], invoices: [] });
export const isEmptyForm = (f: Form) => Object.keys(f.fields).length + f.photos.length + f.invoices.length === 0;

export function formOf(l: Listing, p: Private): Form {
  const all: Doc = {
    title: l.title, description: l.description, categoryId: l.categoryId, subcategoryId: l.subcategoryId, brandId: l.brandId,
    brandText: l.brandText, model: l.model, condition: l.condition, price: l.price, negotiable: l.negotiable,
    acceptsTradeIn: l.acceptsTradeIn, warranty: l.warranty, hasInvoice: l.hasInvoice, specs: l.specs, city: l.city,
    district: l.district, contact: l.contact, contactPhone: p.contactPhone, imei: p.imei, serial: p.serial,
  };
  const fields = Object.fromEntries(Object.entries(all).filter(([, v]) => v !== null));
  return { listingId: l.id, stored: { ...fields, images: l.images, invoicePaths: p.invoicePaths }, fields, photos: l.images, invoices: p.invoicePaths };
}

export const showsNumber = (f: Form) => map(f.fields.contact).phone === true || map(f.fields.contact).whatsapp === true;

/**
 * `field` may be a part: `specs.<key>`, `contact.<part>`. Empty values are removed. Another category takes away
 * what was chosen from the old one.
 */
export function setField(form: Form, field: string, value: unknown): Form {
  const fields = { ...form.fields };
  const dot = field.indexOf(".");
  if (dot > 0) {
    const whole = field.slice(0, dot);
    const part = field.slice(dot + 1);
    const m = { ...map(fields[whole]) };
    if (blank(value) || (value === false && whole === "contact")) delete m[part];
    else m[part] = value;
    if (Object.keys(m).length === 0) delete fields[whole];
    else fields[whole] = m;
    return { ...form, fields };
  }
  if (field === "categoryId" && value !== fields.categoryId) {
    for (const f of ["subcategoryId", "brandId", "brandText", "specs"]) delete fields[f];
  }
  if (field === "brandId" && value !== "other") delete fields.brandText;
  if (blank(value)) delete fields[field];
  else fields[field] = value;
  return { ...form, fields };
}

export const stepOf = (field: string) => Math.max(0, STEPS.findIndex((s) => s.includes(field.split(".")[0])));
/** Is this field asked for with this condition? */
export const appliesTo = (f: CategoryField, condition: unknown) => f.active && !(f.usedOnly && condition === "new");

/** Equal as the server compares them: "off", "not filled in" and "absent" are the same. */
function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => x === b[i]);
  const isMap = (v: unknown) => typeof v === "object" && v !== null && !Array.isArray(v);
  if (isMap(a) || isMap(b)) {
    const x = map(a);
    const y = map(b);
    return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => same(x[k], y[k]));
  }
  const none = (v: unknown) => blank(v) || v === false;
  if (none(a) || none(b)) return none(a) && none(b);
  return typeof a === "string" && typeof b === "string" ? a.trim() === b.trim() : a === b;
}

/** What the server gets, once every file has its link in `links`. */
export function formPayload(form: Form, category: Category | null, links: Record<string, string> = {}): Doc {
  const { fields, stored } = form;
  const c = map(fields.contact);
  const shown = showsNumber(form);
  const invoice = fields.hasInvoice === true;
  const sameKind = stored !== null && stored.categoryId === fields.categoryId && stored.condition === fields.condition;
  const before = map(stored?.specs);
  const link = (k: string) => links[k] ?? k;
  return {
    ...fields,
    warranty: fields.warranty ?? { type: "none", months: null },
    // What belongs to a used item is kept in the form while "new" is chosen, but not sent.
    specs: Object.fromEntries(Object.entries(map(fields.specs)).filter(([k, v]) =>
      category === null || category.fields.some((f) => f.key === k && appliesTo(f, fields.condition)) || (sameKind && same(before[k], v)))),
    contact: { phone: c.phone === true, whatsapp: c.whatsapp === true, from: shown ? c.from ?? null : null, to: shown ? c.to ?? null : null },
    hasInvoice: invoice,
    images: form.photos.map(link),
    invoicePaths: invoice ? form.invoices.map(link) : [],
  };
}

/** Problems of the whole form: field → code. Files not uploaded yet count as good ones. */
export function formErrors(form: Form, category: Category | null, brand: Brand | null): Errors {
  const links = Object.fromEntries(form.photos.filter(isLocalFile).map((k, i) => [k, `https://local/${i}`]));
  return validateListing(formPayload(form, category, links), { category, brand, stored: form.stored });
}

/** Names of the fields that an edit changed, as the server will see them. */
export function changedFields(form: Form, category: Category | null): string[] {
  const before = form.stored;
  if (!before) return [];
  const now = formPayload(form, category);
  return [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((k) => !same(before[k], now[k]));
}

/** After a field changes: its own refusals go, and those that depend on other fields. */
export function withoutRefusals(errors: Errors, field: string): Errors {
  const whole = field.split(".")[0];
  return Object.fromEntries(Object.entries(errors).filter(([k, code]) =>
    k !== field && k !== whole && !(field === whole && k.startsWith(`${whole}.`)) && !code.startsWith("contains_") && code !== "not_applicable"));
}

/** What was typed as a number; null when it is not one. Any digits, and «٫» or «,» as the decimal point. */
export function parseAmount(typed: string): number | null {
  const s = typed.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[\s٬]/g, "").replace(/٫/g, ".").replace(/,(?=\d{3}(?:\D|$))/g, "").replace(/,/g, ".");
  return /^\d+(?:\.\d*)?$|^\.\d+$/.test(s) ? Number(s) : null;
}
/** A number as people type it, with one leading plus at most. */
export const parsePhone = (typed: string) => {
  const s = typed.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
  return (s.trim().startsWith("+") ? "+" : "") + s.replace(/\D/g, "");
};

/** What to tell the user about a problem of `field`. */
export function errorText(field: string, code: string): string {
  const min: Record<string, number> = { title: LIMITS.titleMin, description: LIMITS.descriptionMin };
  switch (code) {
    case "required": return field === "images" ? "أضف صورة واحدة على الأقل" : "مطلوب";
    case "too_short": return `اكتب ${min[field] ?? 1} حرفاً على الأقل`;
    case "too_long": return "النص أطول من المسموح";
    case "too_many": return "عدد الصور أكبر من المسموح";
    case "out_of_range": return "القيمة خارج الحد المسموح";
    case "not_applicable": return "لا ينطبق على هذا النوع";
    case "contains_imei": return "احذف رقم IMEI من هنا. اكتبه في خانته الخاصة، فهي لا تظهر لأحد.";
    case "contains_serial": return "احذف الرقم التسلسلي من هنا. يراه كل من يفتح الإعلان.";
    case "contains_phone": return "اخترت إخفاء رقمك، وهو مكتوب هنا. احذفه أو فعّل إظهار الرقم.";
  }
  switch (field) {
    case "imei": return "رقم IMEI من 15 رقماً. اطلب *#06# في الهاتف لتراه.";
    case "contactPhone": return "اكتب رقماً صحيحاً، مثل 0912345678";
    case "contact": return "اختر وقت البداية ووقت النهاية";
    case "categoryId": case "subcategoryId": case "brandId": return "لم يعد هذا الخيار متاحاً. اختر غيره.";
    default: return "قيمة غير صالحة";
  }
}

export function storeErrorText(field: string, code: string): string {
  if (code === "reserved") return "هذا الاسم محجوز. اختر اسم متجرك أنت.";
  if (code === "too_short") return field === "name" ? `اكتب ${STORE_LIMITS.nameMin} حرفاً على الأقل` : "النص قصير جداً";
  if (code === "contains_imei") return "احذف رقم IMEI من هنا";
  if ((field === "logo" || field === "cover") && code === "invalid") return "تعذّر قبول هذه الصورة. اختر غيرها.";
  if (field === "phone" || field === "whatsapp") return errorText("contactPhone", code);
  return errorText(field, code);
}
