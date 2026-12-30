import { test } from "node:test";
import assert from "node:assert/strict";
import { forViewer, isPubliclyVisible, maskPhones, PHONE_HIDDEN, toPublicListing } from "../../lib/public-listing";

const NOW = 1_800_000_000_000;
const ts = (ms: number) => ({ toMillis: () => ms, seconds: ms / 1000 });
const doc = {
  title: "كيا ريو 2015", description: "نظيفة، اتصل 0912345678", category: "سيارات", price: 25000, city: "طرابلس", status: "approved",
  phone: "0912345678", whatsapp: "0912345678", address: "شارع", mapLink: "https://maps", vin: "KNADE223766", ownerEmail: "a@b.c",
  latitude: 1, longitude: 2, ownerId: "u912345678901", images: ["https://x/0912345678.jpg", "blob:zz"], createdAt: ts(NOW - 1000), anything: "secret",
};

test("only public fields leave the server", () => {
  const l = toPublicListing("a", doc) as any;
  for (const k of ["phone", "whatsapp", "address", "mapLink", "vin", "ownerEmail", "latitude", "longitude", "anything", "createdAt"]) assert.equal(k in l, false, k);
  assert.equal(l.description, `نظيفة، اتصل ${PHONE_HIDDEN}`);
  assert.deepEqual(l.images, ["https://x/0912345678.jpg"]);
  assert.equal(l.ownerId, "u912345678901");
  assert.equal(l.createdAtMs, NOW - 1000);
  assert.deepEqual(JSON.parse(JSON.stringify(l)), l);
});

test("phone numbers in text: every way they are written, and nothing else", () => {
  for (const s of ["0912345678", "091 234 5678", "091-2345678", "+218912345678", "00218 91 234 5678", "٠٩١٢٣٤٥٦٧٨", "218-92-1234567"]) {
    assert.equal(maskPhones(`رقم ${s} الآن`), `رقم ${PHONE_HIDDEN} الآن`, s);
  }
  for (const s of ["السعر 25000", "ماشية 95000 كم", "2015 2016", "120000 - 130000", "رقم القطعة 88991234567890"]) assert.equal(maskPhones(s), s);
  assert.equal(maskPhones(undefined), "");
});

test("visible = approved, not moderated, not expired", () => {
  assert.ok(isPubliclyVisible(doc, NOW));
  for (const status of ["pending", "rejected", "active", "deleted", undefined]) assert.ok(!isPubliclyVisible({ ...doc, status }, NOW));
  assert.ok(!isPubliclyVisible({ ...doc, moderation: { state: "removed" } }, NOW));
  assert.ok(!isPubliclyVisible({ ...doc, expiresAt: ts(NOW - 1) }, NOW));
  assert.ok(isPubliclyVisible({ ...doc, expiresAt: ts(NOW + 1) }, NOW));
  assert.ok(!isPubliclyVisible(null, NOW));
});

test("a signed-in viewer gets the live document unchanged, a guest gets the public part", () => {
  const live = { id: "a", ...doc } as any;
  assert.equal(forViewer(live, true), live);
  assert.equal((forViewer(live, false) as any).phone, undefined);
});
