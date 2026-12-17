import { categories } from "./categories";
import { getCategoryConfig } from "./category-config";

/**
 * استعلام صفحة الإعلانات من الخادم (يطابق pageApproved في التطبيق):
 *   status == approved
 *   category in [slug, الاسم العربي]   (الإعلانات القديمة قد تخزّن أيّاً منهما)
 *   subcategory == <slug>              (فقط عند اختيار chip)
 *   orderBy createdAt desc, limit 20
 * الفهارس المستخدمة موجودة في firestore.indexes.json (status,category,createdAt)
 * و(status,category,subcategory,createdAt). دوال نقيّة بلا Firebase لتُختبر.
 */

export type WhereOp = "==" | "in";
export type WhereClause = [string, WhereOp, unknown];

export interface ListingsQueryParts {
  wheres: WhereClause[];
  orderBy: ["createdAt", "desc"];
  limit: number;
}

export const LISTINGS_PAGE_SIZE = 20;
/** أقصى صفحات تعبئة تلقائية بعد كل تغيير فلتر/فئة عند وجود فلاتر عميل (مثل التطبيق). */
export const MAX_AUTO_FILLS = 3;
/** نملأ تلقائياً فقط إن كانت النتائج الظاهرة أقل من هذا العدد. */
export const MIN_VISIBLE_BEFORE_AUTOFILL = 8;

export function buildListingsQueryParts(args: {
  categoryName?: string | null;
  subcategory?: string | null;
}): ListingsQueryParts {
  const wheres: WhereClause[] = [["status", "==", "approved"]];
  const raw = (args.categoryName ?? "").trim();
  if (raw) {
    const cat =
      categories.find((c) => c.slug === raw) ??
      categories.find((c) => c.name === raw);
    wheres.push(["category", "in", cat ? [cat.slug, cat.name] : [raw]]);
    const sub = (args.subcategory ?? "").trim();
    if (sub) wheres.push(["subcategory", "==", sub]);
  }
  return {
    wheres,
    orderBy: ["createdAt", "desc"],
    limit: LISTINGS_PAGE_SIZE,
  };
}

/**
 * هل نجلب صفحة إضافية تلقائياً؟ بلا فلاتر عميل: نعبّئ حتى تمتلئ الشاشة.
 * معها: سقف MAX_AUTO_FILLS ثم يدوي فقط («تحميل المزيد») — لا نمسح القسم كله أبداً.
 */
export function shouldAutoFill(s: {
  visibleCount: number;
  hasMore: boolean;
  loading: boolean;
  clientFiltersActive: boolean;
  autoFills: number;
  /** فشل آخر جلب: لا إعادة محاولة تلقائية (المستخدم يعيد يدوياً). */
  failed?: boolean;
}): boolean {
  if (s.loading || !s.hasMore || s.failed) return false;
  if (s.visibleCount >= MIN_VISIBLE_BEFORE_AUTOFILL) return false;
  return !s.clientFiltersActive || s.autoFills < MAX_AUTO_FILLS;
}

/** تلميح «الفلاتر على المحمَّل فقط»: عند فلاتر عميل أو ترتيب غير الافتراضي (الترتيب يعمل على الصفحات المحمَّلة). */
export function showLoadedOnlyHint(s: {
  clientFiltersActive: boolean;
  sort: string;
}): boolean {
  return s.clientFiltersActive || s.sort !== "newest";
}

export const LOAD_ERROR_MESSAGE = "تعذّر تحميل الإعلانات، حاول مرة أخرى";
export const LOAD_MORE_ERROR_MESSAGE = "تعذّر تحميل المزيد";

/* ---------- فلاتر/مواصفات مشتقّة من حقول القسم (الأقسام الجديدة) ---------- */

/** الأقسام الـ12 الجديدة: فلاترها ومواصفاتها تُشتقّ من حقول category-config لا من الدلو. */
export const FIELD_DRIVEN_SLUGS: ReadonlySet<string> = new Set([
  "heavy-machinery",
  "marine",
  "caravans-trailers",
  "agricultural",
  "number-plates",
  "e-mobility",
  "accessible-vehicles",
  "workshop-equipment",
  "moto-bus-parts",
  "lighting",
  "body-parts",
  "suspension-brakes",
]);

export interface FieldFilterDef {
  key: string;
  label: string;
  type: "select" | "number";
  options?: string[];
}

export function isFieldDriven(slugOrName: string): boolean {
  const cat =
    categories.find((c) => c.slug === slugOrName) ??
    categories.find((c) => c.name === slugOrName);
  return !!cat && FIELD_DRIVEN_SLUGS.has(cat.slug);
}

/** فلاتر القسم من حقوله: كل select له خيارات + السنة (≥). مثل التطبيق (select فقط + السنة). */
export function fieldDrivenFilterDefs(slugOrName: string): FieldFilterDef[] {
  if (!isFieldDriven(slugOrName)) return [];
  const out: FieldFilterDef[] = [];
  const seen = new Set<string>();
  for (const f of getCategoryConfig(slugOrName).fields) {
    if (seen.has(f.key)) continue;
    if (f.type === "select" && f.options && f.options.length > 0) {
      out.push({ key: f.key, label: f.label, type: "select", options: f.options });
      seen.add(f.key);
    } else if (f.type === "year") {
      out.push({ key: f.key, label: f.label, type: "number" });
      seen.add(f.key);
    }
  }
  return out;
}

const SPEC_SKIP_KEYS = new Set([
  "title",
  "description",
  "price",
  "city",
  "phone",
  "technicalSpecs",
  "modificationNotes",
]);

/** مواصفات صفحة التفاصيل للأقسام الجديدة من حقولها (لا حقل فارغ). */
export function fieldDrivenSpecs(
  slugOrName: string,
  data: Record<string, unknown>
): { key: string; label: string; value: string }[] {
  if (!isFieldDriven(slugOrName)) return [];
  const out: { key: string; label: string; value: string }[] = [];
  const seen = new Set<string>();
  for (const f of getCategoryConfig(slugOrName).fields) {
    if (SPEC_SKIP_KEYS.has(f.key) || seen.has(f.key)) continue;
    const v = data[f.key];
    let value = "";
    if (typeof v === "string") value = v.trim();
    else if (typeof v === "number") value = Number.isFinite(v) && v > 0 ? String(v) : "";
    else if (Array.isArray(v))
      value = v.filter((x) => typeof x === "string" && x.trim()).join("، ");
    if (!value) continue;
    seen.add(f.key);
    out.push({ key: f.key, label: f.label, value });
  }
  return out;
}
