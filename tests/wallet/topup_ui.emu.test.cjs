// Wallet Task 12 (2026-12-18): the user's manual top-up sheet, end to end on the emulators.
// The sheet reads its methods from walletGetTopupMethods, builds its body with
// lib/wallet/user-wallet.ts and posts to /api/wallet/topup/request (a proxy to requestTopup).
// This test drives exactly that: the compiled helpers + the compiled route + the real callables.
//
// Run: sh D:/bratsho_backups/wallet_audit_2026-12-17/proxy_emu/run.sh <log> topup_ui.emu.test.cjs
// (builds tsconfig.wallet-proxy.json; functions + firestore + auth emulators; demo project only).
const { describe, test, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("FIRESTORE_EMULATOR_HOST is required (emulator only)");
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/demo-/.test(process.env.FUNCTIONS_BASE_URL || "")) {
  throw new Error("FUNCTIONS_BASE_URL must point at the functions emulator of a demo- project");
}
const PROJECT = "demo-wallet-proxy";

const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const db = getFirestore(initializeApp({ projectId: PROJECT }, "topup-ui-test"));

const BUILD = path.join(__dirname, "../../.wallet-proxy-build");
const resolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  return resolve.call(this, req.startsWith("@/") ? path.join(BUILD, req.slice(2)) : req, ...rest);
};
const route = (p) => require(path.join(BUILD, "app/api", p, "route.js"));
const TOPUP = route("wallet/topup/request");
const APPROVE = route("admin/topup/[requestId]/approve");
const REJECT = route("admin/topup/[requestId]/reject");
const W = require(path.join(BUILD, "lib/wallet/user-wallet.js"));

const nowSec = () => Math.floor(Date.now() / 1000);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function token(uid, claims = {}) {
  const t = nowSec();
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: uid, user_id: uid, iat: t, exp: t + 3600, auth_time: t, ...claims })}.`;
}
const ALICE = token("alice");
const ADMIN1 = token("admin1", { role: "admin" });

/** What the sheet does to load its methods: the callable, read with parseTopupOptions. */
async function loadOptions(idToken = ALICE) {
  const res = await fetch(`${process.env.FUNCTIONS_BASE_URL}/walletGetTopupMethods`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ data: {} }),
  });
  const json = await res.json();
  assert.equal(res.status, 200, JSON.stringify(json));
  return { raw: json.result, options: W.parseTopupOptions(json.result) };
}

async function post(handler, { auth, body, params } = {}) {
  const headers = { "content-type": "application/json" };
  if (auth) headers.authorization = `Bearer ${auth}`;
  const req = new Request("http://localhost/api/x", { method: "POST", headers, body: JSON.stringify(body ?? {}) });
  const res = await handler.POST(req, { params: params ?? {} });
  return { status: res.status, json: await res.json() };
}
/** One submit of the manual sheet: the kept-key rule, then the route. */
async function submit(state, methodId, amount, senderRef) {
  state.kept = W.attemptKey(state.kept, W.attemptSignature(methodId, amount, W.cleanSenderRef(senderRef)));
  const r = await post(TOPUP, { auth: ALICE, body: W.topupRequestBody(methodId, amount, senderRef, state.kept.key) });
  state.kept = W.keyAfter(state.kept, r.status === 200 && r.json.ok ? "success" : "failure");
  return r;
}

const doc = async (p) => (await db.doc(p).get()).data();
const requestsOf = async (uid) =>
  (await db.collection("topupRequests").where("userId", "==", uid).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const ledgerOf = async (uid) => (await db.collection("walletTransactions").where("userId", "==", uid).get()).size;

async function clearEmulator() {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  const res = await fetch(`http://${host}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
  assert.equal(res.status, 200);
}

