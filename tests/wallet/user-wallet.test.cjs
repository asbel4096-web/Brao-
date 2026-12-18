// Wallet Task 12: pure helpers of the user's wallet pages (lib/wallet/user-wallet.ts).
// Build: npx tsc -p tsconfig.wallet-user-unit.json  → .wallet-user-unit-build/
// Run:   node --test tests/wallet/user-wallet.test.cjs   (or: npm run -s test:wallet-user)
const test = require("node:test");
const assert = require("node:assert/strict");
const w = require("../../.wallet-user-unit-build/user-wallet.js");

// ----------------------------- idempotency key rule -----------------------------
test("key rule: kept after a failure while the inputs are unchanged; new on change; cleared on success and edit", () => {
  let n = 0;
  const mint = () => `key${++n}aaaaaaaa`;
  const sig = w.attemptSignature("bank", 100, "ref 1");
  const a = w.attemptKey(null, sig, mint);
  assert.equal(a.key, "key1aaaaaaaa");
  // failure: kept, and the retry with the same inputs uses it again
  const keptA = w.keyAfter(a, "failure");
  assert.equal(keptA, a);
  assert.equal(w.attemptKey(keptA, sig, mint).key, "key1aaaaaaaa");
  // changed inputs: a new key
  const b = w.attemptKey(keptA, w.attemptSignature("bank", 101, "ref 1"), mint);
  assert.equal(b.key, "key2aaaaaaaa");
  // success and edit clear it
  assert.equal(w.keyAfter(b, "success"), null);
  assert.equal(w.keyAfter(b, "edit"), null);
  assert.equal(w.attemptKey(null, sig, mint).key, "key3aaaaaaaa");
  // signatures keep fields apart
  assert.notEqual(w.attemptSignature("a", "bc"), w.attemptSignature("ab", "c"));
  // the real key fits the server format
  assert.match(w.newIdempotencyKey(), /^[0-9a-f]{32}$/);
});

// ----------------------------- top-up options -----------------------------
test("parseTopupOptions: methods + min/max from the callable; bad methods dropped; card methods hidden", () => {
  const o = w.parseTopupOptions({
    methods: [
      { id: "bank", label: "تحويل بنكي", account: "LY12 3456", instructions: "اكتب اسمك" },
      { id: "edf", label: "إدفعلي", account: "0912345678" },
      { id: "card", label: "بطاقة", account: "" },
      { id: "visa", label: "فيزا", account: "", type: "card" },
      { id: "x", label: 5, account: "1" },
      { id: "", label: "فارغ", account: "1" },
      null,
    ],
    minTopup: 10,
    maxTopup: 2000,
  });
  assert.deepEqual(o, {
    methods: [
      { id: "bank", label: "تحويل بنكي", account: "LY12 3456", instructions: "اكتب اسمك" },
      { id: "edf", label: "إدفعلي", account: "0912345678", instructions: "" },
    ],
    minTopup: 10,
    maxTopup: 2000,
  });
  // cards.enabled true (never in this plan) would show them
  const withCards = w.parseTopupOptions({ methods: [{ id: "visa", label: "فيزا", account: "", type: "card" }], cards: { enabled: true } });
  assert.equal(withCards.methods.length, 1);
  // cards.enabled anything but true hides them
  assert.equal(w.parseTopupOptions({ methods: [{ id: "visa", label: "فيزا", account: "", type: "card" }], cards: { enabled: "yes" } }).methods.length, 0);
  // missing/bad limits -> server defaults; swapped limits are put in order
  assert.deepEqual(w.parseTopupOptions(null), { methods: [], minTopup: 5, maxTopup: 5000 });
  assert.deepEqual(w.parseTopupOptions({ minTopup: 1.5, maxTopup: "9" }), { methods: [], minTopup: 5, maxTopup: 5000 });
  assert.deepEqual(w.parseTopupOptions({ minTopup: 900, maxTopup: 50 }), { methods: [], minTopup: 50, maxTopup: 900 });
});

