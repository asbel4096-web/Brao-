import test from "node:test";
import assert from "node:assert/strict";
import {
  buildListingsQueryParts,
  shouldAutoFill,
  fieldDrivenFilterDefs,
  fieldDrivenSpecs,
  isFieldDriven,
  MAX_AUTO_FILLS,
  showLoadedOnlyHint,
  LOAD_ERROR_MESSAGE,
  LOAD_MORE_ERROR_MESSAGE,
} from "../../lib/listings-query";
import {
  getHomeBuckets,
  categoryNamesForBucket,
  PARTS_STATS_CATEGORIES,
} from "../../lib/category-mapping";
import {
  parseCategorySettings,
  visibleCategoryNames,
  visibleSubcategories,
  isCategoryVisible,
} from "../../lib/category-settings";
import { categories } from "../../lib/categories";
import { getCategoryConfig } from "../../lib/category-config";

test("query parts: marine/boats", () => {
  const p = buildListingsQueryParts({ categoryName: "مركبات بحرية", subcategory: "boats" });
  assert.deepEqual(p.wheres, [
    ["status", "==", "approved"],
    ["category", "in", ["marine", "مركبات بحرية"]],
    ["subcategory", "==", "boats"],
  ]);
  assert.deepEqual(p.orderBy, ["createdAt", "desc"]);
  assert.equal(p.limit, 20);
});

test("query parts: slug input resolves to the same pair", () => {
  const p = buildListingsQueryParts({ categoryName: "marine", subcategory: "boats" });
  assert.deepEqual(p.wheres[1], ["category", "in", ["marine", "مركبات بحرية"]]);
});

test("query parts: without a subcategory there is no subcategory where", () => {
  for (const sub of [undefined, null, ""]) {
    const p = buildListingsQueryParts({ categoryName: "مركبات بحرية", subcategory: sub });
    assert.equal(p.wheres.length, 2);
    assert.ok(!p.wheres.some((w) => w[0] === "subcategory"));
  }
});

test("query parts: no category -> only status (subcategory ignored)", () => {
  const p = buildListingsQueryParts({ categoryName: "", subcategory: "boats" });
  assert.deepEqual(p.wheres, [["status", "==", "approved"]]);
});

test("settings filter removes hidden categories and subcategories", () => {
  const s = parseCategorySettings([
    { id: "cs_marine", data: { kind: "category_settings", active: false } },
    {
      id: "cs_accessories",
      data: { kind: "category_settings", disabledSubcategories: ["screens"] },
    },
  ]);
  assert.ok(!visibleCategoryNames(s).includes("مركبات بحرية"));
  assert.ok(visibleCategoryNames(s).includes("كماليات سيارات"));
  assert.equal(isCategoryVisible("marine", s), false);
  const subs = visibleSubcategories("accessories", s).map((x) => x.slug);
  assert.ok(!subs.includes("screens"));
  assert.ok(subs.includes("audio"));
  // legacy: nothing configured -> everything visible
  assert.equal(visibleCategoryNames({}).length, categories.length);
});

test("getHomeBuckets includes equipment, titled and ordered after vehicles", () => {
  const b = getHomeBuckets();
  const eq = b.find((x) => x.bucket === "equipment");
  assert.ok(eq);
  assert.equal(eq!.title, "أحدث المعدات");
  assert.deepEqual(
    [...eq!.categoryNames].sort(),
    ["معدات ثقيلة وإنشائية", "معدات زراعية", "معدات ورش وفحص"].sort()
  );
  const order = b.map((x) => x.bucket);
  for (const v of ["cars", "motorcycles", "bicycles"]) {
    assert.ok(order.indexOf(v as never) < order.indexOf("equipment"), v);
  }
  assert.ok(order.indexOf("equipment") < order.indexOf("parts"));
  assert.deepEqual(categoryNamesForBucket("equipment").sort(), [...eq!.categoryNames].sort());
});

test("getHomeBuckets drops hidden categories (and empty buckets)", () => {
  const s = parseCategorySettings([
    { id: "cs_heavy-machinery", data: { active: false } },
    { id: "cs_agricultural", data: { active: false } },
    { id: "cs_workshop-equipment", data: { active: false } },
  ]);
  const b = getHomeBuckets(s);
  assert.ok(!b.some((x) => x.bucket === "equipment"));
  assert.ok(!b.flatMap((x) => x.categoryNames).includes("معدات زراعية"));
});

test("new vehicle-like categories stay in special, new parts in parts", () => {
  for (const slug of ["marine", "caravans-trailers", "number-plates", "e-mobility", "accessible-vehicles"]) {
    assert.equal(getCategoryConfig(slug).homeBucket, "special", slug);
  }
  for (const slug of ["moto-bus-parts", "lighting", "body-parts", "suspension-brakes"]) {
    assert.equal(getCategoryConfig(slug).homeBucket, "parts", slug);
  }
});

