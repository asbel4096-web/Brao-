// «المتاجر الموثوقة»: the website reads the same cards as the app and says the same words (contract: trustedStores).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isGuestAllowed } from "../../lib/guest-access";
import { webLayout } from "../../lib/home-layout";
import {
  ACTIVITIES, ACTIVITY_IDS, FLAG, HOME_LIMIT, POSITION_MAX, STATUSES, askOf, countLabel, fits, openActivities, parseStore, storePath, type TrustedStore,
} from "../../lib/trusted-stores/core";

const contract = JSON.parse(readFileSync(join(process.cwd(), "contracts", "bratsho_contracts.json"), "utf8")).trustedStores;
const data = (activity: string, more: object = {}) => ({
  uid: "u1", activity, name: "متجر الأمل", logo: null, cover: null, city: "طرابلس", countryCode: "LY", rating: null, ratingCount: 0, count: 3,
  status: "verified", hidden: false, featured: false, position: null, shown: true, rank: 1, ...more,
});
const store = (activity: string, more: object = {}) => parseStore(`u1_${activity}`, data(activity, more)) as TrustedStore;

test("the constants are the contract's", () => {
  assert.equal(FLAG, contract.flag);
  assert.equal(HOME_LIMIT, contract.homeLimit);
  assert.equal(POSITION_MAX, contract.positionMax);
  assert.deepEqual(STATUSES, Object.fromEntries(contract.statuses.map((s: { id: string; label: string }) => [s.id, s.label])));
  assert.deepEqual(ACTIVITY_IDS, contract.activities.map((a: { id: string }) => a.id));
  for (const a of contract.activities) {
    const mine = ACTIVITIES[a.id as keyof typeof ACTIVITIES];
    assert.deepEqual([mine.label, mine.sectionFlag, mine.words], [a.label, a.sectionFlag, a.count]);
    assert.equal(storePath(store(a.id)), a.webPath.replace("{uid}", "u1"));
  }
});

test("the contract's stores have the same path and count as in the app", () => {
  assert.ok(contract.stores.length);
  for (const s of contract.stores) {
    const card = store(s.activity, { uid: s.uid ?? "u1", count: s.count });
    assert.equal(countLabel(card), s.countLabel ?? null, JSON.stringify(s));
    if (s.webPath) assert.equal(storePath(card), s.webPath);
  }
});

test("a damaged card is left out, and damaged parts of a good one are ignored", () => {
  for (const bad of [{ name: " " }, { uid: 5 }, { activity: "boats" }, { status: null }, { status: "maybe" }]) {
    assert.equal(parseStore("x", data("cars", bad)), null);
  }
  const s = store("cars", { logo: "javascript:x", cover: "https://a/b.jpg", rating: 5, count: -2, city: 7, position: "4" });
  assert.deepEqual([s.logo, s.cover, s.rating, s.count, s.city, s.position], [null, "https://a/b.jpg", null, 0, null, null]);
  assert.equal(store("cars", { rating: 4.5, ratingCount: 2 }).rating, 4.5);
});

test("only the activities whose section is open are read; the showrooms are open until closed", () => {
  assert.deepEqual(openActivities(() => undefined), ["cars"]);
  assert.deepEqual(openActivities((k) => k !== "dealers"), ["real_estate", "electronics", "parts"]);
});

test("what the server is asked for", () => {
  assert.deepEqual(askOf(ACTIVITY_IDS), { equals: { shown: true }, among: ACTIVITY_IDS });
  assert.deepEqual(askOf(["cars", "electronics"]), { equals: { shown: true }, among: ["cars", "electronics"] });
  assert.deepEqual(askOf(ACTIVITY_IDS, { activity: "cars", city: "سبها", text: "" }), { equals: { shown: true, activity: "cars", city: "سبها" }, among: null });
});

test("a name is found however its alef is written", () => {
  const s = store("cars", { name: "أحمد للسيّارات" });
  assert.ok(fits(s, "احمد"));
  assert.ok(fits(s, "سيارات"));
  assert.ok(!fits(s, "علي"));
  assert.ok(fits(s, ""));
});

test("its place on the home page, and no saved section moves", () => {
  assert.deepEqual(webLayout({}).order.slice(0, 4), ["banners", "search", "trustedStores", "cars"]);
  const saved = webLayout({}).order.filter((k) => k !== "trustedStores").reverse();
  assert.deepEqual(webLayout({ webOrder: saved }).order.filter((k) => k !== "trustedStores"), saved);
});

test("a visitor opens the page", () => assert.ok(isGuestAllowed("/trusted-stores")));
