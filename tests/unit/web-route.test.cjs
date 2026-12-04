const test = require("node:test");
const { equal, deepEqual } = require("node:assert/strict");
const { webRouteOf: w, notificationHref: h, SITE_SCREENS } = require("../../.unit-build/notifications/web-route.js");

test("K2 web routes per type", () => {
  equal(w({ type: "listing", id: "x" }), "/listings/x");
  equal(w({ type: "listing", id: "x", market: "friday" }), "/listings/x");
  equal(w({ type: "account", id: "bratsho_official" }), "/traders/bratsho_official");
  equal(w({ type: "post", id: "p" }), "/friday-market/post/p");
  equal(w({ type: "reel", id: "r", ownerId: "u" }), "/traders/u");
  equal(w({ type: "reel", id: "r" }), "/");
  equal(w({ type: "reels" }), "/");
  equal(w({ type: "section", id: "cars" }), "/listings?category=cars");
  equal(w({ type: "screen", id: "dealers" }), "/traders");
  equal(w({ type: "screen", id: "oil_guide" }), "/");
  equal(w({ type: "external", url: "https://a.b/c" }), "https://a.b/c");
  equal(w({ type: "external", url: "http://a.b" }), null);
  equal(w({ type: "banner", id: "b" }), null);
  equal(w(null), null);
  equal(w({ type: "listing" }), null);
});

test("notificationHref prefers destination, falls back to link", () => {
  equal(h({ destination: { type: "listing", id: "x" }, link: "/listing/x" }), "/listings/x");
  equal(h({ link: "/listing/x" }), "/listing/x");
  equal(h({ link: "" }), null);
});

test("malformed input returns null (K1)", () => {
  equal(w({ type: "listing", id: "a/b" }), null);
  equal(w({ type: "listing", id: ".." }), null);
  equal(w({ type: "listing", id: "." }), null);
  equal(w({ type: "listing", id: "a".repeat(129) }), null);
  equal(w({ type: "listing", id: "a".repeat(128) }), "/listings/" + "a".repeat(128));
  equal(w({ type: "external", url: "https://a.b/" + "c".repeat(500) }), null);
  equal(w({ type: "external", url: "https://" }), null);
  equal(w({ type: "external" }), null);
  equal(w({ type: "nope", id: "x" }), null);
  equal(w({ type: "screen", id: "nope" }), null);
  equal(w([{ type: "listing", id: "x" }]), null);
  equal(w("listing"), null);
  equal(w(undefined), null);
});

test("reel ownerId violating the id rule counts as absent", () => {
  equal(w({ type: "reel", id: "r", ownerId: "u/v" }), "/");
  equal(w({ type: "reel", id: "r", ownerId: ".." }), "/");
});

test("ids are percent-encoded", () => {
  equal(w({ type: "listing", id: "a b" }), "/listings/a%20b");
  equal(w({ type: "reel", id: "r", ownerId: "u v" }), "/traders/u%20v");
  equal(w({ type: "section", id: "a&b" }), "/listings?category=a%26b");
});

test("SITE_SCREENS holds exactly the 7 K2 screens", () => {
  deepEqual({ ...SITE_SCREENS }, {
    home: "/", dealers: "/traders", services: "/categories", community: "/friday-market",
    oil_guide: "/", categories: "/categories", tow_trucks: "/tow-trucks",
  });
  equal(Object.isFrozen(SITE_SCREENS), true);
});
