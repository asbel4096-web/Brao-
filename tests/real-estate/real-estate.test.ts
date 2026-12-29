// Real estate model against contracts/bratsho_contracts.json → realEstate.
// The app runs the same cases in test/real_estate.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as re from "../../lib/real-estate/core";

const c = JSON.parse(readFileSync(join(process.cwd(), "contracts", "bratsho_contracts.json"), "utf8")).realEstate;
const options = (key: string) =>
  Object.fromEntries(c[key].map((o: { id: string; label: string }) => [o.id, o.label]));
const valid = (): Record<string, unknown> => structuredClone(c.validDraft);

test("options, limits and lists match the contract", () => {
  assert.deepEqual(re.PROPERTY_TYPES, options("propertyTypes"));
  assert.deepEqual(re.PURPOSES, options("purposes"));
  assert.deepEqual(re.RENT_PERIODS, options("rentPeriods"));
  assert.deepEqual(re.ADVERTISER_TYPES, options("advertiserTypes"));
  assert.deepEqual(re.AMENITIES, options("amenities"));
  assert.deepEqual(re.LOCATION_PRECISIONS, c.locationPrecisions);
  assert.deepEqual(re.LIMITS, c.limits);
  assert.deepEqual(re.FIELDS_BY_TYPE, c.fieldsByType);
  assert.deepEqual(re.STATUSES, c.statuses);
  assert.deepEqual(re.PUBLIC_STATUSES, c.publiclyVisible);
  assert.deepEqual(re.QUOTA_STATUSES, c.quotaConsuming);
  assert.deepEqual(re.REVIEW_FIELDS, c.reviewFields);
  assert.equal(re.QUOTA_DEFAULT, c.quotaDefault);
  assert.equal(re.LIFETIME_DAYS, c.lifetimeDays);
  assert.equal(re.REPORT_TARGET, c.reportTargetType);
  for (const [k, v] of Object.entries<any>(c.ownerActions)) {
    assert.deepEqual(re.OWNER_ACTIONS[k], { from: v.from, to: v.to }, k);
  }
  assert.equal(Object.keys(re.OWNER_ACTIONS).length, Object.keys(c.ownerActions).length);
});

for (const k of c.validationCases) {
  test(`validateProperty: ${k.name}`, () => {
    const doc = { ...valid(), ...k.set };
    for (const f of k.unset ?? []) delete doc[f];
    assert.deepEqual(re.validateProperty(doc), k.errors);
  });
}

test("NaN and Infinity are refused", () => {
  assert.deepEqual(re.validateProperty({ ...valid(), price: NaN }), { price: "invalid" });
  assert.deepEqual(re.validateProperty({ ...valid(), area: Infinity }), { area: "invalid" });
});

test("names from Object.prototype are not options", () => {
  assert.deepEqual(re.validateProperty({ ...valid(), propertyType: "constructor" }), { propertyType: "invalid" });
  assert.equal(re.ownerActionResult("toString", "approved"), null);
  assert.equal(re.parseProperty("x", { propertyType: "constructor" }).typeLabel, "عقار");
});

test("status after an owner edit", () => {
  for (const k of c.editCases) assert.equal(re.statusAfterEdit(k.status, k.changed), k.expect, JSON.stringify(k));
});

test("owner actions: allowed only from the listed statuses", () => {
  for (const [action, spec] of Object.entries<any>(c.ownerActions)) {
    for (const s of c.statuses) {
      assert.equal(re.ownerActionResult(action, s), spec.from.includes(s) ? spec.to : null, `${action} from ${s}`);
    }
  }
  assert.equal(re.ownerActionResult("approve", "pending"), null);
});

test("visible only when approved and not past its end date", () => {
  assert.equal(re.isPropertyVisible("approved", 2, 1), true);
  assert.equal(re.isPropertyVisible("approved", 1, 1), false);
  assert.equal(re.isPropertyVisible("approved", null, 1), false);
  for (const s of c.statuses) if (s !== "approved") assert.equal(re.isPropertyVisible(s, 2, 1), false, s);
});

test("approximate location and chat suffix", () => {
  assert.deepEqual(re.approximateLocation(32.88724, 13.19138), { lat: 32.89, lng: 13.19 });
  assert.equal(re.propertyChatSuffix("AbC123"), c.chatSuffix.replace("{listingId}", "AbC123"));
  assert.equal(re.propertyIdOfChatSuffix("re-AbC123"), "AbC123");
  assert.equal(re.propertyIdOfChatSuffix("AbC123"), null);
  assert.equal(re.propertyIdOfChatSuffix("re-"), null);
});

test("parseProperty reads a document and survives a broken or newer one", () => {
  const p = re.parseProperty("p1", {
    ...valid(), purpose: "rent", rentPeriod: "monthly", status: "approved",
    location: { lat: 32.89, lng: 13.19 }, locationPrecision: "approximate", expiresAt: { seconds: 10 },
  });
  assert.equal(p.typeLabel, "شقة");
  assert.equal(p.purposeLabel, "للإيجار");
  assert.equal(p.periodLabel, "شهري");
  assert.deepEqual(p.location, { lat: 32.89, lng: 13.19 });
  assert.equal(p.locationApproximate, true);
  assert.equal(p.expiresAt, 10_000);
  const q = re.parseProperty("p2", { propertyType: "castle", price: "abc", images: "x", location: { lat: "a" }, rooms: "many" });
  assert.equal(q.typeLabel, "عقار");
  assert.equal(q.price, 0);
  assert.deepEqual(q.images, []);
  assert.equal(q.location, null);
  assert.equal(q.rooms, null);
  assert.equal(q.currency, "LYD");
  assert.equal(q.status, "pending");
});
