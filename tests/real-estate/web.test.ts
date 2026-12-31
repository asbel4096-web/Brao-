// The website's own real-estate logic: link filters, map cells, owner and reviewer steps, the form. Same rules as the app.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as re from "../../lib/real-estate/core";
import * as q from "../../lib/real-estate/query";
import * as m from "../../lib/real-estate/map";
import * as f from "../../lib/real-estate/form";

const c = JSON.parse(readFileSync(join(process.cwd(), "contracts", "bratsho_contracts.json"), "utf8")).realEstate;
const NOW = Date.UTC(2026, 11, 30);
const DAY = 86400000;
const property = (over: Record<string, unknown> = {}) =>
  re.parseProperty("p1", { ...c.validDraft, ownerId: "u1", status: "approved", expiresAt: NOW + DAY, ...over });

/* ---- advertiser card, promotion, links ---- */
test("advertiser card limits and promotion match the contract", () => {
  assert.deepEqual(re.AGENT_LIMITS, c.agent.limits);
  assert.equal(re.FEATURE_DAYS, c.promotion.days);
  assert.equal(re.FEATURE_GRANT_MAX_DAYS, c.promotion.grantMaxDays);
  assert.equal(re.propertyPath("abc"), c.links.listing.replace("{listingId}", "abc"));
  assert.equal(re.agentPath("u"), c.links.advertiser.replace("{uid}", "u"));
});
for (const k of c.agent.cases) {
  test(`validateAgent: ${k.name}`, () => assert.deepEqual(re.validateAgent({ ...c.agent.valid, ...k.set }), k.errors));
}
for (const k of c.business.cases) {
  test(`validateBusiness: ${k.name}`, () => assert.deepEqual(re.validateBusiness({ ...c.business.valid, ...k.set }), k.errors));
}
test("proof of business equals the contract, and who has to wait", () => {
  const b = c.business;
  assert.deepEqual([re.BUSINESS_TYPES, Object.keys(re.BUSINESS_STATUSES), re.BUSINESS_LIMITS, re.BUSINESS_ACTIONS], [b.types, b.statuses, b.limits, b.actions]);
  assert.deepEqual([re.BUSINESS_ERROR, re.BUSINESS_PATH], [b.errorCode, c.links.business]);
  for (const s of [undefined, null, ...b.statuses]) {
    assert.equal(re.businessBlocks("individual", s, true), false);
    assert.equal(re.businessBlocks("office", s), !["pending", "verified"].includes(s), s);
    assert.equal(re.businessBlocks("company", s, true), s !== "verified", s);
  }
  assert.deepEqual([re.parseBusiness("u", { type: 5, revision: "x" }).revision, re.parseBusiness("u", {}).status], [0, "pending"]);
});
test("a hidden card without a name is still read", () => {
  const a = re.parseAgent("u", { staffHidden: true, review: { reason: "بيانات مضللة", note: "رقم غير صحيح" } });
  assert.equal(a.staffHidden, true);
  assert.equal(a.name, "");
  assert.equal(a.hiddenReason, "بيانات مضللة\nرقم غير صحيح");
});
test("the page that sells promotion is outside the addresses the app opens", () => {
  assert.ok(!re.promotePath("x").startsWith("/real-estate"));
});
test("whatsapp numbers get the country code once", () => {
  for (const raw of ["0911234567", "911234567", "218911234567", "+218911234567", "00218911234567"])
    assert.equal(re.whatsappDigits(raw), "218911234567", raw);
  assert.equal(re.whatsappDigits(null), null);
});
test("a chat id leads to its property, and a car chat does not", () => {
  assert.equal(re.chatListingPath("re-abc-1"), "/real-estate/abc-1");
  assert.equal(re.chatListingPath("carId"), "/listings/carId");
});