beforeEach(async () => {
  await clearEmulator();
  await db.doc("featureFlags/wallet").set({ enabled: true });
  await db.doc("config/wallet").set({ minTopup: 10, maxTopup: 2000, secondApprovalAt: 1000, recentLoginSec: 600 });
  await db.doc("walletPrivate/topupMethods").set({
    methods: [
      { id: "bank", label: "تحويل بنكي", account: "LY83 002 048", instructions: "اكتب اسمك في الملاحظة", enabled: true },
      { id: "edf", label: "إدفعلي", account: "0911111111", instructions: "", enabled: true },
      { id: "old", label: "طريقة متوقفة", account: "000", instructions: "", enabled: false },
    ],
  });
  await db.doc("users/alice").set({ balance: 100, heldBalance: 0, name: "Alice" });
  await db.doc("users/admin1").set({ isAdmin: true, role: "admin", balance: 0 });
});
after(() => setTimeout(() => process.exit(), 500));

describe("manual top-up sheet → /api/wallet/topup/request", () => {
  test("the method list, accounts and the amount bounds come from walletGetTopupMethods", async () => {
    const { raw, options } = await loadOptions();
    // What the callable returns today: methods + minTopup + maxTopup (no `cards` field).
    assert.deepEqual(Object.keys(raw).sort(), ["maxTopup", "methods", "minTopup"]);
    assert.deepEqual(options, {
      methods: [
        { id: "bank", label: "تحويل بنكي", account: "LY83 002 048", instructions: "اكتب اسمك في الملاحظة" },
        { id: "edf", label: "إدفعلي", account: "0911111111", instructions: "" },
      ],
      minTopup: 10,
      maxTopup: 2000,
    });
  });

  test("submit: one pending request with the method and reference; no balance anywhere; balance unchanged", async () => {
    const { options } = await loadOptions();
    const parsed = W.parseTopupAmount("250", options.minTopup, options.maxTopup);
    assert.deepEqual(parsed, { amount: 250 });
    assert.equal(W.senderRefError(" TRX-5521 "), null);
    const state = { kept: null };
    const r = await submit(state, "bank", parsed.amount, " TRX-5521\u200b ");
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(Object.keys(r.json).sort(), ["amount", "ok", "requestId", "status"]); // no balance field
    assert.equal(r.json.status, "pending");
    assert.equal(state.kept, null); // cleared on success
    const stored = await doc(`topupRequests/${r.json.requestId}`);
    assert.equal(stored.userId, "alice");
    assert.equal(stored.amount, 250);
    assert.equal(stored.methodId, "bank");
    assert.equal(stored.methodLabel, "تحويل بنكي");
    assert.equal(stored.senderRef, "TRX-5521");
    assert.equal(stored.status, "pending");
    assert.equal((await doc("users/alice")).balance, 100);
    assert.equal(await ledgerOf("alice"), 0);
    // the user's list shows it as under review
    assert.equal(W.userTopupStatus(stored.status).label, "قيد المراجعة");
  });

  test("a retry with the kept key (reply lost) makes no second request", async () => {
    const key = W.newIdempotencyKey();
    const body = W.topupRequestBody("edf", 60, "ref 77", key);
    const first = await post(TOPUP, { auth: ALICE, body });
    const retry = await post(TOPUP, { auth: ALICE, body });
    assert.equal(first.status, 200);
    assert.equal(retry.status, 200);
    assert.equal(retry.json.requestId, first.json.requestId);
    assert.equal((await requestsOf("alice")).length, 1);
  });

  test("after a failure the key is kept for the same inputs; an edit gets a new key", async () => {
    const state = { kept: null };
    const bad = await submit(state, "bank", 5, "ref 1"); // below minTopup: refused by the server
    assert.equal(bad.status, 400);
    assert.match(bad.json.error, /بين 10 و2000/);
    const keptKey = state.kept.key;
    // same inputs again: same key
    await submit(state, "bank", 5, "ref 1");
    assert.equal(state.kept.key, keptKey);
    // the user edits the amount: the sheet clears the key, the next submit mints a new one
    state.kept = W.keyAfter(state.kept, "edit");
    const ok = await submit(state, "bank", 50, "ref 1");
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal((await requestsOf("alice")).length, 1);
  });

  test("out-of-range amounts and short references are refused in Arabic; the client checks the same bounds", async () => {
    const { options } = await loadOptions();
    assert.ok("error" in W.parseTopupAmount("2001", options.minTopup, options.maxTopup));
    const big = await post(TOPUP, { auth: ALICE, body: W.topupRequestBody("bank", 2001, "ref 1", W.newIdempotencyKey()) });
    assert.equal(big.status, 400);
    assert.match(big.json.error, /[؀-ۿ]/);
    assert.ok(W.senderRefError("ab"));
    const short = await post(TOPUP, { auth: ALICE, body: W.topupRequestBody("bank", 50, "ab", W.newIdempotencyKey()) });
    assert.equal(short.status, 400);
    assert.match(short.json.error, /3 و64/);
    assert.equal((await requestsOf("alice")).length, 0);
  });

  test("a disabled method is not listed and is refused", async () => {
    const { options } = await loadOptions();
    assert.equal(options.methods.some((m) => m.id === "old"), false);
    const r = await post(TOPUP, { auth: ALICE, body: W.topupRequestBody("old", 50, "ref 1", W.newIdempotencyKey()) });
    assert.equal(r.status, 409);
    assert.equal(r.json.error, "طريقة الشحن غير متاحة");
  });

  test("no enabled method: the list is empty and the route answers «الشحن غير متاح حالياً»", async () => {
    await db.doc("walletPrivate/topupMethods").set({ methods: [] });
    const { options } = await loadOptions();
    assert.deepEqual(options.methods, []);
    const r = await post(TOPUP, { auth: ALICE, body: W.topupRequestBody("bank", 50, "ref 1", W.newIdempotencyKey()) });
    assert.equal(r.status, 409);
    assert.equal(r.json.error, W.TOPUP_UNAVAILABLE);
  });

  test("wallet flag off: no methods, top-up unavailable", async () => {
    await db.doc("featureFlags/wallet").set({ enabled: false });
    const { options } = await loadOptions();
    assert.deepEqual(options.methods, []);
    const r = await post(TOPUP, { auth: ALICE, body: W.topupRequestBody("bank", 50, "ref 1", W.newIdempotencyKey()) });
    assert.equal(r.status, 409);
    assert.equal(r.json.error, W.TOPUP_UNAVAILABLE);
  });

  test("a fourth open request is refused with the server's Arabic text", async () => {
    for (let i = 0; i < 3; i++) {
      const r = await post(TOPUP, { auth: ALICE, body: W.topupRequestBody("bank", 50 + i, "ref 1", W.newIdempotencyKey()) });
      assert.equal(r.status, 200);
    }
    const fourth = await post(TOPUP, { auth: ALICE, body: W.topupRequestBody("bank", 99, "ref 1", W.newIdempotencyKey()) });
    assert.equal(fourth.status, 429);
    assert.equal(fourth.json.error, "لديك 3 طلبات شحن قيد المراجعة");
  });

  test("the user's list: awaiting_second reads «قيد المراجعة»; a rejection shows its reason", async () => {
    const big = await post(TOPUP, { auth: ALICE, body: W.topupRequestBody("bank", 1500, "ref big", W.newIdempotencyKey()) });
    assert.equal(big.status, 200);
    const first = await post(APPROVE, { auth: ADMIN1, params: { requestId: big.json.requestId } });
    assert.equal(first.json.status, "awaiting_second");
    const waiting = await doc(`topupRequests/${big.json.requestId}`);
    assert.equal(waiting.status, "awaiting_second");
    assert.deepEqual(W.userTopupStatus(waiting.status), { label: "قيد المراجعة", tone: "amber" });
    assert.equal(W.isOpenTopup(waiting.status), true);

    const rej = await post(REJECT, { auth: ADMIN1, params: { requestId: big.json.requestId }, body: { reason: "المرجع غير مطابق" } });
    assert.equal(rej.status, 200, JSON.stringify(rej.json));
    const rejected = await doc(`topupRequests/${big.json.requestId}`);
    assert.equal(W.userTopupStatus(rejected.status).label, "مرفوض");
    assert.equal(W.topupRejectReason(rejected), "المرجع غير مطابق");
    assert.equal((await doc("users/alice")).balance, 100);
  });
});