test("stats PARTS list has the 4 new names, not oils/tires", () => {
  for (const n of ["قطع غيار دراجات نارية وحافلات", "إضاءة السيارات", "قطع الهيكل الخارجي", "التعليق والفرامل"]) {
    assert.ok(PARTS_STATS_CATEGORIES.includes(n), n);
  }
  assert.ok(!PARTS_STATS_CATEGORIES.includes("زيوت ومواد مضافة"));
  assert.ok(!PARTS_STATS_CATEGORIES.includes("إطارات وجنوط"));
  assert.ok(PARTS_STATS_CATEGORIES.includes("كماليات سيارات"));
  assert.ok(PARTS_STATS_CATEGORIES.length <= 30);
});

test("auto-fill is capped at 3 pages with client filters, unbounded-by-cap otherwise", () => {
  const base = { visibleCount: 2, hasMore: true, loading: false };
  assert.equal(shouldAutoFill({ ...base, clientFiltersActive: true, autoFills: MAX_AUTO_FILLS - 1 }), true);
  assert.equal(shouldAutoFill({ ...base, clientFiltersActive: true, autoFills: MAX_AUTO_FILLS }), false);
  assert.equal(shouldAutoFill({ ...base, clientFiltersActive: false, autoFills: 99 }), true);
  assert.equal(shouldAutoFill({ ...base, clientFiltersActive: false, autoFills: 0, loading: true }), false);
  assert.equal(shouldAutoFill({ ...base, clientFiltersActive: false, autoFills: 0, hasMore: false }), false);
  assert.equal(shouldAutoFill({ ...base, visibleCount: 8, clientFiltersActive: false, autoFills: 0 }), false);
  assert.equal(MAX_AUTO_FILLS, 3);
});

test("field-driven filters come from category fields", () => {
  assert.equal(isFieldDriven("marine"), true);
  assert.equal(isFieldDriven("cars"), false);
  assert.deepEqual(fieldDrivenFilterDefs("cars"), []);
  const heavy = fieldDrivenFilterDefs("heavy-machinery");
  assert.deepEqual(heavy.map((f) => f.key), ["year", "condition", "engineType"]);
  assert.equal(heavy.find((f) => f.key === "year")!.type, "number");
  assert.deepEqual(heavy.find((f) => f.key === "engineType")!.options, ["ديزل", "بنزين", "كهربائي", "هجين"]);
  const plates = fieldDrivenFilterDefs("number-plates").map((f) => f.key);
  assert.deepEqual(plates, ["plateType"]);
  const parts = fieldDrivenFilterDefs("lighting").map((f) => f.key);
  assert.deepEqual(parts, ["condition", "originalAftermarket"]);
  // every new category yields at least one filter
  for (const s of ["marine", "caravans-trailers", "agricultural", "e-mobility", "accessible-vehicles", "workshop-equipment", "moto-bus-parts", "body-parts", "suspension-brakes"]) {
    assert.ok(fieldDrivenFilterDefs(s).length > 0, s);
  }
});

test("field-driven specs show only filled field values", () => {
  const specs = fieldDrivenSpecs("marine", {
    title: "قارب",
    price: 5000,
    city: "طرابلس",
    brand: "Yamaha",
    year: 2019,
    enginePower: 150,
    lengthMeters: 0,
    condition: "",
  });
  assert.deepEqual(
    specs.map((s) => [s.key, s.value]),
    [["brand", "Yamaha"], ["year", "2019"], ["enginePower", "150"]]
  );
  assert.deepEqual(fieldDrivenSpecs("cars", { year: 2020 }), []);
  assert.deepEqual(fieldDrivenSpecs("marine", {}), []);
});

test("auto-fill never retries after a failed fetch", () => {
  assert.equal(
    shouldAutoFill({ visibleCount: 0, hasMore: true, loading: false, clientFiltersActive: false, autoFills: 0, failed: true }),
    false
  );
});

test("loaded-only hint shows with client filters or a non-default sort", () => {
  assert.equal(showLoadedOnlyHint({ clientFiltersActive: false, sort: "newest" }), false);
  assert.equal(showLoadedOnlyHint({ clientFiltersActive: true, sort: "newest" }), true);
  assert.equal(showLoadedOnlyHint({ clientFiltersActive: false, sort: "price_asc" }), true);
  assert.equal(showLoadedOnlyHint({ clientFiltersActive: false, sort: "price_desc" }), true);
});

test("public error messages are fixed Arabic strings", () => {
  assert.equal(LOAD_ERROR_MESSAGE, "تعذّر تحميل الإعلانات، حاول مرة أخرى");
  assert.equal(LOAD_MORE_ERROR_MESSAGE, "تعذّر تحميل المزيد");
});
