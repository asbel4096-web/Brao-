// Featured-request approval (server-side) against the Firestore emulator. Demo project only.
// Run (Java + firebase-tools): npx tsc -p tsconfig.featured-unit.json, then
//   firebase emulators:exec --config <a firebase.json with only a firestore emulator> --project demo-featured
//     --only firestore "node --test tests/featured/"
const { describe, test, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("FIRESTORE_EMULATOR_HOST is required (emulator only)");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { approveFeaturedRequest, ApproveError } = require("../../.featured-unit-build/featured-approve.js");

const app = initializeApp({ projectId: "demo-featured" }, "featured-test");
const db = getFirestore(app);
const ADMIN = "admin1";
const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);

async function clear() {
  for (const c of ["featuredRequests", "listings"]) {
    const s = await db.collection(c).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
}
beforeEach(async () => {
  await clear();
  await db.doc("listings/L1").set({ ownerId: "seller", title: "t", status: "approved" });
  await db.doc("featuredRequests/R1").set({ listingId: "L1", ownerId: "seller", status: "pending" });
});
after(() => setTimeout(() => process.exit(), 500));

const rejects = (p, status) => assert.rejects(p, (e) => e instanceof ApproveError && e.status === status);

describe("approveFeaturedRequest", () => {
  test("approves once: listing featured for N days, request approved", async () => {
    const r = await approveFeaturedRequest(db, ADMIN, "R1", 7, () => NOW);
    assert.equal(r.untilMs, NOW + 7 * 86400000);
    const l = (await db.doc("listings/L1").get()).data();
    assert.equal(l.featured, true);
    assert.equal(l.featuredBy, ADMIN);
    assert.equal(l.featuredUntil.toMillis(), NOW + 7 * 86400000);
    const q = (await db.doc("featuredRequests/R1").get()).data();
    assert.equal(q.status, "approved");
    assert.equal(q.durationDays, 7);
    assert.equal(q.reviewedBy, ADMIN);
  });

  test("a second approval of the same request is refused (no double grant)", async () => {
    await approveFeaturedRequest(db, ADMIN, "R1", 7, () => NOW);
    await rejects(approveFeaturedRequest(db, ADMIN, "R1", 14, () => NOW), 409);
    assert.equal((await db.doc("listings/L1").get()).data().featuredUntil.toMillis(), NOW + 7 * 86400000);
  });

  test("nobody approves a request for their own listing", async () => {
    await rejects(approveFeaturedRequest(db, "seller", "R1", 7), 403);
    assert.equal((await db.doc("listings/L1").get()).data().featured, undefined);
    assert.equal((await db.doc("featuredRequests/R1").get()).data().status, "pending");
  });

  test("only 3, 7 or 14 days", async () => {
    for (const d of [0, 1, 30, 365, -7, NaN]) await rejects(approveFeaturedRequest(db, ADMIN, "R1", d), 400);
    assert.equal((await db.doc("listings/L1").get()).data().featured, undefined);
  });

  test("missing request or listing is refused without writing", async () => {
    await rejects(approveFeaturedRequest(db, ADMIN, "nope", 7), 404);
    await db.doc("featuredRequests/R2").set({ listingId: "gone", ownerId: "seller", status: "pending" });
    await rejects(approveFeaturedRequest(db, ADMIN, "R2", 7), 404);
    assert.equal((await db.doc("featuredRequests/R2").get()).data().status, "pending");
  });
});
