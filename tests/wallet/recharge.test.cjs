// Recharge by card: lib/wallet/recharge.ts (PIN, errors, the page's flow) and the callable wrappers.
// Build: npx tsc -p tsconfig.recharge-unit.json  → .recharge-unit-build/
// Run:   npm run -s test:recharge
const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const r = require("../../.recharge-unit-build/wallet/recharge.js");

const PIN = "1234567890123456";
const SHOWN = "1234 5678 9012 3456";
const GENERAL = "تعذّر تنفيذ العملية، حاول مجدداً";
const NETWORK = "تعذّر الاتصال. أعد المحاولة.";
/** What the Firebase library throws when no answer arrives: code and message are both "internal". */
const noAnswer = () => err("internal", null, "internal");
const err = (code, reason, message = "x") =>
  Object.assign(new Error(message), { code: `functions/${code}`, ...(reason ? { details: { reason } } : {}) });

// ----------------------------- PIN -----------------------------
test("normalizePin accepts every way people type it (the server's cases)", () => {
  for (const s of [
    "1234567890123456",
    "1234 5678 9012 3456",
    "1234-5678-9012-3456",
    "١٢٣٤٥٦٧٨٩٠١٢٣٤٥٦",
    "۱۲۳۴۵۶۷۸۹۰۱۲۳۴۵۶",
    "\u200f1234567890123456\u200b\n",
    "1234\u00a05678\u20139012\u20143456",
    "\u2066\u061c1234 5678\u2069 9012\ufeff 3456\u200e",
    "1234\u22125678\u22129012\u22123456",
  ]) assert.equal(r.normalizePin(s), PIN, JSON.stringify(s));
});

test("normalizePin rejects anything that is not exactly 16 digits", () => {
  for (const s of [
    "", "123456789012345", "12345678901234567", "1234a67890123456",
    "1234.5678.9012.3456", "1234_5678_9012_3456", "１２３４５６７８９０１２３４５６",
    1234567890123456, null, undefined, {}, [PIN],
  ]) assert.equal(r.normalizePin(s), null, JSON.stringify(s));
});

test("formatPinInput groups 4-4-4-4 while typing, in Latin digits", () => {
  for (const [typed, shown] of [
    ["", ""], ["1", "1"], ["1234", "1234"], ["12345", "1234 5"], ["1234 ", "1234"],
    ["12345678", "1234 5678"], ["١٢٣٤٥", "1234 5"], ["۱۲۳۴۵", "1234 5"],
    ["1234-5678-9012-3456", SHOWN], [PIN, SHOWN], ["ab12", "12"],
  ]) assert.equal(r.formatPinInput(typed), shown, typed);
});

test("editPinInput keeps the caret beside the same digit and refuses a 17th digit whole", () => {
  assert.deepEqual(r.editPinInput("12345", 5), { text: "1234 5", caret: 6 });
  assert.deepEqual(r.editPinInput("91234 5678", 1), { text: "9123 4567 8", caret: 1 });
  assert.deepEqual(r.editPinInput("12345", 4), { text: "1234 5", caret: 4 }); // the space was deleted
  assert.deepEqual(r.editPinInput("12 34", 0), { text: "1234", caret: 0 });
  assert.deepEqual(r.editPinInput("1234-5678-9012-3456", 19), { text: SHOWN, caret: 19 });
  assert.equal(r.editPinInput(`${SHOWN}7`, 20), null);
  assert.equal(r.editPinInput("12345678901234567890", 20), null);
});

// ----------------------------- errors -----------------------------
const REASONS = {
  invalid: ["invalid-argument", "رمز البطاقة غير صحيح"],
  used: ["failed-precondition", "هذه البطاقة مستخدمة من قبل"],
  used_by_you: ["failed-precondition", "سبق أن شحنت هذه البطاقة، ورصيدها في محفظتك"],
  disabled: ["failed-precondition", "هذه البطاقة موقوفة، تواصل مع الدعم"],
  expired: ["failed-precondition", "انتهت صلاحية هذه البطاقة"],
  locked: ["resource-exhausted", "محاولات كثيرة خاطئة، حاول بعد ساعة"],
  off: ["failed-precondition", "الشحن بالبطاقات غير متاح حالياً"],
  account: ["permission-denied", "لا يمكن استخدام البطاقات من هذا الحساب"],
  own_batch: ["permission-denied", "لا يمكنك استخدام بطاقة من دفعة عملت عليها"],
  amount_changed: ["failed-precondition", "تغيّرت بيانات البطاقة، أعد إدخال الرمز"],
  key_reused: ["failed-precondition", "هذا الطلب مستخدم من قبل لبطاقة أخرى، ابدأ طلباً جديداً"],
};
const SETTLED = ["invalid", "used", "used_by_you", "disabled", "expired", "own_batch", "amount_changed", "key_reused"];