test("parseTopupAmount: integers within min..max in ASCII digits", () => {
  assert.deepEqual(w.parseTopupAmount(" 100 ", 10, 2000), { amount: 100 });
  assert.deepEqual(w.parseTopupAmount("10", 10, 2000), { amount: 10 });
  assert.deepEqual(w.parseTopupAmount("2000", 10, 2000), { amount: 2000 });
  for (const bad of ["", "12.5", "1e3", "-50", "+50", "١٠٠", "abc", "9", "2001"]) {
    assert.ok("error" in w.parseTopupAmount(bad, 10, 2000), bad);
  }
  assert.match(w.parseTopupAmount("9", 10, 2000).error, /بين 10 و2000/);
});

test("senderRef: 3..64 characters after dropping invisible characters, as the server counts", () => {
  assert.equal(w.senderRefError("abc"), null);
  assert.equal(w.senderRefError("x".repeat(64)), null);
  assert.ok(w.senderRefError("ab"));
  assert.ok(w.senderRefError("x".repeat(65)));
  assert.ok(w.senderRefError("a​b​")); // 2 visible characters
  assert.equal(w.cleanSenderRef("  ref​ 55 "), "ref 55");
  assert.deepEqual(w.topupRequestBody("bank", 100, " ref 55 ", "k123456789"), {
    amount: 100,
    methodId: "bank",
    senderRef: "ref 55",
    idempotencyKey: "k123456789",
  });
});

test("the user's requests: awaiting_second reads as under review; rejected shows its reason", () => {
  assert.equal(w.userTopupStatus("pending").label, "قيد المراجعة");
  assert.equal(w.userTopupStatus("awaiting_second").label, "قيد المراجعة");
  assert.equal(w.userTopupStatus("approved").label, "تمت الموافقة");
  assert.equal(w.userTopupStatus("rejected").label, "مرفوض");
  assert.equal(w.userTopupStatus("weird").label, "قيد المراجعة");
  assert.equal(w.isOpenTopup("awaiting_second"), true);
  assert.equal(w.isOpenTopup("approved"), false);
  assert.equal(w.topupRejectReason({ status: "rejected", reason: "المرجع غير صحيح" }), "المرجع غير صحيح");
  assert.equal(w.topupRejectReason({ status: "rejected", reviewNote: "قديم" }), "قديم");
  assert.equal(w.topupRejectReason({ status: "approved", reason: "x" }), null);
  assert.equal(w.topupRejectReason({ status: "rejected" }), null);
});

// ----------------------------- p2p limits -----------------------------
test("parseP2pLimits mirrors the server's sanitizeWalletConfig", () => {
  const D = { enabled: true, maxPerDay: 5, maxAmountPerDay: 500, maxAmountPerTransfer: 500 };
  assert.deepEqual(w.parseP2pLimits(null), D);
  assert.deepEqual(w.parseP2pLimits({}), D);
  assert.deepEqual(w.parseP2pLimits({ p2p: {} }), D);
  assert.equal(w.parseP2pLimits({ p2p: { enabled: false } }).enabled, false);
  assert.equal(w.parseP2pLimits({ p2p: { enabled: "yes" } }).enabled, false);
  assert.equal(w.parseP2pLimits({ p2p: { enabled: true } }).enabled, true);
  assert.deepEqual(w.parseP2pLimits({ p2p: { maxPerDay: 2, maxAmountPerDay: 300, maxAmountPerTransfer: 100 } }), {
    enabled: true, maxPerDay: 2, maxAmountPerDay: 300, maxAmountPerTransfer: 100,
  });
  assert.deepEqual(w.parseP2pLimits({ p2p: { maxPerDay: -1, maxAmountPerDay: "x", maxAmountPerTransfer: 999999 } }), {
    enabled: true, maxPerDay: 5, maxAmountPerDay: 500, maxAmountPerTransfer: 100000,
  });
});

