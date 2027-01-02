// The form of a new order: what a listing fills in, what is missing, and what is sent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { libyaCities } from "../../lib/categories";
import * as m from "../../lib/delivery/core";

const ID = "3f2b8a52-6f0e-4b7f-9a53-0b6f1f1f1f1f";
const at = (ms: number) => ({ toMillis: () => ms });
const listing = (more: object = {}) => ({
  title: "تويوتا كورولا 2012", category: "سيارات", status: "approved", ownerId: "seller", city: "مصراتة", latitude: 32.37, longitude: 15.09, phone: "0912345678",
  images: [1, 2, 3, 4, 5].map((n) => `https://x/${n}.jpg`), expiresAt: at(1000), ...more,
});
const draft = (more: object = {}, reader: string | null = "me") => m.draftFromListing("L1", listing(more), reader, 500);

test("a car is carried by a tow truck and a part by a small vehicle, whether the category is a name or a slug", () => {
  assert.equal(draft()!.category, "vehicle_transport");
  assert.equal(draft({ category: "cars" })!.category, "vehicle_transport");
  for (const category of ["قطع غيار سيارات", "used-parts"]) assert.equal(draft({ category })!.category, "light_cargo");
});
test("the pictures, the place and the phone come from the listing", () => {
  assert.deepEqual(draft(), {
    listingId: "L1", kind: "listing", title: "تويوتا كورولا 2012", category: "vehicle_transport", city: "مصراتة", point: { lat: 32.37, lng: 15.09 }, phone: "0912345678",
    images: [1, 2, 3, 4].map((n) => `https://x/${n}.jpg`),
  });
});
test("what cannot be ordered has no button", () => {
  for (const no of [{ category: "ورش ميكانيكا" }, { status: "pending" }, { sold: true }, { expiresAt: at(400) }, { countryCode: "TN" }]) assert.equal(draft(no), null, JSON.stringify(no));
  assert.equal(draft({}, "seller"), null);
  const part = { id: "P1", ownerId: "s", name: "مضخة", images: ["https://x/1.jpg"], shown: true, inStock: true }, shop = { visible: true, countryCode: "LY", city: "طرابلس", phone: "0921111111" };
  assert.deepEqual(m.draftFromPart(part, shop, "me"), { listingId: "P1", kind: "partsItem", title: "مضخة", category: "light_cargo", images: ["https://x/1.jpg"], city: "طرابلس", point: null, phone: "0921111111" });
  for (const d of [m.draftFromPart({ ...part, inStock: false }, shop, "me"), m.draftFromPart(part, { ...shop, visible: false }, "me"), m.draftFromPart(part, shop, "s")]) assert.equal(d, null);
  assert.equal(m.newPath({ kind: "partsItem", listingId: "P1" }), "/delivery/new?part=P1");
  assert.equal(m.newPath({ kind: "listing", listingId: "L1" }), "/delivery/new?listing=L1");
});
test("a device: a small one by bike or car, a big one by pickup or van, and only while it can be bought", () => {
  const device = { id: "E1", ownerId: "seller", status: "approved", title: "آيفون 14", categoryId: "phones", subcategoryId: "smartphones" as string | null, countryCode: "LY", city: "طرابلس",
    images: [1, 2, 3, 4, 5].map((n) => `https://x/${n}.jpg`), expiresAt: 1000 as number | null, auctionId: null as string | null };
  const of = (more: object = {}, reader: string | null = "me") => m.draftFromDevice({ ...device, ...more }, reader, 500);
  assert.deepEqual(of(), {
    listingId: "E1", kind: "electronics", title: "آيفون 14", category: "light_cargo", images: [1, 2, 3, 4].map((n) => `https://x/${n}.jpg`), city: "طرابلس", point: null, phone: null,
  });
  for (const [categoryId, subcategoryId, want] of [
    ["appliances", "fridges", "medium_cargo"], ["appliances", null, "medium_cargo"], ["solar", "panels", "medium_cargo"], ["solar", "controllers", "light_cargo"],
    ["tvs", "tvs", "medium_cargo"], ["tvs", "monitors", "light_cargo"], ["tvs", "projectors", "light_cargo"], ["computers", "laptops", "light_cargo"],
  ]) assert.equal(of({ categoryId, subcategoryId })!.category, want, `${categoryId} ${subcategoryId}`);
  for (const no of [{ status: "pending" }, { status: "sold" }, { countryCode: "TN" }, { auctionId: "a1" }, { expiresAt: null }, { expiresAt: 400 }]) assert.equal(of(no), null, JSON.stringify(no));
  assert.equal(of({}, "seller"), null);
  assert.equal(m.newPath({ kind: "electronics", listingId: "E1" }), "/delivery/new?device=E1");
  for (const [query, want] of [["device=E1", ["electronics", "E1"]], ["part=P1", ["partsItem", "P1"]], ["listing=L1", ["listing", "L1"]], ["", null]] as const)
    assert.deepEqual(m.draftSource(new URLSearchParams(query)), want && { kind: want[0], id: want[1] });
});

