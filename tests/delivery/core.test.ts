// The delivery model against contracts/bratsho_contracts.json → delivery, and where the section is closed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as m from "../../lib/delivery/core";
import { chatListingPath } from "../../lib/chat-listing-path";
import { FLAG_METADATA } from "../../lib/features/types";
import { isGuestAllowed } from "../../lib/guest-access";
import { WEB_SECTIONS, appSections } from "../../lib/home-layout";

const text = (...p: string[]) => readFileSync(join(process.cwd(), ...p), "utf8");
const raw = text("contracts", "bratsho_contracts.json");
const c = JSON.parse(raw).delivery;
const names = (list: { id: string; label: string }[]) => Object.fromEntries(list.map((x) => [x.id, x.label]));
const ID = "3f2b8a52-6f0e-4b7f-9a53-0b6f1f1f1f1f";
const at = (ms: number) => ({ toMillis: () => ms });
const place = (lat: number, lng: number) => ({ lat, lng, city: "طرابلس", address: "حي الأندلس، شارع 5" });
const doc = (more: object = {}) => ({
  customerId: "me", status: "pending", category: "light_cargo", description: "باب سيارة", images: ["https://x/1.jpg", "javascript:1"], priceLYD: 40, acceptsOffers: true,
  paymentMethod: "cod", pickupLocation: place(32.88, 13.19), dropoffLocation: place(32.8, 13.1), createdAt: at(5), ...more,
});

test("the words and limits are those of the contract", () => {
  assert.equal(m.FLAG, c.flag);
  assert.deepEqual(m.CATEGORIES, names(c.categories));
  assert.deepEqual(m.VEHICLES, names(c.vehicles));
  assert.deepEqual(m.PAYMENTS, names(c.payments));
  assert.deepEqual(Object.keys(m.STATUSES), c.statuses.map((s: { id: string }) => s.id));
  for (const k of ["images", "description", "address", "name", "pinTries"] as const) assert.equal(m.LIMITS[k], c.limits[k], k);
  assert.equal(m.LIMITS.sameMetres, c.limits.sameKm * 1000);
  assert.equal(m.LIMITS.imagePixels, c.driver.imagePixels);
});

/** The app's repository, where it is at hand: the same contract is in both. */
const app = process.env.BRATSHO_APP_DIR;
test("the contract is the app's copy", { skip: !app }, () => {
  const theirs = JSON.parse(readFileSync(join(app!, "contracts", "bratsho_contracts.json"), "utf8"));
  assert.deepEqual(c, theirs.delivery);
  assert.equal(JSON.parse(raw).featureFlags.defaults.delivery, theirs.featureFlags.defaults.delivery);
});

test("the section is closed until staff open it, and a visitor opens only the link of an order", () => {
  assert.equal(FLAG_METADATA.delivery.defaultEnabled, false);
  assert.equal(JSON.parse(raw).featureFlags.defaults.delivery, false);
  assert.ok(isGuestAllowed("/delivery/track/abc"));
  for (const p of ["/delivery", "/delivery/new", "/delivery/orders/x", "/delivery/driver", "/delivery/track", "/delivery/track/a/b"]) assert.ok(!isGuestAllowed(p), p);
});

test("the home page knows the section by the app's name", () => {
  const keys = WEB_SECTIONS.map((s) => s.key as string);
  assert.equal(keys.indexOf("delivery"), keys.indexOf("tow") + 1);
  assert.equal(WEB_SECTIONS.find((s) => s.key === "delivery")?.label, "توصيل براتشو");
  assert.equal(appSections([{ id: "1", slug: "delivery", name: "x" }])[0].label, "توصيل براتشو");
});

