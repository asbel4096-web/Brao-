// Feature 16 — contract tests: the website's constants, payloads and rules must match
// contracts/bratsho_contracts.json (the app runs the same file in test/contracts).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LISTING_STATUSES } from "../../lib/types";
import {
  VERIFICATION_STATUSES,
  VERIFICATION_STATUS_NOT_VERIFIED,
  isVerifiedDoc,
} from "../../lib/contracts/verification-rule";
import { buildListingPayload, initialListingForm } from "../../lib/listing-payload";
import {
  LISTING_AVAILABILITY,
  RESERVATION_HOURS,
  RESERVATION_OPEN_STATES,
  availabilityOf,
  isReserved,
} from "../../lib/waitlist/availability";
import {
  LISTING_LIFETIME_DAYS,
  REMINDER_DAYS_BEFORE,
  RENEW_PROMPT_WITHIN_DAYS,
  daysLeft,
  expiryView,
} from "../../lib/listing-expiry/expiry";
import {
  LOG_RETENTION_DAYS,
  WINDOWS_DAYS,
  DEFAULT_WINDOW_DAYS,
  SOURCES,
  COUNTRY_CODES,
} from "../../lib/search-insights/core";
import { LISTING_TRAITS, FEATURED_CITIES, OTHER_CITIES_TOKEN, OTHER_CITIES_LABEL } from "../../lib/libya-filters";
import { getCategoryConfig } from "../../lib/category-config";

const contract = JSON.parse(
  readFileSync(join(process.cwd(), "contracts", "bratsho_contracts.json"), "utf8")
);
const sorted = (xs: readonly string[]) => [...xs].sort();
const NOW = Date.UTC(2026, 11, 20, 12);

test("contract file shape", () => {
  assert.equal(contract.contractVersion, 1);
  for (const k of ["money", "time", "enums", "models", "rules", "cases"]) {
    assert.ok(k in contract, k);
  }
  for (const [model, spec] of Object.entries<any>(contract.models)) {
    for (const [field, f] of Object.entries<any>(spec.fields)) {
      if (f.enum) assert.ok(f.enum in contract.enums, `${model}.${field} → ${f.enum}`);
    }
  }
  assert.equal(contract.money.baseCurrency, "LYD");
  assert.equal(contract.money.currencyByCountry[contract.money.defaultCountry], "LYD");
});

test("listing statuses: website type = contract", () => {
  assert.deepEqual(sorted(LISTING_STATUSES), sorted(contract.enums.listingStatus));
});

test("verification statuses: website = contract", () => {
  assert.deepEqual(sorted(VERIFICATION_STATUSES), sorted(contract.enums.verificationStatus));
  assert.deepEqual(
    sorted(VERIFICATION_STATUS_NOT_VERIFIED),
    sorted(contract.enums.verificationStatusNotVerified)
  );
});

for (const c of contract.cases.isVerified) {
  test(`rules.isVerified: ${c.name}`, () => {
    const doc: Record<string, unknown> = { ...c.doc };
    const off = doc.verifiedUntilOffsetDays as number | undefined;
    delete doc.verifiedUntilOffsetDays;
    if (off !== undefined) {
      const ms = NOW + off * 86_400_000;
      // Date and a Firestore-Timestamp-like object must give the same answer.
      assert.equal(isVerifiedDoc({ ...doc, verifiedUntil: new Date(ms) }, NOW), c.expect);
      doc.verifiedUntil = { toMillis: () => ms };
    }
    assert.equal(isVerifiedDoc(doc, NOW), c.expect);
  });
}

test("a website listing payload follows models.listing", () => {
  const p = buildListingPayload(
    { ...initialListingForm, title: "تويوتا كامري", price: "85000", city: "طرابلس", category: "سيارات" },
    "user-1"
  );
  const fields = contract.models.listing.fields;
  assert.equal(typeof p.price, "number", "price must be a number, never a string");
  assert.equal(p.price, 85000);
  for (const [name, f] of Object.entries<any>(fields)) {
    if (!(name in p) || p[name] == null) continue;
    const v = p[name];
    if (f.type === "string") assert.equal(typeof v, "string", name);
    if (f.type === "number") assert.equal(typeof v, "number", name);
    if (f.type === "bool") assert.equal(typeof v, "boolean", name);
    if (f.type === "list") assert.ok(Array.isArray(v), name);
    if (f.enum) assert.ok(contract.enums[f.enum].includes(v), `${name}=${String(v)}`);
  }
  if ("status" in p) assert.ok(contract.enums.listingStatus.includes(p.status));
});

test("F01: availability values, durations and open states match", () => {
  assert.deepEqual(sorted(LISTING_AVAILABILITY), sorted(contract.enums.listingAvailability));
  assert.deepEqual([...RESERVATION_HOURS], contract.enums.reservationHours);
  assert.deepEqual(sorted(RESERVATION_OPEN_STATES), sorted(contract.enums.reservationStateOpen));
});

