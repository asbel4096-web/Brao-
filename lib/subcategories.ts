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
