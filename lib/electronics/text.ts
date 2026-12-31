/** Names and labels of the electronics pages, the same words as in the app. Pure code. */
import { WARRANTY_TYPES, specRows, unitLabel, type Brand, type Category, type Listing, type Store } from "./core";
import { SORTS, specRange, type Query } from "./query";

export const CONDITION_LABELS: Record<string, string> = { new: "جديد", used: "مستعمل" };
export const SELLER_LABELS: Record<string, string> = { individual: "فرد", store: "متجر" };
export const WARRANTY_FILTER_LABELS: Record<string, string> = { any: "بضمان", store: "ضمان من المتجر", agent: "ضمان من الوكيل" };
export const MONTHS_LABELS: Record<string, string> = { 3: "3 أشهر فأكثر", 6: "6 أشهر فأكثر", 12: "سنة فأكثر", 24: "سنتان فأكثر" };
export const DAYS_LABELS: Record<string, string> = { 1: "آخر 24 ساعة", 7: "آخر 7 أيام", 30: "آخر 30 يوماً" };
export const SORT_LABELS = Object.fromEntries(Object.entries(SORTS).map(([k, s]) => [k, s.label]));
export const FORM_WARRANTY_LABELS: Record<string, string> = { none: "بدون ضمان", store: "ضمان المتجر", agent: "ضمان الوكيل" };

/** «Apple iPhone 13»: the company as the seller wrote it when it is not in the list, and the model. */
export const makerLine = (l: Pick<Listing, "brandName" | "brandText" | "model">) => [l.brandText || l.brandName, l.model].filter(Boolean).join(" ");
export const sellerLine = (l: Pick<Listing, "sellerType" | "storeName">) => (l.sellerType === "store" ? l.storeName || "متجر" : "بائع فرد");

export const STATUS_LABELS: Record<string, string> = {
  pending: "قيد المراجعة", approved: "منشور", changesRequested: "يحتاج تعديلاً", rejected: "مرفوض",
  paused: "مخفي", expired: "منتهي", sold: "تم البيع", removed: "محذوف",
};
export const statusLabel = (status: string, removedBy: string | null) =>
  status === "removed" && removedBy === "staff" ? "أزالته الإدارة" : STATUS_LABELS[status] ?? status;

const SITE = "https://www.bratshocar.com";
export const listingPath = (id: string) => `/electronics/${encodeURIComponent(id)}`;
/** The address of a store: its readable name when it has one. Both keep working. */
export const storePath = (s: Pick<Store, "uid" | "slug">) =>
  s.slug ? `/electronics/s/${s.slug}` : `/electronics/store/${encodeURIComponent(s.uid)}`;
/** The address people print and share: always the real site, also from a preview of it. */
export const storeLink = (s: Pick<Store, "uid" | "slug">) => SITE + storePath(s);
export const listingLink = (id: string) => SITE + listingPath(id);

/** «ضمان من المتجر: 6 شهر» */
export function warrantyText(w: Listing["warranty"]): string {
  if (w.type === "none" || !WARRANTY_TYPES.includes(w.type)) return "بدون ضمان";
  const by = w.type === "store" ? "ضمان من المتجر" : "ضمان الوكيل";
  return w.months ? `${by}: ${w.months} شهر` : by;
}

/** Rows of the details page. */
export function detailRows(l: Listing, category: Category | null, brand: Brand | null): { label: string; value: string }[] {
  const sub = category?.subcategories.find((s) => s.id === l.subcategoryId);
  const rows: [string, string | null | undefined][] = [
    ["التصنيف", category?.nameAr],
    ["النوع", sub?.nameAr],
    ["الشركة المصنعة", l.brandText ?? brand?.nameAr ?? l.brandName],
    ["الموديل", l.model],
    ...(category ? specRows(category, l.specs, "ar").map((r): [string, string] => [r.label, r.value]) : []),
    ["الضمان", warrantyText(l.warranty)],
    ["الفاتورة", l.hasInvoice ? "متوفرة" : "غير متوفرة"],
  ];
  return rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

const rangeText = (min: string | null, max: string | null) =>
  min && max ? `${min} – ${max}` : min ? `من ${min}` : `حتى ${max}`;

export interface FilterRow { label: string; params: string[] }
/** The filters in use, each with the link names that take it off. The category has its own place. */
export function filterRows(q: Query, category: Category | null, brands: readonly Brand[], price: (n: number) => string): FilterRow[] {
  const rows: FilterRow[] = [];
  const add = (label: string | undefined, ...params: string[]) => void rows.push({ label: label ?? "مواصفة أخرى", params });
  if (q.text) add(`«${q.text}»`, "q");
  if (q.brand) add(q.brand === "other" ? "شركة أخرى" : brands.find((b) => b.id === q.brand)?.nameAr ?? "شركة أخرى", "brand");
  if (q.model) add(`الموديل: ${q.model}`, "model");
  if (q.city) add(q.city, "city");
  if (q.priceMin !== undefined || q.priceMax !== undefined) {
    add(rangeText(q.priceMin === undefined ? null : price(q.priceMin), q.priceMax === undefined ? null : price(q.priceMax)), "priceMin", "priceMax");
  }
  if (q.seller) add(`البائع: ${SELLER_LABELS[q.seller]}`, "seller");
  if (q.warranty) add([WARRANTY_FILTER_LABELS[q.warranty], q.months && MONTHS_LABELS[q.months]].filter(Boolean).join(" · "), "warranty", "months");
  if (q.tradeIn) add("يقبل الاستبدال", "tradeIn");
  if (q.days) add(DAYS_LABELS[q.days], "days");
  for (const [key, value] of Object.entries(q.specs)) {
    const f = category?.fields.find((x) => x.key === key);
    const range = specRange(value);
    const unit = f?.unit ? ` ${unitLabel(f.unit, "ar")}` : "";
    const text = !f ? undefined
      : range ? `${f.labelAr}: ${rangeText(range.min === null ? null : `${range.min}`, range.max === null ? null : `${range.max}`)}${unit}`
      : f.type === "bool" ? f.labelAr
      : f.options.length === 0 ? `${f.labelAr}: ${value}${unit}`
      : `${f.labelAr}: ${value.split(",").map((id) => f.options.find((o) => o.id === id)?.ar).filter(Boolean).join("، ") || "خيار آخر"}`;
    add(text, `s.${key}`);
  }
  return rows;
}