for (const c of contract.cases.availability) {
  test(`F01 availability: ${c.expect} ${JSON.stringify(c.doc.reservation ?? {})}`, () => {
    assert.equal(availabilityOf(c.doc), c.expect);
    assert.equal(isReserved(c.doc), c.expect === "reserved" || c.expect === "waitlist_active");
  });
}

test("F02: lifetime numbers match the contract", () => {
  assert.equal(LISTING_LIFETIME_DAYS, contract.listingLifetime.lifetimeDays);
  assert.deepEqual([...REMINDER_DAYS_BEFORE], contract.listingLifetime.reminderDaysBefore);
  assert.equal(RENEW_PROMPT_WITHIN_DAYS, contract.listingLifetime.renewPromptWithinDays);
});

test("F02: expiry view (owner card / renew prompt)", () => {
  const D = 86_400_000;
  assert.equal(daysLeft(NOW + 10 * D - 3_600_000, NOW), 10);
  assert.equal(daysLeft(NOW - 1, NOW), 0);
  assert.equal(daysLeft(undefined, NOW), null);
  assert.equal(expiryView({ status: "approved", expiresAt: NOW + 20 * D }, NOW)?.prompt, false);
  const soon = expiryView({ status: "approved", expiresAt: NOW + 2 * D }, NOW)!;
  assert.equal(soon.prompt, true);
  assert.equal(soon.urgent, true);
  assert.equal(soon.title, "إعلانك ينتهي خلال 2 أيام");
  assert.equal(expiryView({ status: "approved", expiresAt: NOW + D / 2 }, NOW)?.title, "إعلانك ينتهي غداً");
  const gone = expiryView({ status: "expired", expiresAt: NOW - D }, NOW)!;
  assert.equal(gone.expired, true);
  assert.equal(gone.title, "انتهى إعلانك");
  assert.equal(expiryView({ status: "approved", sold: true, expiresAt: NOW + D }, NOW), null);
  assert.equal(expiryView({ status: "pending" }, NOW), null);
  assert.equal(expiryView({ status: "approved" }, NOW), null);
  assert.equal(expiryView({ status: "approved", expiresAt: { seconds: (NOW + D) / 1000 } }, NOW)?.daysLeft, 1);
});

test("F03: search analytics numbers, sources and countries match the contract", () => {
  const sa = contract.searchAnalytics;
  assert.equal(LOG_RETENTION_DAYS, sa.retentionDays);
  assert.deepEqual([...WINDOWS_DAYS], sa.windowsDays);
  assert.equal(DEFAULT_WINDOW_DAYS, sa.defaultWindowDays);
  assert.deepEqual(sorted(SOURCES), sorted(contract.enums.searchLogSource));
  assert.deepEqual(sorted(COUNTRY_CODES), sorted(Object.keys(contract.money.currencyByCountry)));
});

test("F04: Libyan filters, featured cities and seller-declared fields match the contract", () => {
  const lf = contract.libyaMarketFilters;
  assert.deepEqual(
    LISTING_TRAITS.map((t) => ({ ...t })),
    lf.traits.map((t: Record<string, unknown>) => ({ ...t })),
  );
  assert.deepEqual(FEATURED_CITIES, lf.featuredCities);
  assert.equal(OTHER_CITIES_TOKEN, lf.otherCitiesToken);
  assert.equal(OTHER_CITIES_LABEL, lf.otherCitiesLabel);
  const car = getCategoryConfig("سيارات").fields;
  for (const k of ["inspectionStatus", "ownershipTransfer", "mechanicalCondition"]) {
    const f = car.find((x) => x.key === k);
    assert.ok(f, k);
    assert.deepEqual(sorted(f!.options ?? []), sorted(contract.enums[k]), k);
  }
  assert.equal(contract.models.listing.fields.sellerKind.serverOnly, true);
});

test("F05 price drop alerts: favourites carry listingId (the server finds watchers by it)", () => {
  const p = contract.priceDropAlerts;
  assert.equal(p.favoriteListingIdField, "listingId");
  assert.equal(p.notificationType, "price_drop");
  const hook = readFileSync(join(process.cwd(), "hooks", "useFavorites.ts"), "utf8");
  // every favourite the website writes includes listingId: listing.id
  const writes = hook.match(/setDoc\(ref, \{[\s\S]*?\}\);/g) ?? [];
  assert.ok(writes.length >= 1, "setDoc writes found");
  for (const w of writes) assert.match(w, new RegExp(`${p.favoriteListingIdField}: listing\.id`));
  const page = readFileSync(join(process.cwd(), "app", "(public)", "notifications", "page.tsx"), "utf8");
  assert.match(page, new RegExp(`n\.type === "${p.notificationType}"`));
});
