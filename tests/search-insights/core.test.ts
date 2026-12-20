// F03 — zero-result search analytics: normalization, request validation, aggregation.
import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeQuery, parseLogBody, parseWindow, aggregate, toCsv, LOG_RETENTION_DAYS, WINDOWS_DAYS, type StoredLog,
} from "../../lib/search-insights/core";

const NOW = Date.UTC(2026, 11, 21, 12);
const D = 86_400_000;

test("normalization groups Arabic spellings, case, spaces and digits", () => {
  assert.equal(normalizeQuery("  هيونداي   النترا "), "هيونداي النترا");
  assert.equal(normalizeQuery("أوبل"), normalizeQuery("اوبل"));
  assert.equal(normalizeQuery("إلنترا"), normalizeQuery("النترا"));
  assert.equal(normalizeQuery("مرسيدس"), normalizeQuery("مَرْسِيدِس"));
  assert.equal(normalizeQuery("تويوتــا"), "تويوتا");
  assert.equal(normalizeQuery("كيا سيراتو ٢٠١٨"), "كيا سيراتو 2018");
  assert.equal(normalizeQuery("سيارة"), normalizeQuery("سياره"));
  assert.equal(normalizeQuery("مستشفى"), normalizeQuery("مستشفي"));
  assert.equal(normalizeQuery("BMW X5"), "bmw x5");
  assert.equal(normalizeQuery("<script>!!"), "script");
});

test("only zero-result searches of 2–80 characters are logged", () => {
  assert.equal(parseLogBody({ query: "a" }), null);
  assert.equal(parseLogBody({ query: "x".repeat(81) }), null);
  assert.equal(parseLogBody({ query: "تويوتا", resultCount: 3 }), null);
  assert.equal(parseLogBody({ query: "!!" }), null);
  assert.equal(parseLogBody(null), null);
  const e = parseLogBody({ query: "تويوتا", resultCount: 0 })!;
  assert.equal(e.zero, true);
  assert.equal(e.countryCode, "LY");
  assert.equal(e.source, "web");
});

test("country, source, category and filters are cleaned; no identity is kept", () => {
  const e = parseLogBody({
    query: " BMW ", city: "طرابلس", category: "سيارات", countryCode: "tn", source: "app",
    filters: { brand: "bmw", minYear: 2015, hacker: "x", maxPrice: "" }, uid: "u1", phone: "091",
  })!;
  assert.equal(e.query, "bmw");
  assert.equal(e.queryRaw, "BMW");
  assert.equal(e.countryCode, "TN");
  assert.equal(e.source, "app");
  assert.deepEqual(e.filters, { brand: "bmw", minYear: "2015" });
  assert.equal("uid" in e, false);
  assert.equal("phone" in e, false);
  assert.equal(parseLogBody({ query: "bmw", countryCode: "XX" })!.countryCode, "LY");
  assert.equal(parseLogBody({ query: "bmw", source: "bot" })!.source, "web");
});

test("windows: 7/30/90 days, default 30; retention 180 days", () => {
  assert.deepEqual([...WINDOWS_DAYS], [7, 30, 90]);
  assert.equal(parseWindow("7"), 7);
  assert.equal(parseWindow("365"), 30);
  assert.equal(parseWindow(null), 30);
  assert.equal(LOG_RETENTION_DAYS, 180);
});

