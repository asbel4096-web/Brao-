import { categories, type SubcategoryDef } from "./categories";
import { subcategoriesOf } from "./subcategories";

/**
 * إعدادات الأدمن لقسم (مطابقة للتطبيق lib/features/categories/category_settings.dart):
 * مستندات `taxonomy/cs_<slug>` بـ `kind:'category_settings'`.
 *  - active: إظهار/إخفاء القسم (افتراضي true).
 *  - order: ترتيب العرض (null = موضع البذرة).
 *  - disabledSubcategories: فئات فرعية أخفاها الأدمن.
 * دوال نقيّة (بلا Firebase) لتُختبر في tests/categories.
 */
export interface CategorySettings {
  slug: string;
  active: boolean;
  order: number | null;
  disabledSubcategories: string[];
}

export type CategorySettingsMap = Record<string, CategorySettings>;

export const CATEGORY_SETTINGS_KIND = "category_settings";

/** يبني الخريطة من مستندات taxonomy (الـslug من الحقل، وإلا من المعرّف cs_<slug>). */
export function parseCategorySettings(
  docs: { id: string; data: Record<string, unknown> }[]
): CategorySettingsMap {
  const out: CategorySettingsMap = {};
  for (const d of docs) {
    const m = d.data ?? {};
    const slug =
      typeof m.slug === "string" && m.slug.length > 0
        ? m.slug
        : d.id.startsWith("cs_")
        ? d.id.substring(3)
        : d.id;
    const raw = m.disabledSubcategories;
    out[slug] = {
      slug,
      active: m.active !== false,
      order: typeof m.order === "number" ? Math.trunc(m.order) : null,
      disabledSubcategories: Array.isArray(raw)
        ? raw.filter((x): x is string => typeof x === "string")
        : [],
    };
  }
  return out;
}

function slugOf(slugOrName: string): string | undefined {
  return (
    categories.find((c) => c.slug === slugOrName) ??
    categories.find((c) => c.name === slugOrName)
  )?.slug;
}

/** هل القسم ظاهر (لم يُخفه الأدمن)؟ */
export function isCategoryVisible(
  slugOrName: string,
  settings: CategorySettingsMap
): boolean {
  const slug = slugOf(slugOrName);
  if (!slug) return false;
  return settings[slug]?.active !== false;
}

/** أسماء الأقسام الظاهرة بترتيب الأدمن (order الإعدادات ثم موضع البذرة). */
export function visibleCategoryNames(settings: CategorySettingsMap): string[] {
  return categories
    .map((c, i) => ({ c, i, s: settings[c.slug] }))
    .filter((x) => x.s?.active !== false)
    .map((x) => ({ name: x.c.name, order: x.s?.order ?? x.i, i: x.i }))
    .sort((a, b) => a.order - b.order || a.i - b.i)
    .map((x) => x.name);
}

/** الفئات الفرعية الظاهرة لقسم (بعد استبعاد ما أخفاه الأدمن). */
export function visibleSubcategories(
  slugOrName: string,
  settings: CategorySettingsMap
): SubcategoryDef[] {
  const slug = slugOf(slugOrName);
  if (!slug) return [];
  const disabled = settings[slug]?.disabledSubcategories ?? [];
  return subcategoriesOf(slug).filter((s) => !disabled.includes(s.slug));
}