test("the chat of a property is the one the app opens", () => {
  assert.equal(re.propertyChatId("zed", "amy", "id-1"), "amy_zed_re-id-1");
  assert.equal(re.propertyChatId("amy", "zed", "id-1"), "amy_zed_re-id-1");
});
test("a report leads staff to the listing, or to the card", () => {
  assert.equal(re.reportedPropertyPath({ targetType: "real_estate", propertyId: "p", targetUserId: "u" }, "r1"), "/real-estate/p?report=r1");
  assert.equal(re.reportedPropertyPath({ targetType: "real_estate", targetUserId: "u" }), "/real-estate/advertiser/u");
  assert.equal(re.reportedPropertyPath({ targetType: "listing", targetUserId: "u" }), null);
});

/* ---- reading a document ---- */
test("review, promotion and video are read", () => {
  const p = property({
    review: { reason: "صور غير واضحة", note: "أعد التصوير" }, revision: 4, removedBy: "staff",
    featuredUntil: { seconds: (NOW + DAY) / 1000 }, featuredLeftMs: 5, publishedAt: NOW,
    video: { url: "https://e.com/v.mp4", durationSec: 9, sizeBytes: 100 },
  });
  assert.equal(p.reviewReason, "صور غير واضحة\nأعد التصوير");
  assert.equal(p.revision, 4);
  assert.equal(p.removedBy, "staff");
  assert.equal(p.publishedAt, NOW);
  assert.ok(re.isFeatured(p, NOW) && !re.isFeatured(p, NOW + 2 * DAY));
  assert.equal(p.featuredWaiting, true);
  assert.deepEqual(p.video, { url: "https://e.com/v.mp4", durationSec: 9, sizeBytes: 100 });
  const bare = property({ video: { url: 3 }, review: "x", revision: "2" });
  assert.deepEqual([bare.video, bare.reviewReason, bare.revision, bare.featuredWaiting], [null, null, 0, false]);
});

/* ---- owner and reviewer ---- */
test("what an owner can do now", () => {
  assert.deepEqual(re.ownerActionsNow(property(), NOW), ["edit", "pause", "renew", "delete"]);
  assert.deepEqual(re.ownerActionsNow(property({ status: "paused" }), NOW), ["edit", "resume", "renew", "delete"]);
  // Over: no way back but renewing, even before the hourly job marks it.
  assert.deepEqual(re.ownerActionsNow(property({ status: "paused", expiresAt: NOW - 1 }), NOW), ["edit", "renew", "delete"]);
  assert.equal(re.propertyStatusNow(property({ expiresAt: NOW - 1 }), NOW), "expired");
  assert.deepEqual(re.ownerActionsNow(property({ expiresAt: NOW - 1 }), NOW), ["edit", "renew", "delete"]);
  assert.deepEqual(re.ownerActionsNow(property({ status: "removed" }), NOW), []);
});
test("what a reviewer can decide", () => {
  const of = (status: string, removedBy?: string) => re.reviewDecisions(property({ status, removedBy }));
  assert.deepEqual(of("pending"), ["approve", "requestChanges", "reject", "remove"]);
  assert.deepEqual(of("rejected"), ["approve", "remove"]);
  assert.deepEqual(of("approved"), ["remove"]);
  assert.deepEqual(of("removed", "staff"), ["restore"]);
  assert.deepEqual(of("removed", "owner"), []);
});
test("an owner sees what staff removed, not what they deleted", () => {
  assert.ok(re.isListedForOwner(property({ status: "removed", removedBy: "staff" })));
  assert.ok(!re.isListedForOwner(property({ status: "removed", removedBy: "owner" })));
});
test("a decision needs its reason before it is sent", () => {
  assert.equal(re.reviewProblem("approve", "", ""), null);
  assert.ok(re.reviewProblem("requestChanges", "", "  "));
  assert.equal(re.reviewProblem("requestChanges", "", "أضف صوراً"), null);
  assert.ok(re.reviewProblem("reject", "", ""));
  assert.equal(re.reviewProblem("reject", "spam", ""), null);
  assert.ok(re.reviewProblem("remove", "other", "x"));
  assert.equal(re.reviewProblem("remove", "other", "سبب واضح"), null);
});