const full = (): m.Form => ({
  ...m.emptyForm(ID, null, libyaCities), category: "light_cargo", description: " باب ", images: ["https://x/1.jpg", "local:a"],
  pickup: { point: { lat: 32.88, lng: 13.19 }, city: "طرابلس", address: " شارع 5 " }, dropoff: { point: { lat: 32.8, lng: 13.1 }, city: "جنزور", address: "قرب المسجد" },
  pickupName: "علي", pickupPhone: "٠٩١٢٣٤٥٦٧٨", recipientName: "سالم", recipientPhone: "0921234567", priceLYD: "٤٠٫٥",
});
test("an empty form says what is missing, with the codes of the app", () => {
  assert.deepEqual(m.formErrors(m.emptyForm(ID, null, libyaCities)), {
    category: "required", description: "required", pickup: "required", dropoff: "required", pickupName: "required", pickupPhone: "required",
    recipientName: "required", recipientPhone: "required", priceLYD: "required",
  });
  assert.deepEqual(m.formErrors(full()), {});
  const f = full();
  assert.deepEqual(m.formErrors({ ...f, dropoff: { ...f.dropoff, point: f.pickup.point } }), { dropoff: "same_place" });
  assert.deepEqual(m.formErrors({ ...f, pickup: { ...f.pickup, city: "" }, dropoff: { ...f.dropoff, address: "ab" } }), { pickup: "city", dropoff: "address" });
  assert.deepEqual(m.formErrors({ ...f, draft: draft() }), { sellerAgreed: "required" });
});
test("a listing fills the form, and a city the list does not have stays empty", () => {
  const f = m.emptyForm(ID, draft(), libyaCities);
  assert.deepEqual([f.category, f.description, f.pickup.city, f.pickupPhone, f.images.length], ["vehicle_transport", "تويوتا كورولا 2012", "مصراتة", "0912345678", 4]);
  assert.equal(m.emptyForm(ID, draft({ city: "قرية" }), libyaCities).pickup.city, "");
});
test("what is sent: Arabic digits as 0-9, links in place of files, and the same number when it is sent again", () => {
  const sent = m.orderPayload(full(), { "local:a": "https://x/a.jpg" });
  assert.deepEqual(sent, {
    orderId: ID, category: "light_cargo", description: "باب", images: ["https://x/1.jpg", "https://x/a.jpg"],
    pickup: { lat: 32.88, lng: 13.19, city: "طرابلس", address: "شارع 5" }, dropoff: { lat: 32.8, lng: 13.1, city: "جنزور", address: "قرب المسجد" },
    pickupName: "علي", pickupPhone: "0912345678", recipientName: "سالم", recipientPhone: "0921234567", priceLYD: "40.5",
    paymentMethod: "cod", acceptsOffers: true, inspectOnDelivery: false, shareTracking: false,
  });
  assert.equal(m.orderPayload(full()).orderId, sent.orderId);
  const from = m.orderPayload({ ...full(), draft: draft(), sellerAgreed: true });
  assert.deepEqual([from.listingId, from.listingKind, from.sellerAgreed], ["L1", "listing", true]);
  assert.ok(m.isOrderId(ID));
});
test("every code of the server has words", () => {
  for (const [f, c, words] of [["description", "phone", "احذف رقم الهاتف من الوصف، فهو يظهر لكل السائقين"], ["pickup", "outside", "المكان خارج ليبيا"], ["dropoff", "same_place", "مكان التسليم هو مكان الاستلام نفسه"],
    ["pickupPhone", "invalid", "اكتب رقماً صحيحاً، مثل 0912345678"], ["listingId", "own", "هذا إعلانك. أنشئ طلب توصيل عادياً."], ["priceLYD", "invalid", "اكتب مبلغاً من 1 إلى 100000"]]) assert.equal(m.errorText(f, c), words);
});
test("a picture is made small before it is sent", () => {
  const client = readFileSync(join(process.cwd(), "lib/delivery/client.ts"), "utf8");
  assert.match(client, /maxSide: LIMITS\.imagePixels/);
});
