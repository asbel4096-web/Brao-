// Wallet Task 10b: pure helpers of the website's financial control center pages.
// Build: npx tsc -p tsconfig.wallet-admin-unit.json  → .wallet-admin-unit-build/
// Run:   node --test tests/wallet/admin-finance.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const f = require("../../.wallet-admin-unit-build/admin-finance.js");

// ----------------------------- role gate -----------------------------
test("financeRole: exactly super_admin/admin, as the rules match them", () => {
  const cases = [
    [{ isAdmin: true, role: "super_admin" }, "super_admin"],
    [{ isAdmin: true, role: "admin" }, "admin"],
    // Variant spellings: the rules (staffRoleIn) match exactly, so the pages refuse them too.
    [{ isAdmin: true, role: " Admin " }, null],
    [{ isAdmin: true, role: "ADMIN" }, null],
    [{ isAdmin: true, role: "superadmin" }, null],
    [{ isAdmin: true, role: "super" }, null],
    [{ isAdmin: true, role: "super_admin " }, null],
    [{ isAdmin: true }, null], // legacy admin without an explicit role
    [{ isAdmin: true, role: "" }, null],
    [{ isAdmin: true, role: "moderator" }, null],
    [{ isAdmin: true, role: "finance" }, null],
    [{ isAdmin: true, role: "support" }, null],
    [{ isAdmin: false, role: "admin" }, null],
    [{ role: "super_admin" }, null],
    [{ isAdmin: true, role: "admin", banned: true }, null],
    [{ isAdmin: true, role: "super_admin", disabled: true }, null],
    [{ isAdmin: true, role: "admin", deleted: true }, null],
    [null, null],
    [undefined, null],
  ];
  for (const [profile, want] of cases) assert.equal(f.financeRole(profile), want, JSON.stringify(profile));
});

test("canManageMoney / canEditWalletConfig", () => {
  assert.equal(f.canManageMoney({ isAdmin: true, role: "admin" }), true);
  assert.equal(f.canManageMoney({ isAdmin: true, role: "super_admin" }), true);
  assert.equal(f.canManageMoney({ isAdmin: true, role: "moderator" }), false);
  assert.equal(f.canManageMoney({ isAdmin: true }), false);
  assert.equal(f.canEditWalletConfig({ isAdmin: true, role: "super_admin" }), true);
  assert.equal(f.canEditWalletConfig({ isAdmin: true, role: "admin" }), false);
  assert.equal(f.canEditWalletConfig({ isAdmin: true }), false);
});

// ----------------------------- idempotency key rule -----------------------------
test("adjust key: kept for an unchanged retry, new for changed inputs", () => {
  let n = 0;
  const mint = () => `key${++n}`;
  const sig = f.adjustSignature("u1", 50, "تصحيح خطأ");
  const a = f.adjustAttemptKey(null, sig, mint);
  assert.deepEqual(a, { sig, key: "key1" });
  // The call failed: the kept key is reused while the inputs are unchanged.
  const b = f.adjustAttemptKey(a, sig, mint);
  assert.equal(b.key, "key1");
  assert.equal(n, 1);
  // Changed inputs (same kept state) get a new key.
  const sig2 = f.adjustSignature("u1", 60, "تصحيح خطأ");
  const c = f.adjustAttemptKey(a, sig2, mint);
  assert.equal(c.key, "key2");
  assert.equal(c.sig, sig2);
});

test("adjust key: cleared on success and on any edit", () => {
  const kept = { sig: "x", key: "k" };
  assert.equal(f.adjustKeyAfter(kept, "success"), null);
  assert.equal(f.adjustKeyAfter(kept, "edit"), null);
  assert.equal(f.adjustKeyAfter(kept, "failure"), kept);
  assert.equal(f.adjustKeyAfter(null, "failure"), null);
});

