import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { categories, findCategoryBySlug } from "../../lib/categories";
import { subcategoriesOf, subcategoryBySlug } from "../../lib/subcategories";
import { getCategoryConfig } from "../../lib/category-config";

// Run from the repo root (npm script), so cwd-relative paths are stable.
const FIXTURE_PATH = join(process.cwd(), "tests", "categories", "category_taxonomy.json");
const raw = readFileSync(FIXTURE_PATH, "utf8");
const fixture = JSON.parse(raw) as {
  version: number;
  categories: {
    slug: string;
    name: string;
    group: string;
    subcategories: { slug: string; name: string }[];
  }[];
};

// SHA-256 of the app fixture (LF-normalised), computed in app Task 1.
const FIXTURE_SHA256 =
  "ce8f2bcb999a28234ba3f83847f986398461ff43766cbd6b7e791f69ec6c8102";

// Expected field-key lists for the new categories (app Task 2, final state:
// no `negotiable`; `accessoryCategory` removed from the accessories form).
const NEW_PARTS = [
  "title", "compatibleBrand", "compatibleModel", "compatibleYear", "condition",
  "originalAftermarket", "description", "price", "city", "phone",
];
const EXPECTED_FIELDS: Record<string, string[]> = {
  "heavy-machinery": ["title", "brand", "model", "year", "operatingHours", "condition", "engineType", "operatingWeight", "description", "price", "city", "phone"],
  marine: ["title", "brand", "model", "year", "enginePower", "lengthMeters", "condition", "description", "price", "city", "phone"],
  "caravans-trailers": ["title", "brand", "model", "year", "condition", "axles", "loadCapacity", "lengthMeters", "description", "price", "city", "phone"],
  agricultural: ["title", "brand", "model", "year", "enginePower", "operatingHours", "condition", "description", "price", "city", "phone"],
  "number-plates": ["title", "plateNumber", "plateType", "plateCity", "description", "price", "phone"],
  "e-mobility": ["title", "brand", "model", "year", "condition", "batteryCapacity", "rangeKm", "topSpeed", "description", "price", "city", "phone"],
  "accessible-vehicles": ["title", "brand", "model", "condition", "year", "mileage", "bodyType", "engine", "fuel", "transmission", "color", "importSource", "registration", "vin", "customsStatus", "paintStatus", "inspectionStatus", "ownershipTransfer", "mechanicalCondition", "features", "modificationType", "modificationNotes", "description", "price", "city", "phone"],
  "workshop-equipment": ["title", "brand", "model", "condition", "technicalSpecs", "description", "price", "city", "phone"],
  "moto-bus-parts": NEW_PARTS,
  lighting: NEW_PARTS,
  "body-parts": NEW_PARTS,
  "suspension-brakes": NEW_PARTS,
};

test("fixture bytes match the app fixture hash", () => {
  const lf = raw.replace(/\r\n/g, "\n");
  assert.equal(createHash("sha256").update(lf, "utf8").digest("hex"), FIXTURE_SHA256);
});

test("categories equal the fixture (order, names, slugs, groups, subcategories)", () => {
  const actual = categories.map((c) => ({
    slug: c.slug,
    name: c.name,
    group: c.group,
    subcategories: (c.subcategories ?? []).map((s) => ({ slug: s.slug, name: s.name })),
  }));
  assert.deepEqual(actual, fixture.categories);
});

test("no category name or slug repeats; subcategory slugs/names unique per category; no label clashes across levels", () => {
  const names = new Set<string>();
  const slugs = new Set<string>();
  for (const c of categories) {
    assert.ok(!slugs.has(c.slug), `duplicate category slug ${c.slug}`);
    assert.ok(!names.has(c.name), `duplicate category name ${c.name}`);
    slugs.add(c.slug);
    names.add(c.name);
  }
  for (const c of categories) {
    const subSlugs = new Set<string>();
    const subNames = new Set<string>();
    for (const s of (c.subcategories ?? [])) {
      assert.ok(!subSlugs.has(s.slug), `duplicate subcategory slug ${c.slug}/${s.slug}`);
      assert.ok(!subNames.has(s.name), `duplicate subcategory name ${c.slug}/${s.name}`);
      assert.ok(!names.has(s.name), `subcategory name ${s.name} repeats a category name`);
      subSlugs.add(s.slug);
      subNames.add(s.name);
    }
  }
});

test("equipment group exists and number-plates is a normal category", () => {
  assert.ok(categories.some((c) => c.group === "equipment"));
  const plates = findCategoryBySlug("number-plates");
  assert.equal(plates?.name, "لوحات أرقام مميزة");
  assert.equal(plates?.group, "special");
});

test("new categories have the expected field keys", () => {
  for (const [slug, keys] of Object.entries(EXPECTED_FIELDS)) {
    assert.deepEqual(
      getCategoryConfig(slug).fields.map((f) => f.key),
      keys,
      slug
    );
    assert.equal(getCategoryConfig(slug).entityType, "listing", slug);
  }
});

test("number-plates has no condition; none of the new sets has negotiable", () => {
  const plateKeys = getCategoryConfig("number-plates").fields.map((f) => f.key);
  assert.ok(!plateKeys.includes("condition"));
  for (const slug of Object.keys(EXPECTED_FIELDS)) {
    assert.ok(!getCategoryConfig(slug).fields.some((f) => f.key === "negotiable"), slug);
  }
});

test("subcategory lookups", () => {
  assert.equal(subcategoriesOf("accessories").length, 7);
  assert.equal(subcategoriesOf("كماليات سيارات").length, 7);
  assert.deepEqual(subcategoriesOf("cars"), []);
  assert.deepEqual(subcategoriesOf("nope"), []);
  assert.equal(subcategoryBySlug("marine", "jet-skis")?.name, "دراجات مائية");
  assert.equal(subcategoryBySlug("marine", "missing"), undefined);
  assert.equal(subcategoryBySlug("nope", "other"), undefined);
});

test("existing categories keep their previous field sets", () => {
  assert.deepEqual(
    getCategoryConfig("oils").fields.map((f) => f.key),
    ["title", "oilBrand", "capacity", "oilType", "price", "city", "phone"]
  );
});
