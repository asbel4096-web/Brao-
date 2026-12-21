// F08 — «اطلب قطعة» on the website: labels and limits match contracts "partRequests"; documents parse.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  PART_REQUEST_STATUSES, ACTIVE_STATUSES, ACCEPTS_OFFERS, PART_CONDITIONS, OFFER_CONDITIONS, OFFER_STATUSES,
  PART_REQUEST_LIMITS, STATUS_TONE, parseRequest, parseOffer, carLine, acceptsOffers, offerValid, sortOffers,
  newRequestId, directChatId,
} from "../../lib/part-requests/core";

const root = join(__dirname, "..", "..", "..");
const k = JSON.parse(readFileSync(join(root, "contracts", "bratsho_contracts.json"), "utf8")).partRequests;
const labels = (key: string) => Object.fromEntries(k[key].map((x: any) => [x.id, x.label]));
const ts = (ms: number) => ({ toMillis: () => ms });

test("constants match the contract", () => {
  assert.deepEqual(PART_REQUEST_STATUSES, labels("statuses"));
  assert.deepEqual(PART_CONDITIONS, labels("conditions"));
  assert.deepEqual(OFFER_STATUSES, labels("offerStatuses"));
  assert.deepEqual(ACTIVE_STATUSES, k.activeStatuses);
  assert.deepEqual(ACCEPTS_OFFERS, k.acceptsOffers);
  assert.deepEqual(OFFER_CONDITIONS, k.offerConditions);
  assert.deepEqual(PART_REQUEST_LIMITS, k.limits);
  for (const s of Object.keys(PART_REQUEST_STATUSES)) assert.ok(STATUS_TONE[s], s);
});

test("a request parses with defaults; accepts offers only while open and before expiry", () => {
  const now = 1_000_000;
  const r = parseRequest("r1", { buyerId: "b1", partName: "فلتر", brand: "تويوتا", model: "كامري", year: 2017, status: "open", expiresAt: ts(now + 1) });
  assert.equal(carLine(r), "تويوتا كامري 2017");
  assert.equal(r.condition, "any");
  assert.equal(r.currency, "LYD");
  assert.equal(acceptsOffers(r, now), true);
  assert.equal(acceptsOffers(r, now + 2), false);
  assert.equal(acceptsOffers({ ...r, status: "under_review" }, now), false);
  assert.equal(parseRequest("x", {}).status, "open");
});

test("offers: valid while active and in date; withdrawn hidden; accepted first, then cheapest", () => {
  const now = 1_000;
  const a = parseOffer("a", { price: 200, status: "active", validUntil: ts(now + 5), images: ["u", 3] });
  const b = parseOffer("b", { price: 100, status: "active" });
  const c = parseOffer("c", { price: 50, status: "withdrawn" });
  const d = parseOffer("d", { price: 300, status: "accepted" });
  assert.deepEqual(a.images, ["u"]);
  assert.equal(offerValid(a, now), true);
  assert.equal(offerValid(a, now + 6), false);
  assert.equal(offerValid(c, now), false);
  assert.deepEqual(sortOffers([a, b, c, d]).map((o) => o.sellerId), ["d", "b", "a"]);
});

test("ids: 20 safe characters; the chat thread id matches the app's", () => {
  assert.match(newRequestId(), /^[A-Za-z0-9]{20}$/);
  assert.notEqual(newRequestId(), newRequestId());
  assert.equal(directChatId("zed", "abe"), "abe_zed");
});
