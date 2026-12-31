import assert from "node:assert/strict";
import test from "node:test";
import { PRICE_DEFAULTS, PROMO_DAYS, parseOffer } from "../../lib/electronics/core";
import { PRICE_LABELS, bidChoices, leftText, offerLine, planLines, purchaseRequest, rotationStart } from "../../lib/electronics/deals";

test("a purchase carries only the fields of its service", () => {
  assert.deepEqual(purchaseRequest({ service: "promo", listingId: "a", kind: "vip", price: 30, uid: "other", days: 90 }),
    { callable: "purchaseElectronicsPromo", data: { listingId: "a", kind: "vip", price: 30 } });
  assert.deepEqual(purchaseRequest({ service: "plan", plan: "gold", price: 250 }), { callable: "purchaseElectronicsPlan", data: { plan: "gold", price: 250 } });
});
test("a free use never carries a price", () => {
  assert.deepEqual(purchaseRequest({ service: "flash", listingId: "a", flashPrice: 9, usePlan: true, price: 1 })?.data, { listingId: "a", flashPrice: 9, usePlan: true });
  assert.equal("usePlan" in (purchaseRequest({ service: "flash", listingId: "a", usePlan: "yes", price: 1 })?.data ?? {}), false);
});
test("unknown services are refused, also those every object has", () => {
  for (const service of ["", "refund", "constructor", "__proto__", "toString", null, 5]) assert.equal(purchaseRequest({ service }), null);
  assert.equal(purchaseRequest(null), null);
});
test("every priced service has a label", () => assert.deepEqual(Object.keys(PRICE_LABELS).sort(), Object.keys(PRICE_DEFAULTS).sort()));
test("time left", () => {
  assert.equal(leftText(-5), "00:00:00");
  assert.equal(leftText(2 * 3600_000 + 5 * 60_000 + 9_000), "02:05:09");
  assert.equal(leftText(86_400_000), "يوم");
  assert.equal(leftText(2 * 86_400_000 + 3 * 3600_000), "يومان و3 س");
});
test("ready bids start at the least accepted and never pass the most", () => {
  const all = bidChoices({ startPrice: 100, current: null });
  assert.equal(all[0], 100);
  assert.ok(all.every((n, i) => Number.isInteger(n) && (i === 0 || n > all[i - 1])));
});
test("an offer that ran out is not waiting for an answer", () => {
  const o = parseOffer("l_b", { listingId: "l", buyerId: "b", sellerId: "s", amount: 5, status: "pending", turn: "seller", rev: 1, expiresAt: { toMillis: () => 1000 } });
  assert.equal(offerLine(o, "s", 500), "ينتظر ردك");
  assert.equal(offerLine(o, "b", 500), "ينتظر رد الطرف الآخر");
  assert.equal(offerLine(o, "s", 1500), "انتهى العرض بلا اتفاق");
});
test("the second read of a full row starts after the first one", () => {
  const at = (...r: number[]) => rotationStart(1000, () => r.shift() as number);
  assert.equal(at(0, 0), 1000);
  assert.equal(at(0.5, 0), 1000 + 0.5 * PROMO_DAYS * 86_400_000);
  assert.equal(at(0.5, 0.9), 1000 + 15 * 86_400_000);
});
test("only the golden plan has auctions and the first place", () => {
  assert.equal(planLines("silver").length, 3);
  assert.equal(planLines("gold").length, 5);
});
