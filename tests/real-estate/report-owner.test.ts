// Who gets banned from a report. Whoever files a report writes every field of it, so the content itself decides.
import test from "node:test";
import assert from "node:assert/strict";
import { getTargetOwner } from "../../lib/moderation/report-owner";

const DOCS: Record<string, Record<string, unknown>> = {
  "real_estate_listings/p1": { ownerId: "owner" },
  "listings/l1": { ownerId: "owner" },
  "listings/l1/comments/c1": { userId: "writer" },
  "fridayMarket/f1": { ownerId: "owner" },
  "electronics/e1": { ownerId: "owner" },
};
const fs = { collection: (name: string) => ({ doc: (id: string) => node(`${name}/${id}`) }) };
function node(path: string): any {
  return {
    collection: (name: string) => ({ doc: (id: string) => node(`${path}/${name}/${id}`) }),
    get: async () => ({ exists: path in DOCS, data: () => DOCS[path] }),
  };
}
const forged = { ownerId: "victim" };
const owner = (report: Record<string, unknown>) => getTargetOwner(fs, report);

test("real estate: the listing names its owner, whatever the reporter wrote", async () => {
  const r = { targetType: "real_estate", propertyId: "p1", targetUserId: "victim" };
  assert.equal(await owner(r), "owner");
  assert.equal(await owner({ ...r, targetMeta: forged }), "owner");
});
test("real estate: nobody is named when the listing is gone", async () => {
  assert.equal(await owner({ targetType: "real_estate", propertyId: "gone", targetUserId: "victim", targetMeta: forged }), null);
});
test("real estate: a report about an advertiser's card is about the account whose card staff open", async () => {
  assert.equal(await owner({ targetType: "real_estate", targetUserId: "agent", targetMeta: forged }), "agent");
  assert.equal(await owner({ targetType: "real_estate", targetMeta: forged }), null);
});
test("a report about a user is about that user", async () => {
  assert.equal(await owner({ targetType: "user", targetId: "u1", targetMeta: forged }), "u1");
});
test("a car listing or a comment that still exists names its owner", async () => {
  assert.equal(await owner({ targetType: "listing", targetId: "l1", targetMeta: forged }), "owner");
  assert.equal(await owner({ targetType: "comment", targetId: "c1", targetMeta: { ...forged, parentListingId: "l1" } }), "writer");
});
test("a community post names its owner", async () => {
  assert.equal(await owner({ targetType: "fridayMarket", targetId: "f1", targetMeta: forged }), "owner");
});
test("electronics: the listing names its owner, a store is its owner's account, a listing that is gone names nobody", async () => {
  const r = { targetType: "electronics", targetUserId: "victim", targetMeta: forged };
  assert.equal(await owner({ ...r, electronicsId: "e1" }), "owner");
  assert.equal(await owner({ ...r, electronicsId: "gone" }), null);
  assert.equal(await owner(r), null);
  assert.equal(await owner({ targetType: "electronics_store", targetUserId: "seller", targetMeta: forged }), "seller");
});
test("nobody is named when the content is gone or the kind of report is unknown", async () => {
  const targetMeta = { ...forged, parentListingId: "l1" };
  for (const targetType of ["listing", "comment", "fridayMarket", "post", "app", undefined])
    assert.equal(await owner({ targetType, targetId: "gone", targetMeta }), null, targetType);
  assert.equal(await owner({ targetType: "comment", targetId: "c1", targetMeta: forged }), null);
});
