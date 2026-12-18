// Wallet Task 9 (2026-12-17): the website money routes are thin proxies to the Cloud Functions callables.
// Runs the compiled route handlers against the functions + firestore + auth emulators. Demo project only.
//
// Run (Java 21 + firebase-tools; functions built first with `npm run build` in the functions folder):
//   npx tsc -p tsconfig.wallet-proxy.json
//   firebase emulators:exec --config <firebase.json: functions source = the functions folder, ports below>
//     --project demo-wallet-proxy --only functions,firestore,auth
//     "FUNCTIONS_BASE_URL=http://127.0.0.1:5071/demo-wallet-proxy/us-central1 node --test tests/wallet/proxy.emu.test.cjs"
//
// The functions emulator decodes ID tokens without verifying them (skipTokenVerification), so the
// tokens here are unsigned JWTs with the claims each case needs; production verifies signature and expiry.
const { describe, test, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

// Test setup only (Task 13a): parallel fetches share abort signals and Node prints
// MaxListenersExceededWarning; that one warning is test noise and is dropped. Others still print.
const emitWarning = process.emitWarning;
process.emitWarning = function (warning, ...rest) {
  const name = typeof warning === "object" && warning ? warning.name : typeof rest[0] === "string" ? rest[0] : rest[0]?.type;
  const text = typeof warning === "string" ? warning : warning?.message ?? "";
  if (name === "MaxListenersExceededWarning" || /MaxListenersExceededWarning/.test(text)) return;
  return emitWarning.call(this, warning, ...rest);
};
const path = require("node:path");

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("FIRESTORE_EMULATOR_HOST is required (emulator only)");
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/demo-/.test(process.env.FUNCTIONS_BASE_URL || "")) {
  throw new Error("FUNCTIONS_BASE_URL must point at the functions emulator of a demo- project");
}
const PROJECT = "demo-wallet-proxy";

const { initializeApp } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
// The routes' getAdminApp() reuses this app (it returns the first initialised app).
const db = getFirestore(initializeApp({ projectId: PROJECT }, "proxy-test"));

// "@/x" imports of the compiled routes resolve inside the build folder.
const BUILD = path.join(__dirname, "../../.wallet-proxy-build");
const resolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  return resolve.call(this, req.startsWith("@/") ? path.join(BUILD, req.slice(2)) : req, ...rest);
};
const route = (p) => require(path.join(BUILD, "app/api", p, "route.js"));
const R = {
  topup: route("wallet/topup/request"),
  transfer: route("wallet/transfer"),
  boost: route("wallet/boost/purchase"),
  extend: route("wallet/boost/extend"),
  pause: route("wallet/boost/pause"),
  resume: route("wallet/boost/resume"),
  verification: route("wallet/verification/purchase"),
  approve: route("admin/topup/[requestId]/approve"),
  reject: route("admin/topup/[requestId]/reject"),
  adjust: route("admin/wallet/[uid]/adjust"),
  cancel: route("admin/subscriptions/[uid]/cancel"),
  referralClaim: route("wallet/referrals/claim"),
  grantVerification: route("admin/subscriptions/[uid]/grant"),
  grantBoost: route("admin/boosts/[listingId]/grant"),
};
const CF = require(path.join(BUILD, "lib/wallet/call-function.js"));

// ---------------------------------------------------------------------------------------------
const nowSec = () => Math.floor(Date.now() / 1000);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function token(uid, claims = {}) {
  const t = nowSec();
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: uid, user_id: uid, iat: t, exp: t + 3600, auth_time: t, ...claims })}.`;
}
const ALICE = token("alice");
const ADMIN1 = token("admin1", { role: "admin" });
const ADMIN2 = token("admin2", { role: "super_admin" });

async function post(handler, { auth, body, params, raw } = {}) {
  const headers = { "content-type": "application/json" };
  if (auth) headers.authorization = `Bearer ${auth}`;
  const req = new Request("http://localhost/api/x", {
    method: "POST",
    headers,
    body: raw !== undefined ? raw : JSON.stringify(body ?? {}),
  });
  const res = await handler.POST(req, { params: params ?? {} });
  return { status: res.status, json: await res.json() };
}
const keys = (o) => Object.keys(o).sort();
const doc = async (p) => (await db.doc(p).get()).data();
const bal = async (uid) => (await doc(`users/${uid}`)).balance;
const entries = async (uid) =>
  (await db.collection("walletTransactions").where("userId", "==", uid).get()).docs.map((d) => d.data());
const adminLogs = async (action) =>
  (await db.collection("adminLogs").where("action", "==", action).get()).docs.map((d) => d.data());

async function clearEmulator() {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  const res = await fetch(`http://${host}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
  assert.equal(res.status, 200);
}