test("aggregate: groups spellings, ranks by count, keeps the common spelling", () => {
  const logs: StoredLog[] = [
    { query: "اوبل", queryRaw: "أوبل", city: "طرابلس", category: "سيارات", source: "app", zero: true, atMs: NOW - D },
    { query: "اوبل", queryRaw: "أوبل", city: "بنغازي", category: "سيارات", source: "web", zero: true, atMs: NOW - 2 * D },
    { query: "اوبل", queryRaw: "اوبل", city: "طرابلس", category: "سيارات", source: "app", zero: true, atMs: NOW - 3 * D },
    { query: "bmw", queryRaw: "BMW", zero: true, atMs: NOW - D },
    { query: "old", queryRaw: "old", zero: true, atMs: NOW - 40 * D }, // outside the window
    { query: "found", queryRaw: "found", zero: false, atMs: NOW - D }, // had results
  ];
  const r = aggregate(logs, { windowDays: 30, nowMs: NOW });
  assert.equal(r.totalZeroSearches, 4);
  assert.equal(r.uniqueQueries, 2);
  assert.deepEqual(r.bySource, { app: 2, web: 2 });
  const top = r.items[0];
  assert.equal(top.query, "أوبل");
  assert.equal(top.count, 3);
  assert.deepEqual(top.cities, ["طرابلس", "بنغازي"]);
  assert.equal(top.app, 2);
  assert.equal(top.web, 1);
  assert.equal(top.firstAt, NOW - 3 * D);
  assert.equal(top.lastAt, NOW - D);
  // old logs without a country are Libya's; without a source, the website's
  assert.deepEqual(r.items[1].countries, ["LY"]);
  assert.equal(r.items[1].web, 1);
  assert.equal(r.daily.reduce((a, b) => a + b.count, 0), 4);
});

test("aggregate: country and category filters", () => {
  const logs: StoredLog[] = [
    { query: "a1", countryCode: "TN", category: "قطع غيار", zero: true, atMs: NOW - D },
    { query: "a2", countryCode: null, category: "سيارات", zero: true, atMs: NOW - D },
  ];
  assert.deepEqual(aggregate(logs, { windowDays: 7, nowMs: NOW, country: "TN" }).items.map((i) => i.query), ["a1"]);
  assert.deepEqual(aggregate(logs, { windowDays: 7, nowMs: NOW, country: "LY" }).items.map((i) => i.query), ["a2"]);
  assert.deepEqual(aggregate(logs, { windowDays: 7, nowMs: NOW, category: "سيارات" }).items.map((i) => i.query), ["a2"]);
  assert.equal(aggregate(logs, { windowDays: 7, nowMs: NOW, truncated: true }).truncated, true);
});

test("aggregate: demand by city, category and brand across all zero-result searches", () => {
  const logs: StoredLog[] = [
    { query: "a", city: "طرابلس", category: "قطع غيار", filters: { brand: "Toyota" }, zero: true, atMs: NOW - D },
    { query: "b", city: "طرابلس", category: "سيارات", filters: { brand: "toyota " }, zero: true, atMs: NOW - D },
    { query: "c", city: "سبها", category: "قطع غيار", zero: true, atMs: NOW - D },
  ];
  const r = aggregate(logs, { windowDays: 7, nowMs: NOW });
  assert.deepEqual(r.topCities, [{ name: "طرابلس", count: 2 }, { name: "سبها", count: 1 }]);
  assert.deepEqual(r.topCategories[0], { name: "قطع غيار", count: 2 });
  assert.deepEqual(r.topBrands, [{ name: "toyota", count: 2 }]);
});

test("CSV: header, BOM for Excel, quoting, and no formula injection", () => {
  const r = aggregate(
    [
      { query: "=HYPERLINK(1)", zero: true, atMs: NOW - D, city: "طرابلس" },
      { query: 'كامري "2020", حديثة', zero: true, atMs: NOW - D },
    ],
    { windowDays: 7, nowMs: NOW },
  );
  const csv = toCsv(r.items);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const lines = csv.slice(1).trim().split("\r\n");
  assert.equal(lines[0], "query,count,app,web,cities,categories,countries,first_seen,last_seen");
  assert.equal(lines.length, 3);
  assert.ok(csv.includes("'=HYPERLINK(1)"), "a leading = is prefixed with ' so Excel shows text");
  assert.ok(csv.includes('"كامري ""2020"", حديثه"') || csv.includes('"كامري ""2020"", حديثة"'));
});
