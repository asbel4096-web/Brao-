// F07 — VIN-to-Part on the website: the same contract cases as the app.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  partFit, rankParts, brandVariants, arabicBrandName, normalizeForMatch, parseYears, partNameMatches,
  PART_CATEGORIES, COMPATIBILITY_FIELDS, PART_FITS, YEAR_MIN, YEAR_MAX, PARTS_SEARCH_LIMIT, PART_CATEGORY_VALUES,
} from "../../lib/parts-finder/match";

const root = join(__dirname, "..", "..", "..");
const k = JSON.parse(readFileSync(join(root, "contracts", "bratsho_contracts.json"), "utf8")).partsFinder;

test("contract cases: same verdict as the app", () => {
  for (const c of k.cases) assert.equal(partFit(c.part, c.car), c.level, c.name);
});

test("constants match the contract", () => {
  assert.deepEqual(PART_CATEGORIES, k.partCategories);
  assert.deepEqual(COMPATIBILITY_FIELDS, k.compatibilityFields);
  assert.deepEqual([...PART_FITS], k.levels);
  assert.deepEqual([YEAR_MIN, YEAR_MAX], k.yearRange);
  assert.equal(PARTS_SEARCH_LIMIT, k.searchLimit);
  assert.equal(PART_CATEGORY_VALUES.length, 16);
});

test("VIN makes map to the Arabic brand list", () => {
  assert.equal(arabicBrandName("TOYOTA"), "تويوتا");
  assert.ok(brandVariants("TOYOTA").includes("تويوتا"));
  assert.deepEqual(brandVariants("ماركة مجهولة"), ["ماركة مجهولة"]);
});

test("normalisation, years and part names", () => {
  assert.equal(normalizeForMatch("كامرى - إصدار ٢٠١٧"), "كامري اصدار 2017");
  assert.deepEqual(parseYears("2015 - 2020"), [2015, 2020]);
  assert.equal(parseYears("1890"), null);
  assert.equal(partNameMatches({ title: "فلتر زيت أصلي" }, "فلتر زيت"), true);
  assert.equal(partNameMatches({ title: "فلتر زيت أصلي" }, "رديتر"), false);
});

test("ranking: confirmed, partial, unknown; contradicting parts dropped", () => {
  const car = { brandNames: brandVariants("TOYOTA"), modelNames: ["Camry", "كامري"], year: 2017 };
  const items = [
    { id: "u", title: "فلتر", createdAt: { seconds: 9 } },
    { id: "p", title: "فلتر", compatibleCar: "تويوتا", createdAt: { seconds: 5 } },
    { id: "c", title: "فلتر", compatibleCar: "تويوتا كامري 2015-2020", createdAt: { seconds: 1 } },
    { id: "x", title: "فلتر", compatibleBrand: "نيسان" },
  ];
  assert.deepEqual(rankParts(items, car, "فلتر").map((r) => [r.listing.id, r.fit]), [["c", "confirmed"], ["p", "partial"], ["u", "unknown"]]);
});