const FUTURE = () => Timestamp.fromMillis(Date.now() + 2 * 86400000);

beforeEach(async () => {
  await clearEmulator();
  await db.doc("featureFlags/wallet").set({ enabled: true });
  await db.doc("featureFlags/boosts").set({ enabled: true });
  await db.doc("featureFlags/verification_paid").set({ enabled: true });
  await db.doc("config/wallet").set({ secondApprovalAt: 1000, recentLoginSec: 600, p2p: { maxPerDay: 2 } });
  await db.doc("walletPrivate/topupMethods").set({
    methods: [{ id: "bank", label: "تحويل بنكي", account: "123", instructions: "", enabled: true }],
  });
  await db.doc("users/alice").set({ balance: 100, heldBalance: 0, name: "Alice" });
  await db.doc("users/bob").set({ balance: 0, heldBalance: 0, name: "Bob", phone: "0921111111" });
  await db.doc("users/admin1").set({ isAdmin: true, role: "admin", balance: 0 });
  await db.doc("users/admin2").set({ isAdmin: true, role: "super_admin", balance: 0 });
  await db.doc("listings/L1").set({ ownerId: "alice", status: "approved", title: "Car", boostedUntil: FUTURE() });
});
after(() => setTimeout(() => process.exit(), 500));

// ---------------------------------------------------------------------------------------------
describe("error mapping (callWalletFunction)", () => {
  test("callable status -> HTTP status, as the brief lists", () => {
    const cases = {
      UNAUTHENTICATED: 401,
      PERMISSION_DENIED: 403,
      INVALID_ARGUMENT: 400,
      FAILED_PRECONDITION: 409,
      RESOURCE_EXHAUSTED: 429,
      ALREADY_EXISTS: 409,
      NOT_FOUND: 404,
      INTERNAL: 500,
      UNKNOWN: 500,
      "": 500,
    };
    for (const [code, http] of Object.entries(cases)) assert.equal(CF.httpStatusForCode(code), http, code);
  });

  test("a missing Authorization header is 401 without calling Functions", async () => {
    const r = await post(R.transfer, { body: { recipientPhone: "0921111111", amount: 10 } });
    assert.equal(r.status, 401);
    assert.equal(r.json.ok, false);
  });

  test("an invalid token is refused by the callable: 401, no money moves", async () => {
    const r = await post(R.transfer, { auth: "not-a-jwt", body: { recipientPhone: "0921111111", amount: 10 } });
    assert.equal(r.status, 401);
    assert.equal(r.json.ok, false);
    assert.match(r.json.error, /[؀-ۿ]/); // Arabic
    assert.equal(await bal("alice"), 100);
    assert.equal(await bal("bob"), 0);
  });

  test("an expired staff sign-in (auth_time older than recentLoginSec) is 401", async () => {
    await db.doc("topupRequests/T1").set({ userId: "alice", amount: 50, status: "pending" });
    const stale = token("admin1", { role: "admin", auth_time: nowSec() - 3600 });
    const r = await post(R.approve, { auth: stale, params: { requestId: "T1" } });
    assert.equal(r.status, 401);
    assert.equal(await bal("alice"), 100);
  });

  test("a callable not-found surfaces as 404 with its Arabic message (R40)", async () => {
    const r = await post(R.boost, { auth: ALICE, body: { listingId: "NOPE", service: "featured" } });
    assert.equal(r.status, 404);
    assert.deepEqual(r.json, { ok: false, error: "الإعلان غير موجود", code: "not-found" });
  });

  test("a callable that does not answer in 25 s is 504 with the check-first message; the fetch carries a timeout signal", async () => {
    const realFetch = globalThis.fetch;
    let signal = null;
    globalThis.fetch = async (_url, init) => {
      signal = init.signal;
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    };
    try {
      const r = await CF.callWalletFunction("purchaseService", ALICE, {});
      assert.equal(r.status, 504);
      assert.deepEqual(r.body, { ok: false, error: "انتهت مهلة الطلب، تحقّق من النتيجة قبل إعادة المحاولة", code: "deadline-exceeded" });
    } finally {
      globalThis.fetch = realFetch;
    }
    assert.ok(signal instanceof AbortSignal);
    assert.equal(CF.CALL_TIMEOUT_MS, 25000);
  });
});

