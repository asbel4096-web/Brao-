const test = require("node:test");
const { equal, deepEqual } = require("node:assert/strict");
const m = require("../../.unit-build/banners/banner-model.js");

const S = Date.UTC(2026, 5, 1, 0, 0, 0);
const E = Date.UTC(2026, 5, 10, 0, 0, 0);
const ts = (ms) => ({ toMillis: () => ms });
const base = { imageUrl: "https://img/a.jpg", schemaVersion: 2 };
const mk = (over, id = "b1") => m.normalizeBanner(id, { ...base, ...over });

test("reader rules", () => {
  equal(m.normalizeBanner("a", { imageUrl: "x", schemaVersion: 2 }).published, true);
  equal(m.normalizeBanner("a", { imageUrl: "x", active: true }).published, true);
  equal(m.normalizeBanner("a", { imageUrl: "x" }).published, false);
  equal(m.normalizeBanner("a", { imageUrl: "x", active: false }).published, false);
  const w = mk({ startAt: ts(S), startDate: ts(S + 5), endAt: ts(E), endDate: ts(E + 5) });
  equal(w.startMs, S);
  equal(w.endMs, E);
  const legacy = mk({ startDate: ts(S), endDate: ts(E) });
  equal(legacy.startMs, S);
  equal(legacy.endMs, E);
  deepEqual(mk({}).placements, ["home_hero", "web_home"]);
  deepEqual(mk({}).countries, []);
  deepEqual(mk({ placements: ["nope", "web_home", 3] }).placements, ["web_home"]);
  deepEqual(mk({ placements: ["nope"] }).placements, ["home_hero", "web_home"]);
  deepEqual(mk({ placements: "web_home" }).placements, ["home_hero", "web_home"]);
  deepEqual(mk({ countries: ["zz"] }).countries, []);
  const j = mk({ order: "x", countries: [1, "ly", "LY"], mobileFocus: { x: 3 } });
  equal(j.order, 0);
  deepEqual(j.countries, ["LY"]);
  equal(j.mobileFocus, undefined);
  equal(j.focus, undefined);
  deepEqual(mk({ focus: { x: 0.25, y: 1 } }).focus, { x: 0.25, y: 1 });
  equal(mk({ focus: { x: 1.5, y: 0 } }).focus, undefined);
  equal(mk({ title: "", subtitle: "s" }).title, undefined);
  equal(mk({ subtitle: "s" }).subtitle, "s");
  equal(m.normalizeBanner("a", null).imageUrl, "");
});

test("visibility", () => {
  const b = mk({ startAt: ts(S), endAt: ts(E) });
  equal(m.isBannerVisible(b, S - 1, "web_home", "LY"), false);
  equal(m.isBannerVisible(b, S, "web_home", "LY"), true);
  equal(m.isBannerVisible(b, E - 1, "web_home", "LY"), true);
  equal(m.isBannerVisible(b, E, "web_home", "LY"), false);
  const only = mk({ placements: ["home_hero"] });
  equal(only.placements.length, 1);
  equal(m.isBannerVisible(only, S, "web_home", "LY"), false);
  equal(m.isBannerVisible(only, S, "home_hero", "LY"), true);
  const ly = mk({ countries: ["LY"] });
  equal(m.isBannerVisible(ly, S, "web_home", "TN"), false);
  equal(m.isBannerVisible(ly, S, "web_home", "LY"), true);
  equal(m.isBannerVisible(mk({ countries: [] }), S, "web_home", "TN"), true);
  equal(m.isBannerVisible(mk({ imageUrl: "" }), S, "web_home", "LY"), false);
  equal(m.isBannerVisible(mk({ imageUrl: "", mobileImageUrl: "https://img/m.jpg" }), S, "web_home", "LY"), true);
  equal(m.isBannerVisible(m.normalizeBanner("a", { imageUrl: "x" }), S, "web_home", "LY"), false);
});

test("selectVisible sorts by order then id", () => {
  const list = [mk({ order: 2 }, "z"), mk({ order: 1 }, "b"), mk({ order: 1 }, "a"), mk({ imageUrl: "" }, "n")];
  deepEqual(m.selectVisible(list, S, "web_home", "LY").map((x) => x.id), ["a", "b", "z"]);
});

test("libya day", () => {
  equal(m.libyaDayKey(Date.UTC(2026, 5, 26, 21, 59, 59)), "2026-06-26");
  equal(m.libyaDayKey(Date.UTC(2026, 5, 26, 22, 0, 0)), "2026-06-27");
  equal(m.LIBYA_OFFSET_MS, 7200000);
  equal(m.DEFAULT_MARKET, "LY");
});

test("href", () => {
  equal(mk({ destination: { type: "external", url: "https://example.com/x" } }).destination.type, "external");
  equal(m.bannerHref(mk({ destination: { type: "external", url: "https://example.com/x" } })), "https://example.com/x");
  equal(m.bannerHref(mk({ destination: { type: "listing", id: "abc" } })), "/listings/abc");
  equal(m.bannerHref(mk({ destination: { type: "screen", id: "dealers" } })), "/traders");
  equal(m.bannerHref(mk({ link: "/listings?category=car-parts" })), "/listings?category=car-parts");
  equal(m.bannerHref(mk({ link: "" })), null);
  equal(m.bannerHref(mk({})), null);
  equal(m.bannerHref(mk({ destination: { type: "listing" }, link: "/x" })), "/x");
});

test("objectPosition", () => {
  equal(m.objectPositionOf({ x: 0.2, y: 0.8 }), "20% 80%");
  equal(m.objectPositionOf(undefined), "50% 50%");
});

test("cached JSON timestamps", () => {
  equal(m.toMs({ seconds: 1765000000, nanoseconds: 0 }), 1765000000000);
  equal(m.toMs({ seconds: 1765000000, nanoseconds: 500000000 }), 1765000000500);
  equal(m.toMs(new Date(5)), 5);
  equal(m.toMs(7), 7);
  equal(m.toMs("x"), null);
  equal(m.toMs(null), null);
});
