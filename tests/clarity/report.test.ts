import assert from "node:assert/strict";
import { test } from "node:test";
import { change, clarityLinks, parseSnapshot, periodTotals, twoPeriods } from "../../lib/clarity/report";

test("reads the documented Traffic fields and strips addresses", () => {
  const s = parseSnapshot([
    { metricName: "Traffic", information: [{ totalSessionCount: "200", totalBotSessionCount: "9", PagesPerSessionPercentage: 1.5 }] },
    { metricName: "EngagementTime", information: [{ totalTime: "120", activeTime: "42" }] },
    { metricName: "PopularPages", information: [
      { url: "https://bratshocar.com/listings?category=cars", visitsCount: "5" },
      { url: "https://bratshocar.com/listings?q=0912345678", visitsCount: "7" }] },
    { metricName: "Device", information: [{ name: "Mobile", sessionsCount: "150" }, { name: "PC", sessionsCount: "50" }] },
    { metricName: "ReferrerUrl", information: [{ name: "https://www.facebook.com/x?y=1", sessionsCount: "80" }] },
    { metricName: "DeadClickCount", information: [{ sessionsWithMetricPercentage: 10.5 }] },
  ]);
  assert.equal(s.sessions, 200);
  assert.equal(s.pageViews, 300);
  assert.equal(s.avgSeconds, 120);
  assert.deepEqual(s.pages, [{ name: "/listings", sessions: 12 }]);
  assert.deepEqual(s.devices[0], { name: "Mobile", sessions: 150 });
  assert.deepEqual(s.sources, [{ name: "facebook.com", sessions: 80 }]);
  assert.equal(s.issues.deadClicks, 10.5);
  assert.equal(s.issues.rageClicks, null);
});

test("missing data is null, never zero; a wrong shape throws", () => {
  const s = parseSnapshot([]);
  assert.equal(s.sessions, null);
  assert.equal(s.pageViews, null);
  assert.deepEqual(s.pages, []);
  assert.throws(() => parseSnapshot({ error: "x" }));
});

test("two adjacent periods ending yesterday", () => {
  const { current, previous } = twoPeriods("2027-01-03", 7);
  assert.deepEqual([current[0], current[6]], ["2026-12-27", "2027-01-02"]);
  assert.deepEqual([previous[0], previous[6]], ["2026-12-20", "2026-12-26"]);
  assert.equal(twoPeriods("2027-01-03", 90).previous.length, 90);
});

test("totals and rates cover only the period's days", () => {
  const doc = { listings: { LY: { impressions: 100, opens: 10, uniques: 8, contacts: 2 } }, people: { users: 3, guests: 7, newUsers: 0, newGuests: 0 } };
  const t = periodTotals({ "2026-12-30": doc, "2026-12-31": doc, "2026-01-01": doc }, ["2026-12-29", "2026-12-30", "2026-12-31"]);
  assert.deepEqual(t, { countedDays: 2, dailyVisitors: 10, impressions: 200, opens: 20, contacts: 4, openRate: 0.1, contactRate: 0.25 });
});

test("no change figure when a period is incomplete or empty", () => {
  assert.equal(change(12, 10, true), 0.2);
  assert.equal(change(12, 10, false), null);
  assert.equal(change(12, 0, true), null);
  assert.equal(change(null, 5, true), null);
});

test("links carry the period", () => {
  assert.equal(clarityLinks("abc123", 30).heatmaps, "https://clarity.microsoft.com/projects/view/abc123/heatmaps?date=Last%2030%20days");
});
