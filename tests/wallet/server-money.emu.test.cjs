// Wallet Phase 0 (2026-12-17): website money helpers against the Firestore emulator. Demo project only.
// Wallet Task 9 (2026-12-17): the top-up, adjust and idempotency cases moved to the functions tests
// (the website routes are proxies now); the daily slot below is still used by referrals/claim.
// Run (Java + firebase-tools): npx tsc -p tsconfig.wallet-unit.json, then
//   firebase emulators:exec --config <a firebase.json with only a firestore emulator> --project demo-wallet
//     --only firestore "node --test tests/wallet/server-money.emu.test.cjs"
const { describe, test, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("FIRESTORE_EMULATOR_HOST is required (emulator only)");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const M = require("../../.wallet-unit-build/server-money.js");

const app = initializeApp({ projectId: "demo-wallet" }, "wallet-test");
const db = getFirestore(app);

async function clear() {
  for (const c of ["walletTransactions", "rateLimits"]) {
    const s = await db.collection(c).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
}
beforeEach(clear);
after(() => setTimeout(() => process.exit(), 500));

const txCount = async () => (await db.collection("walletTransactions").get()).size;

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
