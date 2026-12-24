import { test } from "node:test";
import assert from "node:assert/strict";
import { listingsReport, parseRange, servicesReport, usersReport, type DailyDoc } from "../../lib/analytics/reports";

const TODAY = "2026-12-24";

test("a range is 1 to 90 real days that do not pass today", () => {
  assert.deepEqual(parseRange("2026-12-23", TODAY, TODAY), ["2026-12-23", TODAY]);
  assert.equal(parseRange("2026-09-26", TODAY, TODAY)?.length, 90);
  assert.equal(parseRange("2026-09-25", TODAY, TODAY), null);
  assert.equal(parseRange(TODAY, "2026-12-23", TODAY), null);
  assert.equal(parseRange("2026-12-23", "2026-12-25", TODAY), null);
  assert.equal(parseRange("2026-02-30", "2026-03-02", TODAY), null);
  assert.equal(parseRange(null, "x", TODAY), null);
});

const daily: Record<string, DailyDoc> = {
  "2026-12-23": {
    listings: { LY: { impressions: 100, opens: 12, uniques: 10, contacts: 2 }, TN: { uniques: 5, contacts: 5 } },
    search: { brand: { toyota: 3, kia: 1, other: 9 }, model: { "toyota كامري": 2 } },
    services: { mechanic: { views: 4, contacts: 1 } },
    countries: { LY: { login: 1, search: { brand: { kia: 1 } }, services: { mechanic: { views: 1 } } } },
    people: { users: 7, guests: 20, newUsers: 2, newGuests: 15 },
  },
  "2026-12-24": {
    listings: { LY: { opens: 8, uniques: 10, contacts: 3 } },
    search: { brand: { kia: 4 } },
    services: { mechanic: { views: 1 }, towing: { contacts: 2 } },
  },
};
const row = (listingId: string, day: string, uniques: number, contacts = 0) => ({ listingId, day, uniques, contacts, opens: uniques, impressions: 0 });

test("listing totals add up across days and countries, with conversion from daily uniques", () => {
  const r = listingsReport({ daily, rows: [], country: null });
  assert.deepEqual(r.totals, { impressions: 100, opens: 20, uniques: 25, contacts: 10, conversion: 0.4 });
  assert.deepEqual(r.brands, [{ name: "kia", count: 5 }, { name: "toyota", count: 3 }]);
  assert.deepEqual(r.models, [{ name: "toyota كامري", count: 2 }]);
  assert.deepEqual(r.countries, ["LY", "TN"]);
});

test("a country narrows totals and searches", () => {
  const r = listingsReport({ daily, rows: [], country: "LY" });
  assert.deepEqual([r.totals.uniques, r.totals.contacts], [20, 5]);
  assert.deepEqual(r.brands, [{ name: "kia", count: 1 }]);
});

test("conversion with no views is unknown, not zero or an error", () => {
  assert.equal(listingsReport({ daily: {}, rows: [], country: null }).totals.conversion, null);
});

test("the top list sums a listing's days and keeps the twenty most viewed", () => {
  const many = Array.from({ length: 25 }, (_, i) => row(`x${i}`, TODAY, i + 1));
  const { top } = listingsReport({ daily, country: null, rows: [row("a", "2026-12-23", 30, 3), row("a", TODAY, 10, 1), ...many] });
  assert.equal(top.length, 20);
  assert.deepEqual(top[0], { listingId: "a", impressions: 0, opens: 40, uniques: 40, contacts: 4, conversion: 0.1 });
  assert.equal(top[19].listingId, "x6");
});

test("services list every category, also the empty ones", () => {
  const r = servicesReport({ daily, country: null });
  assert.deepEqual(r.services.map((s) => s.kind), ["mechanic", "electrician", "tire", "towing", "spare_parts", "other"]);
  assert.deepEqual(r.services[0], { kind: "mechanic", views: 5, contacts: 1 });
  assert.deepEqual(r.services[3], { kind: "towing", views: 0, contacts: 2 });
  assert.equal(servicesReport({ daily, country: "LY" }).services[0].views, 1);
});

test("returning people are the active ones who are not new; a day not yet counted is marked", () => {
  const { days } = usersReport({ daily, days: ["2026-12-23", "2026-12-24"] });
  assert.deepEqual(days, [
    { day: "2026-12-23", counted: true, users: 7, guests: 20, newUsers: 2, newGuests: 15, returningUsers: 5, returningGuests: 5 },
    { day: "2026-12-24", counted: false, users: 0, guests: 0, newUsers: 0, newGuests: 0, returningUsers: 0, returningGuests: 0 },
  ]);
});
