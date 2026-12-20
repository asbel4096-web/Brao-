// F04 — Libyan market filters on the website: chips, cities, saved search, alert matching.
import test from "node:test";
import assert from "node:assert/strict";
import { matchesTraits, matchesCities, singleCity, parseList, OTHER_CITIES_TOKEN } from "../../lib/libya-filters";
import { buildSavedSearch } from "../../lib/saved-search";
import { matchesAlert } from "../../lib/search-alert-match";
import type { Listing, SearchAlert } from "../../lib/types";

const L = (id: string, city: string, extra: Record<string, unknown> = {}) =>
  ({ id, title: "كامري", brand: "تويوتا", model: "كامري", price: 50000, category: "سيارات", city, ...extra }) as unknown as Listing;
const a = L("a", "طرابلس", { inspectionStatus: "مفحوصة", sellerKind: "showroom", importSource: "أمريكي" });
const b = L("b", "سبها", { inspectionStatus: "غير مفحوصة", sellerKind: "personal", importSource: "محلي" });
const c = L("c", "غريان", { mechanicalCondition: "تحتاج صيانة", ownershipTransfer: "جاهزة للنقل" });
const d = L("d", "بنغازي");
const all = [a, b, c, d];
const ids = (traits: string[], cities: string[] = []) =>
  all.filter((l) => matchesTraits(l, traits) && matchesCities(l, cities)).map((l) => (l as any).id);

test("each car-state chip matches its field; missing importSource is not «imported»", () => {
  assert.deepEqual(ids(["inspected"]), ["a"]);
  assert.deepEqual(ids(["notInspected"]), ["b"]);
  assert.deepEqual(ids(["transferReady"]), ["c"]);
  assert.deepEqual(ids(["needsMaintenance"]), ["c"]);
  assert.deepEqual(ids(["showroom"]), ["a"]);
  assert.deepEqual(ids(["personal"]), ["b"]);
  assert.deepEqual(ids(["local"]), ["b"]);
  assert.deepEqual(ids(["imported"]), ["a"]);
});

test("same field = any, different fields = all; none = everything", () => {
  assert.deepEqual(ids(["inspected", "notInspected"]), ["a", "b"]);
  assert.deepEqual(ids(["inspected", "personal"]), []);
  assert.deepEqual(ids([]), ["a", "b", "c", "d"]);
});

test("several cities; «باقي المدن» = outside the ten", () => {
  assert.deepEqual(ids([], ["طرابلس", "سبها"]), ["a", "b"]);
  assert.deepEqual(ids([], [OTHER_CITIES_TOKEN]), ["c"]);
  assert.equal(singleCity(["سبها"]), "سبها");
  assert.equal(singleCity(["سبها", "سرت"]), null);
  assert.equal(singleCity([OTHER_CITIES_TOKEN]), null);
  assert.deepEqual(parseList("طرابلس, __other__,,"), ["طرابلس", "__other__"]);
});

test("saved search: only what was chosen; unknown chips dropped; empty search not saved", () => {
  const s = buildSavedSearch({
    query: " كامري ", category: "سيارات", brand: "", city: "", cities: ["طرابلس", "طرابلس"],
    traits: ["inspected", "hack"], minPrice: "", maxPrice: "60000",
  })!;
  assert.deepEqual(s, { query: "كامري", category: "سيارات", cities: ["طرابلس"], traits: ["inspected"], priceTo: 60000 });
  assert.equal(buildSavedSearch({ query: "", category: "", brand: "", city: "", cities: [], traits: [], minPrice: "", maxPrice: "" }), null);
});

test("alerts saved on the app (slug category) and here match the same listings", () => {
  const fromApp = { id: "x", userId: "u", isActive: true, category: "cars", query: "كامري", cities: ["طرابلس", OTHER_CITIES_TOKEN], traits: ["inspected"] } as SearchAlert;
  assert.deepEqual(all.filter((l) => matchesAlert(l, fromApp)).map((l) => (l as any).id), ["a"]);
  const old = { id: "y", userId: "u", isActive: true, city: "سبها" } as SearchAlert; // pre-F04 alert unchanged
  assert.deepEqual(all.filter((l) => matchesAlert(l, old)).map((l) => (l as any).id), ["b"]);
});