/* ---- link filters ---- */
test("filters survive the trip through a link", () => {
  const params = {
    purpose: "rent", type: "villa", period: "monthly", city: "طرابلس", text: "حي الأندلس", advertiser: "office",
    priceMin: "500", priceMax: "2000", areaMin: "100", rooms: "3", amenities: "parking,pool", sort: "cheapest",
  };
  const query = q.parseQuery(params);
  assert.deepEqual(q.queryParams(query), params);
  assert.deepEqual(q.queryParams(q.parseQuery(Object.fromEntries(new URLSearchParams(q.listPath(query).split("?")[1])))), params);
  assert.ok(q.mapPath(query).startsWith("/real-estate/map?"));
  assert.equal(q.listPath(q.parseQuery({})), "/real-estate/list");
});
test("unknown and unfitting filters are ignored", () => {
  assert.deepEqual(q.queryParams(q.parseQuery({
    purpose: "steal", type: "toString", period: "monthly", city: "x".repeat(61), priceMin: "-4", areaMax: "1.5", sort: "random", amenities: "pool,gold",
  })), { amenities: "pool" });
  assert.deepEqual(q.queryParams(q.parseQuery({ type: "land", rooms: "3" })), { type: "land" });
  assert.deepEqual(q.queryParams(q.parseQuery({ priceMin: "900", priceMax: "100" })), { priceMin: "100", priceMax: "900" });
});
test("changing a filter drops what no longer fits", () => {
  const rent = q.parseQuery({ purpose: "rent", period: "daily", type: "villa", rooms: "4" });
  assert.deepEqual(q.queryParams(q.changeQuery(rent, { purpose: "sale" })), { purpose: "sale", type: "villa", rooms: "4" });
  assert.deepEqual(q.queryParams(q.changeQuery(rent, { type: "land", period: null })), { purpose: "rent", type: "land" });
});
test("the server filters what it can, the browser the rest", () => {
  const query = q.parseQuery({ purpose: "sale", type: "apartment", priceMin: "10", priceMax: "400000", rooms: "3", text: "الأندلس شقه", amenities: "pool" });
  assert.deepEqual(q.equalityFilters(query, "LY"), { countryCode: "LY", status: "approved", purpose: "sale", propertyType: "apartment" });
  assert.deepEqual(q.serverPrice(query), [null, null]);
  assert.deepEqual(q.serverPrice(q.changeQuery(query, { sort: "cheapest" })), [10, 400000]);
  assert.ok(q.matches(query, property({ amenities: ["pool", "ac"] })));
  assert.ok(!q.matches(query, property()));
  assert.ok(!q.matches(query, property({ amenities: ["pool"], rooms: 2 })));
  assert.ok(!q.matches(query, property({ amenities: ["pool"], price: 400001 })));
  assert.ok(!q.matches(q.parseQuery({ text: "بنغازي" }), property()));
});

/* ---- map ---- */
test("geohash matches known values", () => {
  assert.equal(m.geohashEncode(57.64911, 10.40744, 11), "u4pruydqqvj");
  assert.equal(m.geohashEncode(32.8872, 13.1913, 5).length, 5);
});
test("cells cover the view, few and as fine as possible", () => {
  const cells = m.geohashCells(32.7, 13.0, 33.0, 13.4);
  assert.ok(cells.length > 0 && cells.length <= 8);
  for (const [lat, lng] of [[32.7, 13.0], [33.0, 13.4], [32.8872, 13.1913]])
    assert.ok(cells.some((x) => m.geohashEncode(lat, lng, 9).startsWith(x)), `${lat},${lng}`);
  assert.ok(m.geohashCells(-90, -180, 90, 180).length >= 1);
  assert.equal(new Set(cells).size, cells.length);
});
test("pins too close to draw apart are one; zoomed in only the same point is", () => {
  const at = (id: string, lat: number, lng: number) => ({ ...property(), id, location: { lat, lng } });
  const list = [at("a", 32.88, 13.19), at("b", 32.8801, 13.1901), at("c", 32.88, 13.19), { ...property(), location: null }];
  assert.equal(m.groupForMap(list, 6).length, 1);
  assert.deepEqual(m.groupForMap(list, 18).map((g) => g.length).sort(), [1, 2]);
});