test("transferAmountError: integer, within the per-transfer limit and the balance", () => {
  const L = w.parseP2pLimits({ p2p: { maxAmountPerTransfer: 200 } });
  assert.equal(w.transferAmountError("50", 100, L), null);
  assert.match(w.transferAmountError("150", 100, L), /غير كافٍ/);
  assert.match(w.transferAmountError("201", 1000, L), /200/);
  for (const bad of ["", "0", "1.5", "-5", "١٠"]) assert.ok(w.transferAmountError(bad, 1000, L), bad);
});

// ----------------------------- error mapping -----------------------------
test("walletErrorMessage: callable errors in short Arabic", () => {
  const e = (code, message) => ({ code: `functions/${code}`, message });
  assert.equal(w.walletErrorMessage(e("resource-exhausted", "anything")), "تجاوزت الحد اليومي للتحويل");
  assert.equal(w.walletErrorMessage(e("failed-precondition", "التحويل متوقف حالياً")), "التحويل متوقف مؤقتاً");
  assert.equal(w.walletErrorMessage(e("failed-precondition", "الرصيد غير كافٍ")), "الرصيد غير كافٍ");
  assert.equal(w.walletErrorMessage(e("failed-precondition", "FAILED_PRECONDITION")), "العملية غير ممكنة الآن.");
  assert.equal(w.walletErrorMessage(e("invalid-argument", "مستلم غير صالح")), "مستلم غير صالح");
  assert.equal(w.walletErrorMessage(e("invalid-argument", "Bad")), "بيانات غير صالحة.");
  assert.equal(w.walletErrorMessage(e("not-found", "")), "المستلم غير موجود.");
  assert.equal(w.walletErrorMessage(e("permission-denied", "الحساب موقوف عن التحويل")), "الحساب موقوف عن التحويل");
  assert.equal(w.walletErrorMessage(e("unauthenticated", "Unauthenticated")), "يجب تسجيل الدخول أولاً.");
  assert.equal(w.walletErrorMessage(e("unavailable", "")), "تعذّر الاتصال. أعد المحاولة.");
  assert.equal(w.walletErrorMessage(e("deadline-exceeded", "")), "تعذّر الاتصال. أعد المحاولة.");
  assert.equal(w.walletErrorMessage(e("internal", "INTERNAL")), "تعذّر تنفيذ العملية. حاول مجدداً.");
  assert.equal(w.walletErrorMessage(new Error("boom")), "تعذّر تنفيذ العملية. حاول مجدداً.");
  assert.equal(w.walletErrorMessage(null), "تعذّر تنفيذ العملية. حاول مجدداً.");
  // the unprefixed form maps too
  assert.equal(w.walletErrorMessage({ code: "resource-exhausted" }), "تجاوزت الحد اليومي للتحويل");
});

test("walletErrorMessage: P2P off by details.reason first, the text as fallback", () => {
  const e = (message, details) => ({ code: "functions/failed-precondition", message, details });
  assert.equal(w.walletErrorMessage(e("any text", { reason: "p2p_off" })), "التحويل متوقف مؤقتاً");
  assert.equal(w.walletErrorMessage(e("التحويل متوقف حالياً")), "التحويل متوقف مؤقتاً");
  assert.equal(w.walletErrorMessage(e("الرصيد غير كافٍ", { reason: "other" })), "الرصيد غير كافٍ");
});

// ----------------------------- history -----------------------------
test("legacyTransferCounterpart: «تحويل (إلى|من) uid» with uid characters only", () => {
  assert.equal(w.legacyTransferCounterpart("تحويل إلى LegacyUid555abcdef"), "LegacyUid555abcdef");
  assert.equal(w.legacyTransferCounterpart(" تحويل من a_b-C9 "), "a_b-C9");
  assert.equal(w.legacyTransferCounterpart("تحويل إلى أحمد"), null); // an Arabic name is not a uid
  assert.equal(w.legacyTransferCounterpart("تحويل إلى uid extra"), null);
  assert.equal(w.legacyTransferCounterpart("شحن رصيد"), null);
  assert.equal(w.legacyTransferCounterpart(undefined), null);
});