test("adjustSignature separates fields unambiguously", () => {
  assert.notEqual(f.adjustSignature("u1", 5, "a|b"), f.adjustSignature("u1|5", 5, "b"));
  assert.equal(f.adjustSignature("u1", -5, " r "), f.adjustSignature("u1", -5, " r "));
  assert.notEqual(f.adjustSignature("u1", -5, "r"), f.adjustSignature("u1", 5, "r"));
});

test("newIdempotencyKey: 32 hex characters, accepted by the key format", () => {
  const k = f.newIdempotencyKey();
  assert.match(k, /^[0-9a-f]{32}$/);
  assert.notEqual(k, f.newIdempotencyKey());
});

// ----------------------------- amount and text -----------------------------
test("parseAdjustAmount: integers 1..100000 only", () => {
  const ok = [["1", 1], ["100", 100], [" 250 ", 250], ["100000", 100000]];
  for (const [raw, want] of ok) assert.equal(f.parseAdjustAmount(raw), want, raw);
  for (const raw of ["", "0", "-5", "10.5", "1e3", "abc", "100001", "12,5", "٥٠", "+5", "0x10"]) {
    assert.equal(f.parseAdjustAmount(raw), null, raw);
  }
});

test("text checks: reason / close note / reject reason 3-300", () => {
  assert.equal(f.reasonError("ab"), "اكتب سبباً (3 أحرف على الأقل)");
  assert.equal(f.reasonError("  ab  "), "اكتب سبباً (3 أحرف على الأقل)");
  assert.equal(f.reasonError("abc"), null);
  assert.equal(f.reasonError("x".repeat(300)), null);
  assert.equal(f.reasonError("x".repeat(301)), "السبب طويل جداً (300 حرف كحد أقصى)");
  assert.equal(f.closeNoteError("ok"), "اكتب ملاحظة الإغلاق (3 إلى 300 حرف)");
  assert.equal(f.closeNoteError("تمت المراجعة"), null);
  assert.equal(f.closeNoteError("x".repeat(301)), "اكتب ملاحظة الإغلاق (3 إلى 300 حرف)");
});

// ----------------------------- errors -----------------------------
test("financeErrorOf: recent-login, Arabic server text, generic otherwise", () => {
  const recent = f.financeErrorOf({ code: "functions/unauthenticated", message: "أعد تسجيل الدخول لتأكيد هذه العملية" });
  assert.equal(recent.needsRecentLogin, true);
  assert.equal(recent.message, f.RECENT_LOGIN_MESSAGE);
  assert.equal(f.RECENT_LOGIN_MESSAGE, "لأمانك، سجّل الدخول من جديد ثم أعد المحاولة");

  const signedOut = f.financeErrorOf({ code: "functions/unauthenticated", message: "يجب تسجيل الدخول" });
  assert.equal(signedOut.needsRecentLogin, false);
  assert.equal(signedOut.message, "يجب تسجيل الدخول");

  const denied = f.financeErrorOf({ code: "functions/permission-denied", message: "يلزم موافقة موظف آخر" });
  assert.deepEqual(denied, { message: "يلزم موافقة موظف آخر", needsRecentLogin: false });

  assert.equal(f.financeErrorOf({ code: "functions/internal", message: "INTERNAL" }).message, f.GENERIC_ERROR);
  assert.equal(f.financeErrorOf({ code: "functions/unavailable", message: "unavailable" }).message, f.NETWORK_ERROR);
  assert.equal(f.financeErrorOf({ code: "functions/deadline-exceeded", message: "x" }).message, f.NETWORK_ERROR);
  // the server's own Arabic text is kept
  const busy = "الخدمة غير متاحة مؤقتاً، أعد المحاولة";
  assert.equal(f.financeErrorOf({ code: "functions/unavailable", message: busy }).message, busy);
  assert.equal(f.financeErrorOf(new Error("boom")).message, f.GENERIC_ERROR);
  assert.equal(f.financeErrorOf(undefined).message, f.GENERIC_ERROR);
});