/* ---- form ---- */
const filled = () => {
  let s = f.emptyForm("id-12345678", "LY");
  for (const [k, v] of Object.entries<any>(c.validDraft)) if (k !== "images") s = f.setField(s, k, v);
  return { ...s, images: ["https://e.com/1.jpg"] };
};
test("a filled form has no problems in any step and sends the contract's draft", () => {
  const s = filled();
  for (let i = 0; i < f.FORM_STEPS; i++) assert.deepEqual(f.stepErrors(s, i), {}, `step ${i}`);
  const unset = Object.fromEntries(c.keptWhenAbsent.map((k: string) => [k, null]));
  assert.deepEqual(f.formPayload(s), { ...unset, ...c.validDraft, countryCode: "LY", images: ["https://e.com/1.jpg"] });
});
test("each problem belongs to one step", () => {
  const s = f.emptyForm("id-12345678", "LY");
  assert.deepEqual(Object.keys(f.stepErrors(s, 0)).sort(), ["advertiserType", "propertyType", "purpose"]);
  assert.deepEqual(Object.keys(f.stepErrors(s, 1)).sort(), ["area", "description", "price", "title"]);
  assert.deepEqual(Object.keys(f.stepErrors(s, 2)), ["city"]);
  assert.deepEqual(f.stepErrors(s, 3), { images: "required" });
  // Files picked but not uploaded yet stand in for their links.
  assert.deepEqual(f.stepErrors({ ...s, images: ["local:1"] }, 3), {});
});
test("changing the type or purpose removes what it does not take", () => {
  const rent = f.setField(f.setField(filled(), "purpose", "rent"), "rentPeriod", "daily");
  assert.equal(f.setField(rent, "purpose", "sale").fields.rentPeriod, undefined);
  const land = f.setField(filled(), "propertyType", "land");
  assert.deepEqual([land.fields.rooms, land.fields.bathrooms], [undefined, undefined]);
  const placed = f.setField(f.setField(filled(), "location", { lat: 1, lng: 2 }), "locationPrecision", "approximate");
  assert.equal(f.setField(placed, "location", null).fields.locationPrecision, undefined);
  assert.equal(f.setField(filled(), "district", "").fields.district, undefined);
});
test("editing keeps the exact point and knows what changed", () => {
  const p = property({ location: { lat: 32.89, lng: 13.19 }, locationPrecision: "approximate", district: "حي" });
  const s = f.formOf(p, { lat: 32.8872, lng: 13.1913 });
  assert.deepEqual(s.fields.location, { lat: 32.8872, lng: 13.1913 });
  assert.equal(s.fields.locationPrecision, "approximate");
  assert.deepEqual(f.changedFields(s, s), []);
  assert.deepEqual(f.changedFields(s, f.setField(s, "price", 5)), ["price"]);
  assert.deepEqual(f.changedFields(s, { ...s, images: [...s.images].concat("local:2") }), ["images"]);
  assert.deepEqual(f.changedFields(s, f.setField(s, "location", { lat: 32.8872, lng: 13.1913 })), []);
});
test("numbers typed on an Arabic keyboard", () => {
  assert.equal(f.parseNumber("٣٥٠٠٠٠"), 350000);
  assert.equal(f.parseNumber("1,250.5"), 1250.5);
  assert.equal(f.parseNumber("-2"), -2);
  assert.equal(f.parseNumber(""), null);
  assert.equal(f.parseNumber("abc"), null);
  assert.equal(f.cleanPhone("+٢١٨ 91-123"), "+21891123");
});
test("errors are told in Arabic", () => {
  assert.equal(f.errorText("images", "required"), "أضف صورة واحدة على الأقل");
  assert.equal(f.errorText("title", "too_short"), "اكتب 5 حرفاً على الأقل");
});