test("rechargeErrorText: the server's Arabic text for every reason, else our copy of it", () => {
  for (const [reason, [code, text]] of Object.entries(REASONS)) {
    assert.deepEqual(r.rechargeErrorText(err(code, reason, text)), { reason, text });
    assert.deepEqual(r.rechargeErrorText(err(code, reason, "نص أحدث")), { reason, text: "نص أحدث" });
    assert.deepEqual(r.rechargeErrorText(err(code, reason, "INTERNAL")), { reason, text });
  }
});

test("rechargeErrorText: anything else is the general text", () => {
  for (const e of [
    err("internal"), err("internal", null, "INTERNAL"), err("internal", null, "حدث خطأ غير متوقع، حاول لاحقاً"),
    err("failed-precondition", "a_new_reason", "نص"), err("invalid-argument", "toString"), new Error("boom"), "x", null, undefined, {},
  ]) assert.deepEqual(r.rechargeErrorText(e), { reason: "unknown", text: GENERAL });
});

test("rechargeErrorText: no connection is said as in the app; the server's reason goes first", () => {
  for (const e of [
    noAnswer(), err("unavailable"), err("unavailable", null, "الخدمة غير متاحة مؤقتاً، أعد المحاولة"), err("deadline-exceeded"),
  ]) assert.deepEqual(r.rechargeErrorText(e), { reason: "network", text: NETWORK });
  assert.equal(r.rechargeErrorText(err("unavailable", "used")).reason, "used");
});

// ----------------------------- status -----------------------------
test("rechargeStatus: only enabled:true is on; an error or a slow answer is unknown", async () => {
  assert.equal(await r.rechargeStatus(async () => ({ enabled: true })), "on");
  assert.equal(await r.rechargeStatus(async () => ({ enabled: false })), "off");
  assert.equal(await r.rechargeStatus(async () => ({ enabled: "yes" })), "unknown");
  assert.equal(await r.rechargeStatus(async () => null), "unknown");
  assert.equal(await r.rechargeStatus(async () => { throw err("internal"); }), "unknown");
  assert.equal(await r.rechargeStatus(() => new Promise(() => {}), 20), "unknown");
});

// ----------------------------- the flow -----------------------------
/** A flow whose answers are queued: a value resolves, an Error rejects, a promise is awaited. */
function setup() {
  const calls = [];
  const answers = { preview: [], redeem: [] };
  let minted = 0;
  let balanceChanges = 0;
  const answer = (name) => async (input) => {
    calls.push([name, input]);
    const a = await answers[name].shift();
    if (a instanceof Error) throw a;
    return a;
  };
  const flow = r.createRechargeFlow({
    preview: answer("preview"),
    redeem: answer("redeem"),
    mint: () => `key-${++minted}`,
    onBalanceChanged: () => { balanceChanges++; },
  });
  const keys = () => calls.filter(([n]) => n === "redeem").map(([, i]) => i.idempotencyKey);
  return { flow, calls, answers, keys, changes: () => balanceChanges, s: () => flow.getState() };
}
const OK = { ok: true, amount: 200, balanceAfter: 350, txId: "t1" };

async function toConfirm(x, amount = 200) {
  x.flow.edit(SHOWN);
  x.answers.preview.push({ amount, expiresAt: 1 });
  await x.flow.submitPin();
}

