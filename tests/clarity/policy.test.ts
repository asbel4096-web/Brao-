import assert from "node:assert/strict";
import { test } from "node:test";
import { contactEvent, FROM_TRACK, hasPhone, isRecordable, redactLink, sectionEvent } from "../../lib/clarity/policy";

const O = "https://bratshocar.com";
const u = (path: string) => new URL(path, O);

test("public pages are recordable", () => {
  for (const p of ["/", "/listings", "/listings/abc", "/listings?category=cars&min=1000&max=20000", "/@showroom",
    "/?fbclid=IwAR0123456789012", "/add-listing", "/cars/brand/toyota/camry", "/spare-parts/tripoli", "/car-services", "/guides/x", "/real-estate/list?purpose=rent", "/real-estate/projects/abc", "/real-estate/office/x", "/traders/uid1", "/privacy/"]) {
    assert.equal(isRecordable(u(p)), true, p);
  }
});

test("private and unknown pages are not", () => {
  for (const p of ["/messages", "/messages/a_b_c", "/login?redirect=/x", "/verify-phone", "/wallet", "/wallet/recharge", "/profile",
    "/profile/edit", "/settings", "/verification", "/ownership-proof/1", "/admin", "/admin/users/1", "/notifications", "/favorites",
    "/delete-account", "/my-listings", "/real-estate/business", "/real-estate/requests", "/real-estate/requests/abc", "/real-estate/package", "/office-package", "/real-estate/projects/new", "/real-estate/projects/edit/1", "/real-estate/edit/1", "/service-providers/edit",
    "/electronics/mine", "/electronics/my-store/edit", "/electronics/edit/1", "/electronics/favorites", "/electronics/stats", "/electronics/deals", "/electronics-plans", "/electronics-promote/1",
    "/brand-new-page", "/listingsX", "/privacyx"]) {
    assert.equal(isRecordable(u(p)), false, p);
  }
});

test("free text, referral codes and phone numbers in the address are not recorded", () => {
  for (const p of ["/listings?q=0912345678", "/listings?q=toyota", "/?ref=ABC", "/listings?category=0912345678",
    "/listings?city=a@b.com", "/listings?category=%2B218%2091-234-5678", "/listings?token=x"]) {
    assert.equal(isRecordable(u(p)), false, p);
  }
});

test("a clicked contact link never exposes the number", () => {
  for (const href of ["tel:+218912345678", "https://wa.me/218912345678", "https://wa.me/218912345678?text=hi",
    "mailto:someone@example.com", "sms:0912345678", "https://api.whatsapp.com/send?phone=218912345678", `${O}/messages/u1_u2_l1`]) {
    const safe = redactLink(href, O);
    assert.ok(safe !== null, href);
    assert.doesNotMatch(safe!, /\d{4,}|@|u1_/, href);
  }
  assert.equal(redactLink(`${O}/listings/1`, O), null);
});

test("phone numbers in a page title", () => {
  for (const t of ["سوناتا 0912345678", "كيا 091-234 5678", "للبيع ٠٩١٢٣٤٥٦٧٨", "+218 91 234 5678"]) assert.equal(hasPhone(t), true, t);
  for (const t of ["هيونداي سوناتا 2018", "تويوتا 2015 ماشية 120000 كم", "براتشو كار"]) assert.equal(hasPhone(t), false, t);
});

test("contact events", () => {
  assert.equal(contactEvent("tel:0912345678"), "phone_click");
  assert.equal(contactEvent("https://wa.me/218912345678"), "whatsapp_open");
  assert.equal(contactEvent("https://wa.me/?text=share"), null);
  assert.equal(contactEvent(`${O}/listings/1`), null);
});

test("section events", () => {
  assert.equal(sectionEvent(u("/")), "home_open");
  assert.equal(sectionEvent(u("/tow-trucks/1")), "services_open");
  assert.equal(sectionEvent(u("/car-services/tripoli")), "services_open");
  assert.equal(sectionEvent(u("/listings?category=workshops")), "services_open");
  assert.equal(sectionEvent(u("/real-estate/list")), "real_estate_open");
  assert.equal(sectionEvent(u("/electronics")), "electronics_open");
  assert.equal(sectionEvent(u("/listings/abc")), "listing_view");
  assert.equal(sectionEvent(u("/add-listing")), "ad_started");
  assert.equal(sectionEvent(u("/listings?category=cars")), null);
});

test("event names are fixed words", () => {
  for (const name of Object.values(FROM_TRACK)) assert.match(name, /^[a-z_]+$/);
});
