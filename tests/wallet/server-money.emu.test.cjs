// Wallet Phase 0 (2026-12-17): website money helpers against the Firestore emulator. Demo project only.
// Run (Java + firebase-tools): npx tsc -p tsconfig.wallet-unit.json, then
//   firebase emulators:exec --config <a firebase.json with only a firestore emulator> --project demo-wallet
//     --only firestore "node --test tests/wallet/"
const { describe, test, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("FIRESTORE_EMULATOR_HOST is required (emulator only)");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const M = require("../../.wallet-unit-build/server-money.js");

const app = initializeApp({ projectId: "demo-wallet" }, "wallet-test");
const db = getFirestore(app);
const ADMIN = { uid: "admin1", email: "a@x" };

async function clear() {
  for (const c of ["topupRequests", "users", "walletTransactions", "rateLimits", "idempotencyKeys"]) {
    const s = await db.collection(c).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
}
beforeEach(async () => {
  await clear();
  await db.doc("users/u1").set({ balance: 100 });
  await db.doc("users/admin1").set({ balance: 5 });
  await db.doc("topupRequests/T1").set({ userId: "u1", amount: 50, status: "pending", paymentMethod: "bank" });
  await db.doc("topupRequests/TS").set({ userId: "admin1", amount: 500, status: "pending", paymentMethod: "bank" });
});
after(() => setTimeout(() => process.exit(), 500));

const rejects = (p, status) => assert.rejects(p, (e) => e instanceof M.MoneyError && e.status === status);
const bal = async (uid) => (await db.doc(`users/${uid}`).get()).data().balance;
const txCount = async () => (await db.collection("walletTransactions").get()).size;

describe("top-up approve / reject", () => {
  test("approve credits once and records the transaction", async () => {
    const r = await M.approveTopupRequest(db, ADMIN, "T1", null);
    assert.equal(r.balanceAfter, 150);
    assert.equal(await bal("u1"), 150);
    assert.equal(await txCount(), 1);
    assert.equal((await db.doc("topupRequests/T1").get()).data().status, "approved");
    await rejects(M.approveTopupRequest(db, ADMIN, "T1", null), 409);
    assert.equal(await bal("u1"), 150);
  });

  test("an admin cannot approve a top-up into their own wallet", async () => {
    await rejects(M.approveTopupRequest(db, ADMIN, "TS", null), 403);
    assert.equal(await bal("admin1"), 5);
    assert.equal((await db.doc("topupRequests/TS").get()).data().status, "pending");
  });

  test("reject is transactional: after reject, approve is refused and no money moves", async () => {
    await M.rejectTopupRequest(db, ADMIN, "T1", "لم يصل المبلغ");
    await rejects(M.approveTopupRequest(db, ADMIN, "T1", null), 409);
    assert.equal(await bal("u1"), 100);
    assert.equal(await txCount(), 0);
  });

  test("approve and reject at the same time: exactly one wins, and state matches money", async () => {
    const [a, r] = await Promise.allSettled([
      M.approveTopupRequest(db, ADMIN, "T1", null),
      M.rejectTopupRequest(db, ADMIN, "T1", "سبب"),
    ]);
    assert.equal([a, r].filter((x) => x.status === "fulfilled").length, 1);
    const status = (await db.doc("topupRequests/T1").get()).data().status;
    assert.equal(await bal("u1"), status === "approved" ? 150 : 100);
  });

  test("ten parallel approvals credit only once", async () => {
    const res = await Promise.allSettled(Array.from({ length: 10 }, () => M.approveTopupRequest(db, ADMIN, "T1", null)));
    assert.equal(res.filter((x) => x.status === "fulfilled").length, 1);
    assert.equal(await bal("u1"), 150);
    assert.equal(await txCount(), 1);
  });

  test("a NaN or negative amount is refused", async () => {
    await db.doc("topupRequests/TN").set({ userId: "u1", amount: "abc", status: "pending" });
    await db.doc("topupRequests/TM").set({ userId: "u1", amount: -10, status: "pending" });
    await rejects(M.approveTopupRequest(db, ADMIN, "TN", null), 400);
    await rejects(M.approveTopupRequest(db, ADMIN, "TM", null), 400);
    assert.equal(await bal("u1"), 100);
  });
});

describe("manual adjust", () => {
  test("credits and debits another user, never below zero", async () => {
    await M.adjustWalletBalance(db, ADMIN, "u1", -30, "admin_adjust", "تصحيح", null);
    assert.equal(await bal("u1"), 70);
    await rejects(M.adjustWalletBalance(db, ADMIN, "u1", -71, "admin_adjust", "تصحيح", null), 400);
    assert.equal(await bal("u1"), 70);
  });

  test("never on the caller's own wallet", async () => {
    await rejects(M.adjustWalletBalance(db, ADMIN, "admin1", 1000, "admin_adjust", "هدية", null), 403);
    assert.equal(await bal("admin1"), 5);
  });

  test("NaN and zero amounts are refused", async () => {
    for (const a of [NaN, 0, Infinity]) await rejects(M.adjustWalletBalance(db, ADMIN, "u1", a, "admin_adjust", "x", null), 400);
  });
});

describe("daily limit inside the transaction", () => {
  async function spend(i) {
    return db.runTransaction(async (tx) => {
      const slot = await M.readDailySlot(tx, db, "web_transfer", "u1", 5, "limit");
      M.takeDailySlot(tx, slot, "web_transfer", "u1");
      tx.set(db.collection("walletTransactions").doc(), { userId: "u1", i });
    });
  }
  test("20 parallel attempts: exactly 5 succeed", async () => {
    const res = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => spend(i)));
    assert.equal(res.filter((x) => x.status === "fulfilled").length, 5);
    assert.ok(res.filter((x) => x.status === "rejected").every((x) => x.reason.status === 429));
    assert.equal(await txCount(), 5);
  });

  test("the day is the Libyan day (UTC+2)", () => {
    assert.equal(M.libyaDayKey(Date.UTC(2026, 11, 17, 21, 59)), "2026-12-17");
    assert.equal(M.libyaDayKey(Date.UTC(2026, 11, 17, 22, 0)), "2026-12-18");
  });
});

