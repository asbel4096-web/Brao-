import test from "node:test";
import assert from "node:assert/strict";
import {
  filterBySubcategory,
  NO_SUBCATEGORY,
  subcategoryDisplayName,
  subcategoriesOf,
} from "../../lib/subcategories";
import { categories } from "../../lib/categories";

const rows = [
  { id: "a", subcategory: "x" },
  { id: "b", subcategory: "y" },
  { id: "c" },
  { id: "d", subcategory: "" },
  { id: "e", subcategory: null },
];

test("empty filter returns all rows", () => {
  assert.equal(filterBySubcategory(rows, "").length, 5);
});
test("slug filter matches only that slug", () => {
  assert.deepEqual(filterBySubcategory(rows, "x").map((r) => r.id), ["a"]);
});
test("none filter returns legacy rows without subcategory", () => {
  assert.deepEqual(
    filterBySubcategory(rows, NO_SUBCATEGORY).map((r) => r.id),
    ["c", "d", "e"]
  );
});
test("display name resolves; unknown or absent slug gives '' (matches the app)", () => {
  const cat = categories.find((c) => subcategoriesOf(c.slug).length > 0)!;
  const sub = subcategoriesOf(cat.slug)[0];
  assert.equal(subcategoryDisplayName(cat.name, sub.slug), sub.name);
  assert.equal(subcategoryDisplayName(cat.name, "zzz"), "");
  assert.equal(subcategoryDisplayName(cat.name, undefined), "");
  assert.equal(subcategoryDisplayName(cat.name, null), "");
  // a slug from ANOTHER category is unknown here too
  const other = categories.find((c) => c.slug !== cat.slug && subcategoriesOf(c.slug).length > 0)!;
  assert.equal(subcategoryDisplayName(cat.name, subcategoriesOf(other.slug)[0].slug), "");
});