test("flow: PIN, amount from the preview, then the new balance from the redeem answer; the PIN is cleared", async () => {
  const x = setup();
  await x.flow.submitPin(); // nothing typed: no call
  x.flow.edit("1234 5678");
  await x.flow.submitPin();
  assert.equal(x.calls.length, 0);

  await toConfirm(x);
  assert.deepEqual(x.calls[0], ["preview", { pin: PIN }]);
  assert.equal(x.s().step, "confirm");
  assert.equal(x.s().amount, 200);

  x.answers.redeem.push(OK);
  await x.flow.confirm();
  assert.deepEqual(x.calls[1], ["redeem", { pin: PIN, expectedAmount: 200, idempotencyKey: "key-1" }]);
  const s = x.s();
  assert.deepEqual([s.step, s.amount, s.balance, s.pin, s.busy, s.error], ["done", 200, 350, "", false, null]);
  assert.equal(x.changes(), 1);
  assert.equal(JSON.stringify(s).includes("1234"), false);
});

test("flow: a double click sends one call, for the preview and for the charge", async () => {
  const x = setup();
  x.flow.edit(PIN);
  x.answers.preview.push({ amount: 50, expiresAt: 1 });
  await Promise.all([x.flow.submitPin(), x.flow.submitPin()]);
  assert.equal(x.s().step, "confirm");
  x.answers.redeem.push(OK);
  await Promise.all([x.flow.confirm(), x.flow.confirm()]);
  await x.flow.confirm();
  assert.deepEqual(x.calls.map(([n]) => n), ["preview", "redeem"]);
});

test("flow: while a call runs, the PIN cannot change and the step cannot go back", async () => {
  const x = setup();
  await toConfirm(x);
  let finish;
  x.answers.redeem.push(new Promise((res) => { finish = res; }));
  const running = x.flow.confirm();
  assert.equal(x.s().busy, true);
  x.flow.edit("9");
  x.flow.backToPin();
  assert.deepEqual([x.s().pin, x.s().step], [SHOWN, "confirm"]);
  finish(OK);
  await running;
  assert.equal(x.s().step, "done");
});

test("flow: after a timeout, unavailable or unknown result it never says failed, and retries with the same key", async () => {
  const x = setup();
  await toConfirm(x);
  for (const e of [
    err("deadline-exceeded"), err("unavailable", null, "الخدمة غير متاحة مؤقتاً، أعد المحاولة"), err("internal"),
    err("aborted"), err("resource-exhausted"), err("cancelled"), new Error("offline"), { ok: true, amount: 200 }, null,
  ]) {
    x.answers.redeem.push(e);
    await x.flow.confirm();
    assert.deepEqual([x.s().step, x.s().unconfirmed, x.s().busy], ["confirm", true, false]);
    assert.deepEqual(x.s().error, { text: "لم تتأكد نتيجة الشحن بعد. أعد المحاولة، ولن تُحتسب البطاقة مرتين.", checkWallet: false });
  }
  x.answers.redeem.push(OK);
  await x.flow.confirm();
  assert.equal(x.s().step, "done");
  assert.deepEqual([...new Set(x.keys())], ["key-1"]);
});

test("flow: going back and checking the same PIN again keeps the key and the unconfirmed message", async () => {
  const x = setup();
  await toConfirm(x);
  x.answers.redeem.push(err("deadline-exceeded"));
  await x.flow.confirm();
  x.flow.backToPin();
  assert.equal(x.s().step, "pin");
  assert.deepEqual(x.s().error, { text: null, checkWallet: true }); // as in the app: no retry button here
  x.flow.edit("1234-5678-9012-3456"); // the same digits
  assert.equal(x.s().unconfirmed, true);
  x.answers.preview.push({ amount: 200, expiresAt: 1 });
  await x.flow.submitPin();
  assert.equal(x.s().step, "confirm");
  assert.match(x.s().error.text, /^لم تتأكد/);
  x.answers.redeem.push(OK);
  await x.flow.confirm();
  assert.deepEqual(x.keys(), ["key-1", "key-1"]);
});

test("flow: a new PIN gets a new key and forgets the unconfirmed one", async () => {
  const x = setup();
  await toConfirm(x);
  x.answers.redeem.push(err("deadline-exceeded"));
  await x.flow.confirm();
  x.flow.backToPin();
  x.flow.edit("1234 5678 9012 345");
  assert.deepEqual([x.s().unconfirmed, x.s().error], [false, null]);
  x.flow.edit("1234 5678 9012 3450");
  x.answers.preview.push({ amount: 50, expiresAt: 1 });
  await x.flow.submitPin();
  x.answers.redeem.push(OK);
  await x.flow.confirm();
  assert.deepEqual(x.keys(), ["key-1", "key-2"]);
});

