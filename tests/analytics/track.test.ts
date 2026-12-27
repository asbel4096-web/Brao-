import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  authEvents, newAnalyticsSession, setAnalyticsSink, track, trackContact, trackListingOpen,
} from "../../lib/analytics/track";
import { createImpressionLog } from "../../lib/analytics/impressions";
import { createSearchTracking, searchTracking } from "../../lib/analytics/search-tracking";

let sent: string[] = [];
beforeEach(() => {
  sent = [];
  setAnalyticsSink((n, p) => sent.push(`${n} ${Object.values(p).join(",")}`));
});
afterEach(() => setAnalyticsSink(null));

test("tracking is silent when off or when the sink throws", () => {
  setAnalyticsSink(null);
  track("login");
  setAnalyticsSink(() => { throw new Error("x"); });
  track("login");
});

test("opening a listing records the open and its service, by slug or Arabic name", () => {
  trackListingOpen("a", "سيارات");
  trackListingOpen("b", "ساحبة سيارات");
  trackListingOpen("c", "auto-electric");
  assert.deepEqual(sent, [
    "listing_details_open a", "listing_view a",
    "listing_details_open b", "listing_view b", "towing_service_view b,towing,b",
    "listing_details_open c", "listing_view c", "electrician_view c,electrician,c",
  ]);
});

test("a contact records the channel, and the service when it is one", () => {
  trackContact("listing_contact_click", "a", "سيارات");
  trackContact("listing_whatsapp_click", "b", "ورش ميكانيكا");
  assert.deepEqual(sent, ["listing_contact_click a", "listing_whatsapp_click b", "service_contact_click mechanic,b"]);
});

test("a typed search sends only the brand and model it matched", () => {
  createSearchTracking().apply({ query: "كامري تويوتا نظيفة اتصل 0912345678" });
  assert.deepEqual(sent, ["search_performed ", "vehicle_brand_search toyota", "vehicle_model_search toyota,كامري"]);
});

test("each filter is sent once until it changes, and the category as its slug", () => {
  const { apply } = createSearchTracking();
  apply({ category: "سيارات", city: "طرابلس", maxPrice: 30000 });
  apply({ category: "سيارات", city: "طرابلس", maxPrice: 30000 });
  assert.deepEqual(sent, ["search_performed cars", "listing_filter cars", "vehicle_price_filter 20to40k", "location_filter طرابلس"]);
  sent = [];
  apply({ category: "سيارات", city: "بنغازي", maxPrice: 30000 });
  assert.deepEqual(sent, ["search_performed cars", "listing_filter cars", "location_filter بنغازي"]);
});

test("a remembered city alone is not a search", () => {
  createSearchTracking().apply({ city: "طرابلس" });
  assert.deepEqual(sent, []);
});

test("coming back to the same search does not count it again until a new session", () => {
  searchTracking.apply({ brand: "toyota" });
  searchTracking.apply({ brand: "toyota" });
  assert.equal(sent.length, 3);
  newAnalyticsSession();
  searchTracking.apply({ brand: "toyota" });
  assert.equal(sent.length, 6);
});

test("sign-in, registration and sign-out come from the account change", () => {
  const now = Date.UTC(2026, 11, 24, 10);
  const old = now - 9 * 86_400_000;
  assert.deepEqual(authEvents(null, "u", { created: old, lastSignIn: now, now }), ["login"]);
  assert.deepEqual(authEvents(null, "u", { created: now, lastSignIn: now, now }), ["user_registration", "login"]);
  assert.deepEqual(authEvents(null, "u", { created: old, lastSignIn: old, now }), []);
  assert.deepEqual(authEvents("u", null, { now }), ["logout"]);
});

test("an impression needs a full second in view and counts once per session", () => {
  const timers: { fn: () => void; ms: number; live: boolean }[] = [];
  const log = createImpressionLog((fn, ms) => {
    const t = { fn, ms, live: true };
    timers.push(t);
    return () => { t.live = false; };
  });
  const card = log.watch("a");
  card.visible(true);
  card.visible(false);
  assert.equal(timers[0].live, false);
  assert.equal(timers[0].ms, 1000);
  card.visible(true);
  timers[1].fn();
  const again = log.watch("a");
  again.visible(true);
  assert.equal(timers.length, 2);
  assert.deepEqual(sent, ["listing_impression a"]);
  log.reset();
  again.visible(true);
  assert.equal(timers.length, 3);
});