test("describeTx: labels from kind/type; transfers never show their reason (uid); signs from the amount", () => {
  const out = w.describeTx({ amount: -50, kind: "transfer_out", type: "debit", reason: "تحويل إلى bobUid123", meta: { counterpartUid: "bobUid123" } });
  assert.equal(out.label, "تحويل مُرسَل");
  assert.equal(out.counterpartUid, "bobUid123");
  assert.equal(out.isTransfer, true);
  assert.equal(out.detail, null);
  assert.equal(out.signedAmount, "−50");
  assert.equal(w.counterpartText(out, "معرض الأمل"), "إلى معرض الأمل");
  assert.equal(w.counterpartText(out, null), "إلى مستخدم");

  const legacy = w.describeTx({ amount: 40, type: "credit", reason: "تحويل من LegacyUid555abcdef" });
  assert.equal(legacy.label, "تحويل مستلَم");
  assert.equal(legacy.counterpartUid, "LegacyUid555abcdef");
  assert.equal(legacy.detail, null);
  assert.equal(legacy.signedAmount, "+40");
  assert.equal(w.counterpartText(legacy, "  "), "من مستخدم");

  const topup = w.describeTx({ amount: 100, kind: "topup", type: "credit", reason: "شحن رصيد" });
  assert.equal(topup.label, "شحن رصيد");
  assert.equal(topup.isTransfer, false);
  assert.equal(topup.detail, "شحن رصيد");

  assert.equal(w.describeTx({ amount: -60, kind: "purchase", type: "featured_listing", reason: "x" }).label, "إعلان مميز");
  assert.equal(w.describeTx({ amount: -60, kind: "purchase", type: "zzz" }).label, "شراء");
  assert.equal(w.describeTx({ amount: 5, kind: "referral", type: "referral_bonus" }).label, "مكافأة دعوة");
  assert.equal(w.describeTx({ amount: 5, type: "friday_promo" }).label, "ترويج منشور");
  // a raw unknown type never shows: named by sign
  assert.equal(w.describeTx({ amount: -5, type: "withdraw" }).label, "خصم");
  assert.equal(w.describeTx({ amount: 5, type: "mystery" }).label, "إيداع");
  assert.equal(w.describeTx({ amount: 0, type: "credit" }).signedAmount, "0");
  assert.equal(w.describeTx({ amount: 1500, type: "credit" }).signedAmount, "+1,500");
});

test("publicName: businessName, then displayName, then name", () => {
  assert.equal(w.publicName({ businessName: " معرض ", displayName: "x" }), "معرض");
  assert.equal(w.publicName({ displayName: "Ali", name: "y" }), "Ali");
  assert.equal(w.publicName({ name: "Sara" }), "Sara");
  assert.equal(w.publicName({ name: "  " }), null);
  assert.equal(w.publicName(null), null);
});

test("lookupErrorMessage: lookup errors are not transfer errors", () => {
  const e = (code, message) => ({ code: `functions/${code}`, message });
  // the lookup rate limit keeps the server's text (not the daily transfer limit)
  assert.equal(w.lookupErrorMessage(e("resource-exhausted", "محاولات كثيرة، حاول بعد دقيقة.")), "محاولات كثيرة، حاول بعد دقيقة.");
  assert.notEqual(w.lookupErrorMessage(e("resource-exhausted", "x")), "تجاوزت الحد اليومي للتحويل");
  // a shared phone: website wording, no "use the username" advice
  const shared = w.lookupErrorMessage(e("failed-precondition", "هذا الرقم مسجّل في أكثر من حساب. استخدم اسم المستخدم للتحويل."));
  assert.equal(shared, "هذا الرقم مرتبط بأكثر من حساب، تواصل مع الدعم");
  assert.doesNotMatch(shared, /اسم المستخدم/);
  assert.equal(w.lookupErrorMessage(e("not-found", "")), "لا يوجد مستخدم بهذا الرقم");
  assert.equal(w.lookupErrorMessage(e("invalid-argument", "رقم غير صالح.")), "رقم هاتف غير صحيح");
  assert.equal(w.lookupErrorMessage(e("unavailable", "")), "تعذّر الاتصال. أعد المحاولة.");
});