test("flow: a refusal that settles the card returns to the PIN with its text, and the next attempt has a new key", async () => {
  for (const reason of SETTLED) {
    for (const unconfirmedFirst of [false, true]) {
      const x = setup();
      await toConfirm(x);
      if (unconfirmedFirst) {
        x.answers.redeem.push(err("unavailable"));
        await x.flow.confirm();
      }
      const [code, text] = REASONS[reason];
      x.answers.redeem.push(err(code, reason, text));
      await x.flow.confirm();
      assert.deepEqual([x.s().step, x.s().unconfirmed], ["pin", false], reason);
      assert.deepEqual(x.s().error, { text, checkWallet: false }, reason);
      assert.equal(x.s().pin, reason === "amount_changed" ? "" : SHOWN, reason);
      assert.equal(x.changes(), reason === "used_by_you" ? 1 : 0, reason);
      await toConfirm(x);
      x.answers.redeem.push(OK);
      await x.flow.confirm();
      assert.equal(new Set(x.keys()).size, 2, reason);
      assert.notEqual(x.keys().at(-1), x.keys()[0], reason);
    }
  }
});

test("flow: any other refusal, with nothing unconfirmed, returns to the PIN with its text", async () => {
  for (const [e, text] of [
    [err("resource-exhausted", "locked", REASONS.locked[1]), REASONS.locked[1]],
    [err("failed-precondition", "off", REASONS.off[1]), REASONS.off[1]],
    [err("permission-denied", "account", REASONS.account[1]), REASONS.account[1]],
    [err("unauthenticated", null, "يجب تسجيل الدخول"), GENERAL],
    [err("failed-precondition", "a_new_reason", "نص"), GENERAL],
  ]) {
    const x = setup();
    await toConfirm(x);
    x.answers.redeem.push(e);
    await x.flow.confirm();
    assert.deepEqual([x.s().step, x.s().unconfirmed], ["pin", false]);
    assert.deepEqual(x.s().error, { text, checkWallet: false });
  }
});

test("flow: any other refusal while unconfirmed keeps the key and advises checking the wallet", async () => {
  for (const e of [
    err("resource-exhausted", "locked", REASONS.locked[1]), err("failed-precondition", "off", REASONS.off[1]),
    err("permission-denied", "account", REASONS.account[1]), err("unauthenticated"),
  ]) {
    const x = setup();
    await toConfirm(x);
    x.answers.redeem.push(err("deadline-exceeded"));
    await x.flow.confirm();
    const text = r.rechargeErrorText(e).text;

    // from the charge: it stays where the same charge can be retried
    x.answers.redeem.push(e);
    await x.flow.confirm();
    assert.deepEqual([x.s().step, x.s().unconfirmed], ["confirm", true]);
    assert.deepEqual(x.s().error, { text, checkWallet: true });

    // from the preview
    x.flow.backToPin();
    x.answers.preview.push(e);
    await x.flow.submitPin();
    assert.deepEqual([x.s().step, x.s().unconfirmed], ["pin", true]);
    assert.deepEqual(x.s().error, { text, checkWallet: true });

    x.answers.preview.push({ amount: 200, expiresAt: 1 });
    await x.flow.submitPin();
    x.answers.redeem.push(OK);
    await x.flow.confirm();
    assert.deepEqual([...new Set(x.keys())], ["key-1"]);
  }
  assert.equal(r.RECHARGE_CHECK_WALLET, "لم تتأكد نتيجة الشحن بعد. راجع رصيدك والسجل قبل إعادة المحاولة.");
});

test("flow: a preview that settles the card ends an unconfirmed charge; used_by_you refreshes the balance", async () => {
  const x = setup();
  await toConfirm(x);
  x.answers.redeem.push(err("deadline-exceeded"));
  await x.flow.confirm();
  x.flow.backToPin();
  x.answers.preview.push(err("failed-precondition", "used_by_you", REASONS.used_by_you[1]));
  await x.flow.submitPin();
  assert.deepEqual([x.s().step, x.s().unconfirmed], ["pin", false]);
  assert.deepEqual(x.s().error, { text: REASONS.used_by_you[1], checkWallet: false });
  assert.equal(x.changes(), 1);
});