test("an order is read as stored, and a damaged one is not shown", () => {
  const o = m.parseOrder(ID, doc())!;
  assert.deepEqual([o.price, o.payment, o.images, o.pickup.point, o.driver, o.createdAt], [40, "نقداً عند التسليم", ["https://x/1.jpg"], { lat: 32.88, lng: 13.19 }, null, 5]);
  const alone = (more: object) => m.parseOrder(ID, doc({ status: "pending", ...more }))!.noDriver;
  assert.deepEqual([alone({ driversTold: 0 }), alone({ driversTold: 2 }), alone({ driversTold: null }), alone({}), alone({ driversTold: 0, status: "cancelled" })], [true, false, false, false, false]);
  assert.deepEqual(Object.keys(m.CATEGORY_NEEDS), Object.keys(m.CATEGORIES));
  const taken = m.parseOrder(ID, doc({ status: "accepted", driverId: "d", agreedLYD: 35, dueAt: at(100), driver: { name: "سالم", phone: "0912345678", vehicleType: "sedan", plateNumber: "5-123", rating: 0 } }))!;
  assert.equal(taken.price, 35);
  assert.deepEqual(taken.driver, { name: "سالم", phone: "0912345678", rating: null, vehicle: "سيارة · \u20665-123\u2069" });
  assert.ok(m.isLate(taken, 101) && !m.isLate(taken, 99) && !m.isLate({ ...taken, status: "delivered" }, 101));
  for (const bad of [{ customerId: "" }, { status: "lost" }, { category: "toString" }]) assert.equal(m.parseOrder(ID, doc(bad)), null);
  const old = m.parseOrder(ID, doc({ status: "delivered", erased: true, pickupLocation: { city: "سبها" }, dropoffLocation: { city: "غات" } }))!;
  assert.deepEqual(old.pickup, { point: null, city: "سبها", address: null });
});

test("why it was cancelled, and where the goods are", () => {
  for (const [why, words] of [["customer", "ألغاه صاحب الطلب"], ["expired", "لم يقبله سائق خلال 24 ساعة"], ["staff", "ألغته الإدارة"]])
    assert.equal(m.cancelText({ cancelReason: why }), words);
  assert.equal(m.statusLabel({ status: "picked_up", returning: "لا أحد يرد" }), "عائد إلى صاحبه");
});

test("the customer acts by the status of the order, and nobody else acts here", () => {
  const acts = (more: object, uid = "me") => m.actionsOf(m.parseOrder(ID, doc(more))!, uid);
  const taken = { driverId: "d", driver: { name: "سالم" } };
  assert.deepEqual(acts({}), ["offers", "share", "cancel"]);
  assert.deepEqual(acts({ acceptsOffers: false }), ["share", "cancel"]);
  assert.deepEqual(acts({ status: "accepted", ...taken }), ["code", "share", "contact", "cancel", "issue"]);
  assert.deepEqual(acts({ status: "picked_up", ...taken }), ["code", "share", "contact", "issue"]);
  assert.deepEqual(acts({ status: "picked_up", ...taken, issue: { status: "open" } }), ["code", "share", "contact"]);
  assert.deepEqual(acts({ status: "delivered", ...taken }), ["contact", "issue", "rate"]);
  assert.deepEqual(acts({ status: "cancelled" }), []);
  for (const uid of ["d", "staff"]) assert.deepEqual(acts({ status: "picked_up", ...taken }, uid), []);
  assert.deepEqual(acts({ status: "delivered", ...taken, erased: true }), []);
});

test("the code is locked after five wrong tries", () => {
  assert.deepEqual(m.parseCode({ pin: "0427", attempts: 4, shareToken: null }), { code: "0427", locked: false, share: null });
  assert.equal(m.parseCode({ pin: "0427", attempts: 5 })!.locked, true);
  assert.equal(m.parseCode({}), null);
});

test("the public page keeps only what the server answers", () => {
  const t = m.parseTrack({ status: "picked_up", driverFirstName: "سالم", vehicleType: "van", lat: 32.8, lng: 13.1, at: 5, dueAt: 9, pin: "0427", recipientPhone: "0912345678" })!;
  assert.deepEqual(t, { status: "picked_up", driver: "سالم", vehicle: "فان", point: { lat: 32.8, lng: 13.1 }, at: 5, dueAt: 9 });
  assert.equal(m.parseTrack({ status: "accepted", lat: null, lng: null })!.point, null);
  assert.equal(m.parseTrack({}), null);
});

test("a chat about an order opens the order", () => {
  assert.equal(chatListingPath(ID), `/delivery/orders/${ID}`);
  assert.equal(chatListingPath("AbC123listing"), "/listings/AbC123listing");
});

test("while the section is closed an order that was made is followed to its end, and nothing new begins", () => {
  const list = (...s: string[]) => s.map((status) => ({ status })) as any;
  assert.equal(m.mayEnter(true, "new", null), true);
  assert.equal(m.mayEnter(false, "new", list("picked_up")), false);
  assert.equal(m.mayEnter(false, "order", null), true);
  for (const s of ["pending", "accepted", "picked_up"]) assert.equal(m.mayEnter(false, "home", list("delivered", s)), true);
  assert.equal(m.mayEnter(false, "home", list("delivered", "cancelled")), false);
  assert.equal(m.mayEnter(false, "home", null), false);
});