// ---------------------------------------------------------------------------------------------
describe("top-up: request -> approve through the proxies", () => {
  test("credited exactly once; response shapes unchanged; adminLogs written", async () => {
    const req = await post(R.topup, {
      auth: ALICE,
      body: { amount: 100, paymentMethod: "bank_transfer", contactNumber: "0912345678", note: "ref 55" },
    });
    assert.equal(req.status, 200, JSON.stringify(req.json));
    assert.deepEqual(keys(req.json), ["amount", "ok", "requestId", "status"]);
    assert.equal(req.json.status, "pending");
    assert.equal(req.json.amount, 100);
    const stored = await doc(`topupRequests/${req.json.requestId}`);
    assert.equal(stored.methodId, "bank"); // legacy key "bank_transfer" mapped by its label
    assert.equal(stored.senderRef, "0912345678 - ref 55");

    const ok = await post(R.approve, { auth: ADMIN1, params: { requestId: req.json.requestId } });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal(ok.json.ok, true);
    assert.equal(ok.json.requestId, req.json.requestId);
    assert.equal(ok.json.amount, 100);
    assert.equal(ok.json.balanceAfter, 200);
    assert.equal(ok.json.status, "approved");

    const again = await post(R.approve, { auth: ADMIN2, params: { requestId: req.json.requestId } });
    assert.equal(again.status, 409); // failed-precondition
    assert.equal(await bal("alice"), 200);
    assert.equal((await entries("alice")).length, 1);
    const logs = await adminLogs("topup_approve");
    assert.equal(logs.length, 1);
    assert.equal(logs[0].adminUid, "admin1");
    assert.equal(logs[0].targetId, "alice");
  });

  test("a methodId is passed as is; an unknown method is 409 with the callable's message", async () => {
    const byId = await post(R.topup, { auth: ALICE, body: { amount: 60, paymentMethod: "bank", contactNumber: "0912345678" } });
    assert.equal(byId.status, 200);
    const unknown = await post(R.topup, { auth: ALICE, body: { amount: 60, paymentMethod: "cash", contactNumber: "0912345678" } });
    assert.equal(unknown.status, 409);
    assert.equal(unknown.json.error, "طريقة الشحن غير متاحة");
  });

  test("a fourth open request is 429 (resource-exhausted)", async () => {
    const body = { amount: 60, paymentMethod: "bank", contactNumber: "0912345678" };
    for (let i = 0; i < 3; i++) assert.equal((await post(R.topup, { auth: ALICE, body })).status, 200);
    const fourth = await post(R.topup, { auth: ALICE, body });
    assert.equal(fourth.status, 429);
  });

  test("a large top-up waits for a second approver (awaiting_second passes through)", async () => {
    await db.doc("topupRequests/BIG").set({ userId: "alice", amount: 1500, status: "pending" });
    const first = await post(R.approve, { auth: ADMIN1, params: { requestId: "BIG" } });
    assert.equal(first.status, 200, JSON.stringify(first.json));
    assert.equal(first.json.ok, true);
    assert.equal(first.json.status, "awaiting_second");
    assert.equal(first.json.message, "بانتظار موافقة ثانية");
    assert.equal(first.json.requestId, "BIG");
    assert.equal(first.json.amount, 1500);
    assert.equal(first.json.balanceAfter, null);
    assert.equal(await bal("alice"), 100);

    const same = await post(R.approve, { auth: ADMIN1, params: { requestId: "BIG" } });
    assert.equal(same.status, 403); // the first approver cannot approve twice
    const second = await post(R.approve, { auth: ADMIN2, params: { requestId: "BIG" } });
    assert.equal(second.status, 200);
    assert.equal(second.json.balanceAfter, 1600);
    assert.equal(await bal("alice"), 1600);
  });

  test("reject: {ok:true}, no money, logged; a short reason is 400", async () => {
    await db.doc("topupRequests/T2").set({ userId: "alice", amount: 50, status: "pending" });
    const short = await post(R.reject, { auth: ADMIN1, params: { requestId: "T2" }, body: { reason: "x" } });
    assert.equal(short.status, 400);
    const r = await post(R.reject, { auth: ADMIN1, params: { requestId: "T2" }, body: { reason: "لم يصل المبلغ" } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { ok: true });
    assert.equal((await doc("topupRequests/T2")).status, "rejected");
    assert.equal(await bal("alice"), 100);
    assert.equal((await adminLogs("topup_reject"))[0].targetId, "alice");
  });

  test("a user who is not money staff gets 403", async () => {
    await db.doc("topupRequests/T3").set({ userId: "bob", amount: 50, status: "pending" });
    const r = await post(R.approve, { auth: ALICE, params: { requestId: "T3" } });
    assert.equal(r.status, 403);
    assert.equal(await bal("bob"), 0);
  });

  test("attack (Task 13a): money staff approving their own top-up through the proxy is 403, nothing moves", async () => {
    await db.doc("topupRequests/MINE").set({ userId: "admin1", amount: 50, status: "pending" });
    const r = await post(R.approve, { auth: ADMIN1, params: { requestId: "MINE" } });
    assert.equal(r.status, 403, JSON.stringify(r.json));
    assert.equal((await doc("topupRequests/MINE")).status, "pending");
    assert.equal(await bal("admin1"), 0);
    assert.equal((await entries("admin1")).length, 0);
    // A large own request cannot be pushed to awaiting_second either.
    await db.doc("topupRequests/MINEBIG").set({ userId: "admin1", amount: 1500, status: "pending" });
    assert.equal((await post(R.approve, { auth: ADMIN1, params: { requestId: "MINEBIG" } })).status, 403);
    assert.equal((await doc("topupRequests/MINEBIG")).status, "pending");
  });
});

// ---------------------------------------------------------------------------------------------
describe("transfer -> transferBalance only", () => {
  test("response keys unchanged; recipient found by phone; a retry with the same key moves money once", async () => {
    const body = { recipientPhone: "092 111 1111", amount: 30, note: "شكراً", idempotencyKey: "transfer-key-0001" };
    const r = await post(R.transfer, { auth: ALICE, body });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(keys(r.json), ["amount", "newBalance", "recipientName", "success"]);
    assert.deepEqual(r.json, { success: true, amount: 30, recipientName: "Bob", newBalance: 70 });

    const replay = await post(R.transfer, { auth: ALICE, body });
    assert.deepEqual(replay.json, r.json);
    assert.equal(await bal("alice"), 70);
    assert.equal(await bal("bob"), 30);
    // R24: one transfer = one ledger pair under ref {type:"transfer"}; no website counter doc.
    const out = (await entries("alice"))[0];
    assert.equal(out.ref.type, "transfer");
    const counters = (await db.collection("rateLimits").get()).docs.map((d) => d.id);
    assert.ok(!counters.some((id) => id.startsWith("web_transfer")), counters.join(","));
  });

  test("an unknown phone is 404 as before", async () => {
    const r = await post(R.transfer, { auth: ALICE, body: { recipientPhone: "0930000000", amount: 10 } });
    assert.equal(r.status, 404);
    assert.equal(r.json.error, "لا يوجد مستخدم بهذا الرقم");
  });

  test("insufficient balance is 409; above the per-transfer max is 400", async () => {
    const poor = await post(R.transfer, { auth: ALICE, body: { recipientPhone: "0921111111", amount: 200 } });
    assert.equal(poor.status, 409);
    const big = await post(R.transfer, { auth: ALICE, body: { recipientPhone: "0921111111", amount: 501 } });
    assert.equal(big.status, 400);
    assert.equal(await bal("alice"), 100);
  });

  test("the one daily counter (config/wallet p2p.maxPerDay = 2): the third transfer is 429", async () => {
    const body = { recipientPhone: "0921111111", amount: 10 };
    assert.equal((await post(R.transfer, { auth: ALICE, body })).status, 200);
    assert.equal((await post(R.transfer, { auth: ALICE, body })).status, 200);
    const third = await post(R.transfer, { auth: ALICE, body });
    assert.equal(third.status, 429);
    assert.equal(await bal("alice"), 80);
  });
});

// ---------------------------------------------------------------------------------------------
describe("service purchases -> purchaseService / pauseBoost / resumeBoost", () => {
  test("boost purchase keeps its response keys", async () => {
    const r = await post(R.boost, { auth: ALICE, body: { listingId: "L1", service: "featured" } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(keys(r.json), ["balanceAfter", "balanceBefore", "expiresAt", "listingTitle", "ok", "service"]);
    assert.equal(r.json.balanceBefore, 100);
    assert.equal(r.json.balanceAfter, 40);
    assert.equal(r.json.listingTitle, "Car");
    assert.ok(!Number.isNaN(Date.parse(r.json.expiresAt)));
    const poor = await post(R.boost, { auth: ALICE, body: { listingId: "L1", service: "featured" } });
    assert.equal(poor.status, 409);
    assert.equal(await bal("alice"), 40);
  });

  test("extend, pause and resume keep their response keys", async () => {
    const ext = await post(R.extend, { auth: ALICE, body: { listingId: "L1", days: 3 } });
    assert.equal(ext.status, 200, JSON.stringify(ext.json));
    assert.deepEqual(ext.json, { ok: true, addedDays: 3, balanceAfter: 50 });
    const pause = await post(R.pause, { auth: ALICE, body: { listingId: "L1" } });
    assert.deepEqual(pause.json, { ok: true, status: "paused" });
    const resume = await post(R.resume, { auth: ALICE, body: { listingId: "L1" } });
    assert.deepEqual(keys(resume.json), ["boostedUntil", "ok", "status"]);
    assert.equal(resume.json.status, "active");
    const notOwner = await post(R.pause, { auth: token("bob"), body: { listingId: "L1" } });
    assert.equal(notOwner.status, 403);
  });

  test("verification purchase keeps its response keys", async () => {
    await db.doc("users/alice").update({ balance: 250 });
    const r = await post(R.verification, { auth: ALICE, body: { plan: "basic" } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(keys(r.json), ["balanceAfter", "balanceBefore", "extended", "ok", "plan", "verifiedUntil"]);
    assert.equal(r.json.balanceAfter, 50);
    assert.equal(r.json.extended, false);
  });
});

// ---------------------------------------------------------------------------------------------
describe("admin adjust -> walletAdjust; subscription cancel -> walletVerificationCancel", () => {
  test("a small adjust posts at once with the old response keys; adminLogs written", async () => {
    const r = await post(R.adjust, {
      auth: ADMIN1,
      params: { uid: "alice" },
      body: { amount: 50, type: "admin_adjust", reason: "هدية ترحيب", metadata: { x: 1 } },
    });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.ok, true);
    assert.equal(r.json.balanceBefore, 100);
    assert.equal(r.json.balanceAfter, 150);
    assert.equal(typeof r.json.txId, "string");
    assert.equal(await bal("alice"), 150);
    const log = (await adminLogs("wallet_adjust"))[0];
    assert.equal(log.adminUid, "admin1");
    assert.equal(log.targetId, "alice");
  });

  test("a non-integer amount and a reason over 300 characters are 400 before any call", async () => {
    const frac = await post(R.adjust, { auth: ADMIN1, params: { uid: "alice" }, body: { amount: 12.5, reason: "تصحيح" } });
    assert.equal(frac.status, 400);
    assert.match(frac.json.error, /[؀-ۿ]/);
    const long = await post(R.adjust, { auth: ADMIN1, params: { uid: "alice" }, body: { amount: 5, reason: "ا".repeat(301) } });
    assert.equal(long.status, 400);
    assert.equal(await bal("alice"), 100);
  });

  test("self-adjust is 403; a large adjust waits for a second approver", async () => {
    const self = await post(R.adjust, { auth: ADMIN1, params: { uid: "admin1" }, body: { amount: 5, reason: "تصحيح" } });
    assert.equal(self.status, 403);
    const big = await post(R.adjust, { auth: ADMIN1, params: { uid: "alice" }, body: { amount: 1000, reason: "تصحيح كبير" } });
    assert.equal(big.status, 200, JSON.stringify(big.json));
    assert.equal(big.json.status, "awaiting_second");
    assert.equal(big.json.message, "بانتظار موافقة ثانية");
    assert.equal(typeof big.json.requestId, "string");
    assert.equal(big.json.txId, null);
    assert.equal(await bal("alice"), 100);
  });

  test("cancel without refund keeps the old response keys; adminLogs written", async () => {
    await db.doc("users/alice").update({ verificationStatus: "active", verifiedUntil: FUTURE() });
    const r = await post(R.cancel, { auth: ADMIN1, params: { uid: "alice" }, body: { reason: "طلب المستخدم" } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(r.json, { ok: true, refunded: false, refundAmount: 0, balanceAfter: 100 });
    assert.equal((await doc("users/alice")).verificationStatus, "cancelled");
    assert.equal((await adminLogs("verification_cancel"))[0].targetId, "alice");
  });
});

// ---------------------------------------------------------------------------------------------
describe("Task 9c: referral claim and staff grants -> callables", () => {
  const BOB = token("bob");
  beforeEach(async () => {
    await db.doc("featureFlags/referrals").set({ enabled: true });
    await db.doc("users/bob").set({ balance: 0, heldBalance: 0, name: "Bob", referredBy: "BRAT-ALICE-AAAA", referredByUid: "alice" });
    await db.doc("listings/LB").set({ ownerId: "bob", status: "approved", title: "Car" });
    await db.doc("referrals/RB").set({ referrerUid: "alice", referredUid: "bob", status: "pending" });
  });

  test("referral claim pays both parties once through the ledger; the answer passes through", async () => {
    const rs = await Promise.all([1, 2, 3].map(() => post(R.referralClaim, { auth: BOB, body: { listingId: "LB" } })));
    for (const r of rs) assert.equal(r.status, 200, JSON.stringify(r.json));
    const paid = rs.filter((r) => r.json.rewarded === true);
    assert.equal(paid.length, 1);
    assert.deepEqual(paid[0].json, { ok: true, rewarded: true, rewardBC: 10, referrerUid: "alice" });
    assert.equal(await bal("bob"), 10);
    assert.equal(await bal("alice"), 110);
    const e = await entries("bob");
    assert.equal(e.length, 1);
    assert.equal(e[0].type, "referral_bonus");
    assert.equal((await entries("alice")).length, 1);
    assert.equal((await doc("referrals/RB")).status, "completed");
  });

  test("referral claim: flag off answers rewarded:false; a missing listing is 404; no listingId is 400", async () => {
    let r = await post(R.referralClaim, { auth: BOB, body: { listingId: "NOPE" } });
    assert.equal(r.status, 404);
    assert.equal(r.json.error, "الإعلان غير موجود");
    r = await post(R.referralClaim, { auth: BOB, body: {} });
    assert.equal(r.status, 400);
    await db.doc("featureFlags/referrals").set({ enabled: false });
    r = await post(R.referralClaim, { auth: BOB, body: { listingId: "LB" } });
    assert.deepEqual(r.json, { ok: true, rewarded: false, reason: "disabled" });
    assert.equal(await bal("bob"), 0);
  });

  test("verification grant keeps its response keys, writes no ledger doc, logs adminLogs", async () => {
    const r = await post(R.grantVerification, { auth: ADMIN1, params: { uid: "bob" }, body: { plan: "gold", days: 10 } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(keys(r.json), ["extended", "ok", "plan", "verifiedUntil"]);
    assert.equal(r.json.plan, "gold");
    assert.equal((await doc("users/bob")).verificationStatus, "granted");
    assert.equal((await db.collection("walletTransactions").get()).size, 0);
    const [log] = await adminLogs("verification_grant");
    assert.equal(log.targetId, "bob");
    assert.equal(log.adminUid, "admin1");
  });

  test("boost grant keeps its response keys, writes no ledger doc, logs adminLogs; own listing 403; unknown 404", async () => {
    const r = await post(R.grantBoost, { auth: ADMIN1, params: { listingId: "LB" }, body: { service: "boost", days: 3 } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(keys(r.json), ["expiresAt", "ok", "service"]);
    assert.equal((await doc("listings/LB")).boostedUntil.toDate().toISOString(), r.json.expiresAt);
    assert.equal((await db.collection("walletTransactions").get()).size, 0);
    const [log] = await adminLogs("boost_grant");
    assert.equal(log.targetId, "LB");

    await db.doc("listings/MINE").set({ ownerId: "admin1", status: "approved" });
    assert.equal((await post(R.grantBoost, { auth: ADMIN1, params: { listingId: "MINE" }, body: { service: "boost" } })).status, 403);
    assert.equal((await post(R.grantBoost, { auth: ADMIN1, params: { listingId: "NOPE" }, body: { service: "boost" } })).status, 404);
    assert.equal((await post(R.grantVerification, { auth: ALICE, params: { uid: "bob" }, body: { plan: "gold" } })).status, 403);
    assert.equal((await adminLogs("boost_grant")).length, 1);
  });
});