test("flow: a failed or malformed preview says so and moves nothing", async () => {
  for (const [a, text] of [
    [noAnswer(), NETWORK], [err("unavailable"), NETWORK],
    ...[err("internal"), null, {}, { amount: 0 }, { amount: "200" }, { amount: 1.5 }].map((bad) => [bad, GENERAL]),
  ]) {
    const x = setup();
    x.flow.edit(PIN);
    x.answers.preview.push(a);
    await x.flow.submitPin();
    assert.deepEqual([x.s().step, x.s().busy, x.s().unconfirmed], ["pin", false, false]);
    assert.deepEqual(x.s().error, { text, checkWallet: false });
  }
});

test("flow: a refused edit changes nothing; an edit returns the caret; listeners hear each change", () => {
  const x = setup();
  let heard = 0;
  const stop = x.flow.subscribe(() => { heard++; });
  assert.equal(x.flow.edit("12345", 5), 6);
  assert.equal(x.s().pin, "1234 5");
  assert.equal(heard, 1);
  const before = x.s();
  assert.equal(x.flow.edit("1".repeat(17)), null);
  assert.equal(x.s(), before);
  stop();
  x.flow.edit("1");
  assert.equal(heard, 1);
});

test("the PIN reaches no storage, log or address: only the two calls carry it", async () => {
  const seen = [];
  const store = () => ({ setItem: (...a) => seen.push(a), getItem: () => null, removeItem() {} });
  const saved = {};
  for (const k of ["localStorage", "sessionStorage", "history"]) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  const logs = ["log", "info", "warn", "error", "debug"].map((k) => [k, console[k]]);
  try {
    for (const k of ["localStorage", "sessionStorage"]) Object.defineProperty(globalThis, k, { value: store(), configurable: true });
    Object.defineProperty(globalThis, "history", {
      value: { pushState: (...a) => seen.push(a), replaceState: (...a) => seen.push(a) }, configurable: true });
    for (const [k] of logs) console[k] = (...a) => seen.push(a);
    const x = setup();
    await toConfirm(x);
    x.answers.redeem.push(err("deadline-exceeded"));
    await x.flow.confirm();
    x.answers.redeem.push(err("invalid-argument", "invalid", REASONS.invalid[1]));
    await x.flow.confirm();
    assert.equal(JSON.stringify(x.keys()).includes(PIN), false);
  } finally {
    for (const [k, fn] of logs) console[k] = fn;
    for (const [k, d] of Object.entries(saved)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  }
  assert.deepEqual(seen, []);
});

// ----------------------------- callable wrappers -----------------------------
test("one wrapper per server function, in us-central1; slow staff functions wait as long as the server", async () => {
  const load = Module._load;
  const made = [];
  Module._load = function (id, ...rest) {
    if (id === "@/lib/firebase") return { auth: { app: "app" } };
    if (id === "firebase/functions") {
      return {
        getFunctions: (app, region) => ({ app, region }),
        httpsCallable: (fns, name, options) => async (input) => {
          made.push({ region: fns.region, name, timeout: options?.timeout, input });
          return { data: { name } };
        },
      };
    }
    return load.call(this, id, ...rest);
  };
  let c;
  try {
    c = require("../../.recharge-unit-build/wallet/recharge-callables.js");
  } finally {
    Module._load = load;
  }
  const MIN = 60_000;
  const expected = {
    rechargeCardsStatus: undefined, rechargeCardPreview: undefined, rechargeCardRedeem: undefined,
    rechargeBatchCreate: 5 * MIN, rechargeBatchPdf: 2 * MIN, rechargeBatchConfirmPrinted: 5 * MIN,
    rechargeBatchActivate: 5 * MIN, rechargeBatchDisable: 5 * MIN, rechargeCardDisable: 5 * MIN,
    rechargeCardsList: undefined, rechargeCardsSummary: undefined, rechargeCardsExport: 5 * MIN,
    rechargeCardsSetEnabled: undefined,
  };
  assert.deepEqual(Object.keys(c).sort(), Object.keys(expected).sort());
  for (const [name, timeout] of Object.entries(expected)) {
    const input = { a: name };
    assert.deepEqual(await c[name](input), { name });
    assert.deepEqual(made.pop(), { region: "us-central1", name, timeout, input });
  }
});

// ----------------------------- what the page shows -----------------------------
test("rechargePageView: the switches count only until the form is shown", () => {
  const view = (over) => r.rechargePageView({ formShown: false, signedIn: true, walletEnabled: true, status: "on", ...over });
  assert.equal(view({}), "form");
  assert.equal(view({ status: "unknown" }), "form"); // the server checks the switch again
  assert.equal(view({ status: null }), "loading");
  assert.equal(view({ signedIn: false }), "loading");
  assert.equal(view({ status: "off" }), "off");
  assert.equal(view({ walletEnabled: false }), "wallet-off");
  // a charge in progress, an unconfirmed note or a success stays on the page
  for (const over of [{ walletEnabled: false }, { status: "off" }, { status: null }]) {
    assert.equal(view({ formShown: true, ...over }), "form");
  }
  assert.equal(view({ formShown: true, signedIn: false }), "loading");
});

test("flow: the field is marked wrong only for an error about the card or its PIN", async () => {
  const aboutCard = ["invalid", "used", "used_by_you", "disabled", "expired", "own_batch", "amount_changed"];
  for (const [reason, [code, text]] of Object.entries(REASONS)) {
    const x = setup();
    x.flow.edit(PIN);
    x.answers.preview.push(err(code, reason, text));
    await x.flow.submitPin();
    assert.equal(x.s().pinInvalid, aboutCard.includes(reason), reason);
    x.flow.edit("1234");
    assert.equal(x.s().pinInvalid, false, reason);
  }
  const x = setup();
  x.flow.edit(PIN);
  x.answers.preview.push(err("unavailable"));
  await x.flow.submitPin();
  assert.equal(x.s().pinInvalid, false);
  x.answers.preview.push(err("invalid-argument", "invalid"));
  await x.flow.submitPin();
  assert.equal(x.s().pinInvalid, true);
  await toConfirm(x); // the same PIN is accepted now
  assert.equal(x.s().pinInvalid, false);
});

// ============================= staff dashboard =============================
const batchRow = (over = {}) => ({
  batchId: "2026-X842", denomination: 50, count: 600, createdCount: 600, value: 30000, status: "generated", note: "",
  createdAtMs: 1, expiresAtMs: 4e12, parts: 3, downloadedParts: [], pinsErased: false, createdBy: "maker",
  canActivate: false, cardsActivated: null, ...over,
});

test("batchActions: what each batch offers", () => {
  const actions = (over) => r.batchActions(batchRow(over));
  assert.deepEqual(actions({ status: "generating", createdCount: 200 }), ["resume", "disable"]);
  assert.deepEqual(actions({}), ["print", "disable"]);
  assert.deepEqual(actions({ downloadedParts: [1, 3] }), ["print", "disable"]);
  assert.deepEqual(actions({ downloadedParts: [1, 1, 3] }), ["print", "disable"]);
  assert.deepEqual(actions({ downloadedParts: [1, 2, 3] }), ["print", "confirm", "disable"]);
  // an interrupted confirmation is confirmed again
  assert.deepEqual(actions({ status: "printed", downloadedParts: [1, 2, 3] }), ["confirm", "disable"]);
  assert.deepEqual(actions({ status: "printed", pinsErased: true }), ["disable"]);
  assert.deepEqual(actions({ status: "printed", pinsErased: true, canActivate: true }), ["activate", "disable"]);
  assert.deepEqual(actions({ status: "active", pinsErased: true, cardsActivated: true }), ["disable"]);
  // an interrupted disable leaves cards shown as unused, so it can be repeated
  assert.deepEqual(actions({ status: "disabled", canActivate: false }), ["disable"]);
});

test("statusLabel: the card states", () => {
  assert.deepEqual(["inactive", "unused", "redeemed", "disabled", "expired"].map(r.statusLabel),
    ["غير مفعّلة", "غير مستخدمة", "مستخدمة", "موقوفة", "منتهية"]);
});

test("base64ToBlob: the same bytes, with the type", async () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
  const blob = r.base64ToBlob(Buffer.from(bytes).toString("base64"), "application/pdf");
  assert.equal(blob.type, "application/pdf");
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
});