// ----------------------------- top-up rows -----------------------------
const NEW_DOC = {
  id: "r1", userId: "u9", amount: 1500, status: "awaiting_second",
  methodId: "bank", methodLabel: "مصرف الجمهورية", senderRef: "TRX-778",
  note: "TRX-778", paymentMethod: "bank", paymentMethodLabel: "مصرف الجمهورية",
  firstApproverId: "staffA",
};

test("topupRow: awaiting_second shows the badge and no balance; first approver cannot approve again", () => {
  const asFirst = f.topupRow(NEW_DOC, "staffA");
  assert.equal(asFirst.awaitingSecond, true);
  assert.equal(asFirst.statusLabel, "بانتظار موافقة ثانية");
  assert.equal(asFirst.canApprove, false);
  assert.equal(asFirst.canReject, true);
  assert.equal("balanceAfter" in asFirst, false);

  const asOther = f.topupRow(NEW_DOC, "staffB");
  assert.equal(asOther.canApprove, true);
  assert.equal(asOther.approveLabel, "موافقة ثانية");
});

test("topupRow: new fields shown, the mirrored note is not repeated", () => {
  const r = f.topupRow({ ...NEW_DOC, status: "pending", firstApproverId: undefined }, "staffA");
  assert.equal(r.methodLabel, "مصرف الجمهورية");
  assert.equal(r.senderRef, "TRX-778");
  assert.equal(r.note, null); // note === senderRef (mirror for old apps)
  assert.equal(r.contactNumber, null);
  assert.equal(r.awaitingSecond, false);
  assert.equal(r.statusLabel, "قيد المراجعة");
  assert.equal(r.canApprove, true);
  assert.equal(r.approveLabel, "موافقة");
});

test("topupRow: an old doc keeps contactNumber / paymentMethodLabel / note / reviewer", () => {
  const r = f.topupRow({
    id: "o1", userId: "u1", amount: 100, status: "approved", paymentMethod: "edfaali",
    paymentMethodLabel: "إدفعلي", contactNumber: "0912345678", note: "حوّلت أمس",
    reviewedByEmail: "a@b.c", reviewNote: "تم",
  }, "staffA");
  assert.equal(r.methodLabel, "إدفعلي");
  assert.equal(r.contactNumber, "0912345678");
  assert.equal(r.senderRef, null);
  assert.equal(r.note, "حوّلت أمس");
  assert.equal(r.reviewedByEmail, "a@b.c");
  assert.equal(r.canApprove, false);
  assert.equal(r.canReject, false);
  const legacy = f.topupRow({ id: "o2", userId: "u1", amount: 5, status: "pending", paymentMethod: "cash" }, "s");
  assert.equal(legacy.methodLabel, "cash");
});

test("approveMessage: never a balance; awaiting_second says so", () => {
  assert.equal(f.approveMessage({ status: "awaiting_second" }), "بانتظار موافقة ثانية");
  assert.equal(f.approveMessage({ status: "approved", txId: "t1" }), "تمت الموافقة وأُضيف المبلغ إلى رصيد المستخدم");
  assert.doesNotMatch(f.approveMessage({ status: "approved", txId: "t1", balanceAfter: 9 }), /9/);
});

test("adjustMessage", () => {
  assert.equal(f.adjustMessage({ ok: true, status: "awaiting_second", requestId: "q" }), "بانتظار موافقة ثانية");
  assert.equal(
    f.adjustMessage({ ok: true, status: "posted", txId: "t", balanceBefore: 10, balanceAfter: 60 }),
    "تم التعديل. الرصيد الجديد: 60 د.ل"
  );
});

test("sortTopupsNewestFirst handles missing createdAt", () => {
  const ts = (ms) => ({ toMillis: () => ms });
  const out = f.sortTopupsNewestFirst([
    { id: "a", createdAt: ts(1) }, { id: "b" }, { id: "c", createdAt: ts(5) },
  ]);
  assert.deepEqual(out.map((r) => r.id), ["c", "a", "b"]);
});

