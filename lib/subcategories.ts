import { categories, type CategoryDef, type SubcategoryDef } from "./categories";

function findCategory(slugOrName: string): CategoryDef | undefined {
  return (
    categories.find((c) => c.slug === slugOrName) ??
    categories.find((c) => c.name === slugOrName)
  );
}

/** الأقسام الفرعية لقسم (بالـslug أو الاسم العربي). فارغة إن لم يوجد. */
export function subcategoriesOf(slugOrName: string): SubcategoryDef[] {
  return findCategory(slugOrName)?.subcategories ?? [];
}

/** قسم فرعي واحد بالـslug داخل قسم، أو undefined. */
export function subcategoryBySlug(
  slugOrName: string,
  subSlug: string
): SubcategoryDef | undefined {
  return subcategoriesOf(slugOrName).find((s) => s.slug === subSlug);
}

/** اسم القسم الفرعي للعرض؛ يعيد الـslug نفسه إن كان غير معروف، وnull إن لم يوجد. */
export function subcategoryDisplayName(
  slugOrName: string,
  subSlug: string | null | undefined
): string | null {
  if (!subSlug) return null;
  return subcategoryBySlug(slugOrName, subSlug)?.name ?? subSlug;
}

/** قيم مرشّح القسم الفرعي: "" = الكل، NO_SUBCATEGORY = بدون فئة فرعية، وإلا slug. */
export const NO_SUBCATEGORY = "__none__";

/** يطبّق مرشّح القسم الفرعي على صفوف محمّلة (عميل فقط، بلا استعلام). */
export function filterBySubcategory<T extends { subcategory?: unknown }>(
  rows: T[],
  subFilter: string
): T[] {
  if (!subFilter) return rows;
  if (subFilter === NO_SUBCATEGORY) {
    return rows.filter(
      (r) => typeof r.subcategory !== "string" || r.subcategory === ""
    );
  }
  return rows.filter((r) => r.subcategory === subFilter);
}
