// Electronics model against contracts/bratsho_contracts.json → electronics.
// The server runs the same cases in functions/test/unit/electronics_core.test.cjs, the app in test/electronics.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as el from "../../lib/electronics/core";

const c = JSON.parse(readFileSync(join(process.cwd(), "contracts", "bratsho_contracts.json"), "utf8")).electronics;
const seed = (list: { id: string }[], id: string): any => structuredClone(list.find((x) => x.id === id));

/** One case of the contract as (document, context). See electronics.caseFormat. */
function read(k: any): [el.Doc, el.ListingContext] {
  const id: string = k.category ?? "phones";
  const cat = { ...seed(c.categories, id), ...k.setCategory };
  if (k.addField) cat.fields.push(structuredClone(k.addField));
  if (k.fieldOff) cat.fields.find((f: any) => f.key === k.fieldOff).active = false;
  if (k.optionOff) cat.fields.find((f: any) => f.key === k.optionOff[0]).options.find((o: any) => o.id === k.optionOff[1]).active = false;
  const brand = { ...seed(c.brands, "apple"), ...k.setBrand };
  if (!k.setBrand?.categoryIds) brand.categoryIds.push(id);
  const base = { ...structuredClone(c.validListing), categoryId: id };
  const doc = k.only ? structuredClone(k.only) : { ...base, ...structuredClone(k.set ?? {}) };
  for (const f of k.unset ?? []) delete doc[f];
  if (k.specs) doc.specs = { ...doc.specs, ...k.specs };
  return [doc, {
    category: k.noCategory ? null : el.parseCategory(id, cat),
    brand: k.noBrand ? null : el.parseBrand(brand.id, brand),
    stored: k.stored ? { ...base, ...structuredClone(k.stored) } : null,
  }];
}

test("options, limits and lists match the contract", () => {
  const pairs: [unknown, unknown][] = [
    [el.CONDITIONS, c.conditions], [el.WARRANTY_TYPES, c.warrantyTypes], [el.SELLER_TYPES, c.sellerTypes],
    [el.FIELD_TYPES, c.fieldTypes], [el.STATUSES, c.statuses], [el.PUBLIC_STATUSES, c.publiclyVisible],
    [el.QUOTA_STATUSES, c.quotaConsuming], [el.LIFETIME_DAYS, c.lifetimeDays], [el.REPORT_TARGETS, c.reportTargetTypes],
    [el.QUOTA_DEFAULTS, { individual: c.quota.individual, store: c.quota.store }],
    [el.REVIEW_FIELDS, c.reviewFields], [el.INVOICE_FIELDS, c.invoiceFields], [el.LIMITS, c.limits],
    [el.CATEGORY_LIMITS, c.categoryLimits], [el.STORE_STATUSES, c.store.statuses],
    [el.STORE_RECHECK_FIELDS, c.store.recheckFields], [el.STORE_LIMITS, c.store.limits], [el.CITIES, c.cities],
    [el.OWNER_ACTIONS, Object.fromEntries(Object.entries<any>(c.ownerActions).map(([k, v]) => [k, { from: v.from, to: v.to }]))],
  ];
  for (const [ours, contract] of pairs) assert.deepEqual(ours, contract);
});

for (const k of c.validationCases) {
  test(`validateListing: ${k.name}`, () => assert.deepEqual(el.validateListing(...read(k)), k.errors));
}
for (const k of c.leakCases) test(`leakedId: ${k.name}`, () => assert.equal(el.leakedId(k.text, k.serial), k.expect));
for (const k of c.store.cases) {
  test(`validateStore: ${k.name}`, () => assert.deepEqual(el.validateStore({ ...c.store.valid, ...k.set }), k.errors));
}

test("search words, edits, official names and store links", () => {
  for (const k of c.tokenCases) assert.deepEqual(el.searchTokens(k.parts), k.tokens);
  for (const k of c.queryCases) assert.equal(el.queryToken(k.text), k.expect, k.text);
  for (const k of c.editCases) assert.equal(el.statusAfterEdit(k.status, k.changed), k.expect, JSON.stringify(k));
  for (const k of c.store.reservedNameCases) assert.equal(el.isReservedName(k.name), k.reserved, k.name);
  for (const k of c.store.slugCases) assert.equal(el.isStoreSlug(k.slug), k.ok, k.slug);
});

test("every seed category and brand is readable in both languages", () => {
  for (const raw of c.categories) {
    const cat = el.parseCategory(raw.id, raw);
    assert.equal(cat.fields.length, raw.fields.length, raw.id);
    assert.ok(cat.icon && cat.subcategories.every((s) => s.nameAr && s.nameEn), raw.id);
    for (const f of cat.fields) assert.notEqual(f.labelAr, f.key, `${raw.id}.${f.key}`);
  }
  for (const raw of c.brands) assert.equal(el.parseBrand(raw.id, raw).nameEn, raw.nameEn);
});

test("a Firestore document opens, and a broken one does not throw", () => {
  const l = el.parseListing("x", { ...c.validListing, status: "approved", publishedAt: { toMillis: () => 7 }, vipUntil: { seconds: 2 } });
  assert.deepEqual([l.title, l.price, l.publishedAt, l.vipUntil], [c.validListing.title, 3200, 7, 2000]);
  assert.equal(el.parseListing("x", { price: "abc", images: 4, specs: [] }).price, 0);
  assert.equal(el.parseStore("u", null).visible, false);
});

test("prices, plans, flash prices, auctions and offers answer as the contract says", () => {
  const m = c.money, now = m.now, listing = (o: object) => el.parseListing("l", { status: "approved", price: 1000, ...o });
  assert.deepEqual([el.PRICE_DEFAULTS, el.PLANS, el.PROMO_DAYS, el.PLAN_DAYS], [m.prices, m.plans, m.promoDays, m.planDays]);
  assert.deepEqual([el.FLASH, el.AUCTION, el.OFFER, el.OFFER_STATUSES, el.PRICE_STATS], [m.flash, m.auction, m.offer, m.offerStatuses, m.priceStats]);
  for (const k of m.flashCases) {
    const l = listing(k.listing);
    assert.deepEqual([el.priceNow(l, now), el.percentOff(l.price, el.priceNow(l, now))], [k.price, k.percentOff]);
  }
  for (const k of m.bidCases) assert.deepEqual(el.bidRange(k), { min: k.min, max: k.max });
  for (const k of m.offerCases) {
    const o = el.parseOffer("o", k.offer);
    assert.deepEqual([el.offerStatusNow(o, now), el.offerActions(o, k.uid, now)], [k.status, k.actions]);
  }
  const category = el.parseCategory("phones", m.priceKeyCategory);
  for (const k of m.priceKeyCases) assert.equal(el.priceKey(category, k.item), k.key);
  for (const k of m.storeCases) assert.equal(el.isGoldStore(el.parseStore("u", k.store), now), k.gold);
  assert.deepEqual(el.ownerActionsNow(listing({ expiresAt: now + 1, auctionId: "a", auctionEndsAt: now + 1 }), now), m.auctionOwnerActions);
  for (const k of m.planCases) {
    const q = el.planQuote(el.parseSubscription(k.subscription), k.plan, m.prices, now);
    if (k.quote.reason) assert.ok(!q.ok && q.reason === k.quote.reason);
    else assert.ok(q.ok && q.kind === k.quote.kind && q.price === k.quote.price && q.credit === k.quote.credit && q.until === k.quote.until);
  }
});