// ----------------------------- config validation (mirror of applyConfigPatch) -----------------------------
const CFG = () => ({
  topupMethods: [{ id: "bank", label: "مصرف", account: "1234567", instructions: "", enabled: true }],
  minTopup: 5, maxTopup: 5000, secondApprovalAt: 1000, recentLoginSec: 600,
  p2p: { enabled: true, maxPerDay: 5, maxAmountPerDay: 500, maxAmountPerTransfer: 500 },
  cards: { enabled: false },
});

test("configError: a valid config passes", () => {
  assert.equal(f.configError(CFG()), null);
  const empty = CFG(); empty.topupMethods = [];
  assert.equal(f.configError(empty), null);
});

test("configError: each server bound", () => {
  const bad = [
    [(c) => { c.minTopup = 0; }, "minTopup"],
    [(c) => { c.minTopup = 2.5; }, "minTopup"],
    [(c) => { c.maxTopup = NaN; }, "maxTopup"],
    [(c) => { c.minTopup = 6000; }, "minTopup"],
    [(c) => { c.secondApprovalAt = 5001; }, "secondApprovalAt"],
    [(c) => { c.recentLoginSec = 59; }, "recentLoginSec"],
    [(c) => { c.recentLoginSec = 3601; }, "recentLoginSec"],
    [(c) => { c.p2p.maxPerDay = 51; }, "p2p.maxPerDay"],
    [(c) => { c.p2p.maxPerDay = 0; }, "p2p.maxPerDay"],
    [(c) => { c.p2p.maxAmountPerDay = 100001; }, "p2p.maxAmountPerDay"],
    [(c) => { c.p2p.maxAmountPerTransfer = 100001; }, "p2p.maxAmountPerTransfer"],
    [(c) => { c.topupMethods[0].id = "Bank"; }, "topupMethods[0].id"],
    [(c) => { c.topupMethods[0].id = "b"; }, "topupMethods[0].id"],
    [(c) => { c.topupMethods.push({ ...c.topupMethods[0] }); }, "topupMethods[1].id"],
    [(c) => { c.topupMethods[0].label = "م"; }, "topupMethods[0].label"],
    [(c) => { c.topupMethods[0].label = "x".repeat(41); }, "topupMethods[0].label"],
    [(c) => { c.topupMethods[0].account = " 1 "; }, "topupMethods[0].account"],
    [(c) => { c.topupMethods[0].account = "x".repeat(81); }, "topupMethods[0].account"],
    [(c) => { c.topupMethods[0].instructions = "x".repeat(501); }, "topupMethods[0].instructions"],
    [(c) => { c.topupMethods = Array.from({ length: 21 }, (_, i) => ({ id: `m_${i}`, label: "طريقة", account: "1234", instructions: "", enabled: true })); }, "topupMethods"],
  ];
  for (const [mut, field] of bad) {
    const c = CFG();
    mut(c);
    const e = f.configError(c);
    assert.ok(e, `expected an error for ${field}`);
    assert.equal(e.field, field);
    assert.match(e.message, /[؀-ۿ]/);
  }
});

test("configPatch: sends the editable fields only, never cards; trims text", () => {
  const c = CFG();
  c.topupMethods[0].label = "  مصرف  ";
  const p = f.configPatch(c);
  assert.deepEqual(Object.keys(p).sort(), ["maxTopup", "minTopup", "p2p", "recentLoginSec", "secondApprovalAt", "topupMethods"]);
  assert.equal(p.topupMethods[0].label, "مصرف");
  assert.deepEqual(Object.keys(p.p2p).sort(), ["enabled", "maxAmountPerDay", "maxAmountPerTransfer", "maxPerDay"]);
});

test("summaryDays", () => {
  assert.deepEqual(f.SUMMARY_DAYS, [1, 7, 30]);
});

test("alert labels: a recharge-card lockout reads as in the app", () => {
  assert.equal(f.ALERT_TYPE_LABELS.recharge_pin_lockout, "محاولات رموز بطاقات خاطئة");
});