describe("idempotency", () => {
  const req = (key) => new Request("http://x", { method: "POST", headers: key ? { "Idempotency-Key": key } : {} });

  test("parse: header, body, absent, invalid", () => {
    assert.equal(M.parseIdempotencyKey(req("abcdefgh-123"), {}), "abcdefgh-123");
    assert.equal(M.parseIdempotencyKey(req(), { idempotencyKey: "body_key_12345" }), "body_key_12345");
    assert.equal(M.parseIdempotencyKey(req(), {}), null);
    for (const bad of ["short", "has space here", "a/b/c/d/e/f", 12345678]) {
      assert.throws(() => M.parseIdempotencyKey(req(), { idempotencyKey: bad }), (e) => e.status === 400);
    }
  });

  async function charge(uid, key) {
    const ref = key ? M.idempotencyRef(db, "boost_purchase", uid, key) : null;
    try {
      return await db.runTransaction(async (tx) => {
        await M.assertNotReplay(tx, ref, uid);
        const u = await tx.get(db.doc(`users/${uid}`));
        const after = u.data().balance - 30;
        if (after < 0) throw new M.MoneyError("رصيد غير كافٍ", 400);
        tx.update(db.doc(`users/${uid}`), { balance: after });
        M.rememberResponse(tx, ref, uid, "boost_purchase", { ok: true, balanceAfter: after });
        return { ok: true, balanceAfter: after, fresh: true };
      });
    } catch (e) {
      if (e instanceof M.Replay) return e.response;
      throw e;
    }
  }

  test("the same key charges once, even with 8 parallel retries", async () => {
    const res = await Promise.all(Array.from({ length: 8 }, () => charge("u1", "retry-key-0001")));
    assert.equal(await bal("u1"), 70);
    assert.equal(res.filter((r) => r.fresh).length, 1);
    assert.ok(res.every((r) => r.balanceAfter === 70));
  });

  test("a different key is a new purchase; no key keeps the old behaviour", async () => {
    await charge("u1", "key-aaaaaaaa");
    await charge("u1", "key-bbbbbbbb");
    await charge("u1", null);
    assert.equal(await bal("u1"), 10);
  });

  test("keys are per user: another user's identical key is a separate purchase", async () => {
    await db.doc("users/u2").set({ balance: 100 });
    await charge("u1", "shared-key-01");
    await charge("u2", "shared-key-01");
    assert.equal(await bal("u1"), 70);
    assert.equal(await bal("u2"), 70);
  });
});
