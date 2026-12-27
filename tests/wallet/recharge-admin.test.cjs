// Recharge cards, staff dashboard: lib/wallet/recharge-admin.ts.
// Build and run: npm run -s test:recharge
const test = require("node:test");
const assert = require("node:assert/strict");
const a = require("../../.recharge-unit-build/wallet/recharge-admin.js");

const err = (code, message = "x") => Object.assign(new Error(message), { code: `functions/${code}` });
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};
const tick = () => new Promise((r) => setImmediate(r));

// ----------------------------- texts and inputs -----------------------------
test("dates are Libya's, whatever the computer's time zone; an expiry is its printed day", () => {
  assert.equal(a.libyaDay(Date.UTC(2028, 11, 27, 21, 59, 59, 999)), "2028/12/27");
  assert.equal(a.libyaDay(Date.UTC(2028, 11, 27, 22, 0)), "2028/12/28");
  assert.equal(a.libyaMinute(Date.UTC(2026, 11, 31, 22, 5)), "2027/01/01 00:05");
});

test("parseCount: a whole number from 1 to 1,000, in any digits", () => {
  for (const [raw, n] of [["1", 1], [" 1000 ", 1000], ["٢٥٠", 250], ["۱۰", 10]]) assert.equal(a.parseCount(raw), n, raw);
  for (const raw of ["", "0", "1001", "1.5", "-3", "1e2", "abc", "10 000"]) assert.equal(a.parseCount(raw), null, raw);
});

test("a typed serial or batch id is completed; anything else, a PIN included, is refused before it is sent", () => {
  for (const s of ["BC-2026-X842-0104", " bc-2026-x842-0104 ", "BC2026X8420104", "2026 X842 0104", "BC-٢٠٢٦-X842-٠١٠٤"]) {
    assert.equal(a.parseSerialInput(s), "BC-2026-X842-0104", s);
  }
  for (const s of ["", "BC-2026-X842", "1234 5678 9012 3456", "1234567890123456", "BC-2026-X842-01045"]) {
    assert.equal(a.parseSerialInput(s), null, s);
  }
  for (const s of ["2026-X842", "2026x842", "BC-2026-X842", " ٢٠٢٦-x842"]) assert.equal(a.parseBatchIdInput(s), "2026-X842", s);
  for (const s of ["", "X842", "2026-X84", "BC-2026-X842-0104", "1234567890123456"]) assert.equal(a.parseBatchIdInput(s), null, s);
});

// ----------------------------- filters in the report's address -----------------------------
test("report address: carries the filters and nothing else, and reads back the same", () => {
  assert.equal(a.reportQuery({}), "");
  assert.equal(a.reportQuery({ status: null, denomination: null, batchId: null }), "");
  const all = { denomination: 50, status: "unused", batchId: "2026-X842" };
  assert.equal(a.reportQuery({ ...all, serial: "BC-2026-X842-0104" }), "?denomination=50&status=unused&batch=2026-X842");
  assert.deepEqual(a.filtersFromQuery({ denomination: "50", status: "unused", batch: "2026-X842" }), all);
  assert.deepEqual(a.filtersFromQuery({}), { denomination: null, status: null, batchId: null });
});

test("report address: a value that is not a filter is refused, never dropped in silence", () => {
  for (const q of [{ denomination: "300" }, { denomination: "x" }, { status: "active" }, { batch: "2026" }, { status: ["unused", "expired"] }]) {
    assert.equal(a.filtersFromQuery(q), null, JSON.stringify(q));
  }
});

test("filtersText names the active filters", () => {
  assert.equal(a.filtersText({}), "كل البطاقات");
  assert.equal(a.filtersText({ denomination: 50, status: "unused", batchId: "2026-X842" }),
    "الحالة: غير مستخدمة، القيمة: 50 د.ل، الدفعة: \u20662026-X842\u2069");
});

// ----------------------------- batches -----------------------------
const row = (over) => ({
  status: "printed", pinsErased: true, canActivate: false, expiresAtMs: 1000, createdBy: "maker", cardsActivated: null, ...over });

test("activationNote: why a printed batch cannot be activated", () => {
  const other = "يجب أن يفعّلها مدير آخر لم ينشئها ولم ينزّل ملفاتها.";
  assert.equal(a.activationNote(row(), 1000), other);
  assert.match(a.activationNote(row(), 1001), /انتهت صلاحية/);
  assert.match(a.activationNote(row({ pinsErased: false }), 1), /لم يكتمل حذف الرموز/);
  assert.equal(a.activationNote(row({ canActivate: true }), 1), null);
  for (const status of ["generating", "generated", "active", "disabled"]) assert.equal(a.activationNote(row({ status }), 1), null);
});

test("switchButtons: only a super admin; when the state is not known, recharge can still be stopped", () => {
  const off = { on: true, off: false }, on = { on: false, off: true }, none = { on: false, off: false };
  assert.deepEqual(a.switchButtons("on", { isSuperAdmin: true, walletOff: false }), on);
  assert.deepEqual(a.switchButtons("off", { isSuperAdmin: true, walletOff: false }), off);
  assert.deepEqual(a.switchButtons("off", { isSuperAdmin: true, walletOff: true }), { on: true, off: true });
  for (const walletOff of [true, false]) {
    assert.deepEqual(a.switchButtons("unknown", { isSuperAdmin: true, walletOff }), on);
    assert.deepEqual(a.switchButtons(null, { isSuperAdmin: true, walletOff }), none); // still asking
    for (const s of ["on", "off", "unknown", null]) assert.deepEqual(a.switchButtons(s, { isSuperAdmin: false, walletOff }), none);
  }
});

test("activationNote: an interrupted activation is explained to the batch's creator, who has no button", () => {
  const stuck = row({ status: "active", cardsActivated: false });
  assert.equal(a.activationNote(stuck, 1000, "maker"), "لم يكتمل التفعيل بعد. يجب أن يكمله مدير آخر لم ينشئ الدفعة ولم ينزّل ملفاتها.");
  assert.equal(a.activationNote(stuck, 1000, "other"), null); // has «استكمال التفعيل»
  for (const uid of ["maker", "other"]) assert.match(a.activationNote(stuck, 1001, uid), /انتهت صلاحية/);
  assert.equal(a.activationNote({ ...stuck, cardsActivated: true }, 1, "maker"), null);
});

test("backFileNote: the server's record is not proof that the file arrived", () => {
  assert.deepEqual(a.backFileNote(false, false), { state: "missing", text: "لم يُنزّل ملف الظهر" });
  assert.deepEqual(a.backFileNote(true, false), { state: "recorded", text: "سُجّل تنزيل ملف الظهر" });
  for (const recorded of [true, false]) {
    assert.deepEqual(a.backFileNote(recorded, true), { state: "failed", text: "قد لا يكون ملف الظهر وصل إليك. نزّله من جديد." });
  }
});

test("canFinishActivation: an interrupted activation, but never for the batch's creator", () => {
  const stuck = row({ status: "active", cardsActivated: false });
  assert.equal(a.canFinishActivation(stuck, "other", 1000), true);
  assert.equal(a.canFinishActivation(stuck, "maker", 1000), false);
  assert.equal(a.canFinishActivation(stuck, "other", 1001), false); // expired: the server refuses
  assert.equal(a.canFinishActivation({ ...stuck, cardsActivated: true }, "other", 1), false);
  assert.equal(a.canFinishActivation(row({ canActivate: true }), "other", 1), false);
});

/** sessionStorage of one tab. */
function memoryStorage() {
  const data = new Map();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}
const INPUT = { denomination: 50, count: 10, note: "معرض" };
const DONE = { batchId: "2026-X842", status: "generated", createdCount: 10, count: 10 };
function maker(answers, storage = memoryStorage(), uid = "u1") {
  const sent = [];
  let n = 0;
  const m = a.createBatchMaker({
    uid, storage, mint: () => `${uid}-key-${++n}-${storage.data?.size ?? 0}`,
    create: async (input) => { sent.push(input); const x = await answers.shift(); if (x instanceof Error) throw x; return x; },
  });
  return { m, sent, storage };
}

test("creating: one key until it succeeds, and a new one for the next batch or for other inputs", async () => {
  const { m, sent, storage } = maker([err("deadline-exceeded"), err("unauthenticated"), DONE, DONE, err("internal"), DONE]);
  await assert.rejects(m.submit(INPUT));
  assert.deepEqual([m.pending().unconfirmed, m.pending().count], [true, 10]);
  await assert.rejects(m.submit(INPUT)); // a refusal of the retry says nothing about the first call
  assert.equal(m.pending().unconfirmed, true);
  assert.deepEqual(await m.submit(INPUT), DONE);
  assert.equal(new Set(sent.map((s) => s.idempotencyKey)).size, 1);
  assert.deepEqual(sent[0], { ...INPUT, idempotencyKey: sent[0].idempotencyKey });
  assert.equal(m.pending(), null);
  assert.equal(storage.data.size, 0);

  await m.submit(INPUT);
  assert.notEqual(sent[3].idempotencyKey, sent[0].idempotencyKey);
  await assert.rejects(m.submit(INPUT));
  await m.submit({ ...INPUT, count: 11 });
  assert.notEqual(sent[5].idempotencyKey, sent[4].idempotencyKey);
});

test("creating: a refused request is not unconfirmed, and keeps its inputs", async () => {
  for (const code of ["unauthenticated", "permission-denied", "invalid-argument", "failed-precondition"]) {
    const { m } = maker([err(code)]);
    await assert.rejects(m.submit(INPUT));
    assert.deepEqual([m.pending().unconfirmed, m.pending().note], [false, "معرض"], code);
  }
});

test("creating: after a new sign-in or a reload, the same account goes on with the same key; another does not see it", async () => {
  const first = maker([err("unavailable")]);
  await assert.rejects(first.m.submit(INPUT));
  const again = maker([DONE], first.storage);
  assert.deepEqual([again.m.pending().denomination, again.m.pending().unconfirmed], [50, true]);
  await again.m.submit(INPUT);
  assert.equal(again.sent[0].idempotencyKey, first.sent[0].idempotencyKey);

  const left = maker([err("unavailable")]);
  await assert.rejects(left.m.submit(INPUT));
  assert.equal(maker([], left.storage, "u2").m.pending(), null);
});

test("creating: a page closed in the middle of the call leaves it unconfirmed", () => {
  const { m, storage } = maker([new Promise(() => {})]);
  void m.submit(INPUT);
  assert.equal(maker([], storage).m.pending().unconfirmed, true);
});

test("creating: forget() starts over; blocked or damaged storage does not stop the work", async () => {
  const { m, storage } = maker([err("unavailable")]);
  await assert.rejects(m.submit(INPUT));
  m.forget();
  assert.deepEqual([m.pending(), storage.data.size], [null, 0]);

  const no = () => { throw new Error("blocked"); };
  const blocked = maker([err("unavailable"), DONE], { getItem: no, setItem: no, removeItem: no });
  await assert.rejects(blocked.m.submit(INPUT), /x/);
  await blocked.m.submit(INPUT);
  assert.equal(blocked.sent[0].idempotencyKey, blocked.sent[1].idempotencyKey);

  for (const bad of ["{", "null", "[]", '{"uid":"u1","count":"1"}', '{"uid":"u1","denomination":50,"count":1,"note":"","key":"","unconfirmed":true}']) {
    assert.equal(maker([], { ...memoryStorage(), getItem: () => bad }).m.pending(), null, bad);
  }
});

// ----------------------------- lists -----------------------------
function list(keyOf) {
  const calls = [];
  const errors = [];
  const l = a.createPagedList((query, cursor) => {
    const d = deferred();
    calls.push({ query, cursor, ...d });
    return d.promise;
  }, (e) => errors.push(e), keyOf);
  return { l, calls, errors, s: () => l.getState() };
}

test("list: first page, then more by cursor; a double click asks once", async () => {
  const x = list();
  void x.l.load("q1");
  assert.equal(x.s().status, "loading");
  x.calls[0].resolve({ items: [1, 2], nextCursor: "c2" });
  await tick();
  assert.deepEqual([x.s().status, x.s().items, x.s().hasMore], ["ok", [1, 2], true]);
  void x.l.more();
  void x.l.more();
  assert.equal(x.calls.length, 2);
  assert.deepEqual([x.calls[1].query, x.calls[1].cursor, x.s().loadingMore], ["q1", "c2", true]);
  x.calls[1].resolve({ items: [3], nextCursor: null });
  await tick();
  assert.deepEqual([x.s().items, x.s().hasMore, x.s().loadingMore], [[1, 2, 3], false, false]);
  void x.l.more();
  assert.equal(x.calls.length, 2);
});

test("list: answers for an earlier filter are ignored, errors too", async () => {
  const x = list();
  void x.l.load("old");
  x.calls[0].resolve({ items: ["old1"], nextCursor: "c" });
  await tick();
  void x.l.more();
  void x.l.load("mid");
  void x.l.load("new");
  assert.deepEqual([x.s().items, x.s().status, x.s().loadingMore], [[], "loading", false]);
  x.calls[3].resolve({ items: ["new1"], nextCursor: null });
  await tick();
  x.calls[1].resolve({ items: ["old2"], nextCursor: "z" });
  x.calls[2].reject(err("internal"));
  await tick();
  assert.deepEqual([x.s().items, x.s().status, x.s().hasMore], [["new1"], "ok", false]);
  assert.deepEqual(x.errors, []);
});

test("list: a failed first page is not an empty list; a failed next page keeps the rows and can be repeated", async () => {
  const x = list();
  void x.l.load("q");
  x.calls[0].reject(err("internal"));
  await tick();
  assert.deepEqual([x.s().status, x.errors.length], ["failed", 1]);
  void x.l.load("q");
  x.calls[1].resolve({ items: [1], nextCursor: "c" });
  await tick();
  void x.l.more();
  x.calls[2].reject(err("internal"));
  await tick();
  assert.deepEqual([x.s().status, x.s().items, x.s().hasMore, x.s().loadingMore, x.errors.length], ["ok", [1], true, false, 2]);
  void x.l.more();
  assert.equal(x.calls[3].cursor, "c");
});

test("list: refresh keeps the rows until the answer; patch changes a row in place", async () => {
  const x = list();
  void x.l.load("q");
  x.calls[0].resolve({ items: [{ id: 1 }, { id: 2 }], nextCursor: null });
  await tick();
  x.l.patch((i) => (i.id === 2 ? { ...i, done: true } : i));
  assert.deepEqual(x.s().items, [{ id: 1 }, { id: 2, done: true }]);
  void x.l.refresh();
  assert.deepEqual([x.s().status, x.s().items.length, x.calls[1].query, x.calls[1].cursor], ["ok", 2, "q", null]);
  x.calls[1].resolve({ items: [{ id: 3 }], nextCursor: null });
  await tick();
  assert.deepEqual(x.s().items, [{ id: 3 }]);
});

/** A list of three loaded pages: 1-2, 3-4, 5-6, with more behind them. */
async function threePages(keyOf) {
  const x = list(keyOf);
  void x.l.load("q");
  for (const [i, items] of [[{ id: 1 }, { id: 2 }], [{ id: 3 }, { id: 4 }], [{ id: 5 }, { id: 6 }]].entries()) {
    if (i) void x.l.more();
    x.calls[i].resolve({ items, nextCursor: "c" + (i + 1) });
    await tick();
  }
  return x;
}
const ids = (x) => x.s().items.map((i) => i.id);

test("list: refresh after more asks for every loaded page and changes them together", async () => {
  const x = await threePages();
  void x.l.refresh();
  assert.deepEqual([x.calls[3].query, x.calls[3].cursor, x.s().refreshing], ["q", null, true]);
  x.calls[3].resolve({ items: [{ id: 1, new: true }, { id: 2 }], nextCursor: "n1" });
  await tick();
  assert.equal(x.calls[4].cursor, "n1");
  x.calls[4].resolve({ items: [{ id: 3 }, { id: 4 }], nextCursor: "n2" });
  await tick();
  assert.deepEqual([ids(x), x.s().items[0].new], [[1, 2, 3, 4, 5, 6], undefined]); // not yet
  x.calls[5].resolve({ items: [{ id: 5, new: true }, { id: 6 }], nextCursor: "n3" });
  await tick();
  assert.deepEqual([ids(x), x.s().items[0].new, x.s().items[4].new, x.s().hasMore, x.s().refreshing], [[1, 2, 3, 4, 5, 6], true, true, true, false]);
  assert.equal(x.calls.length, 6);
  void x.l.more();
  assert.equal(x.calls[6].cursor, "n3");
});

test("list: a failed refresh keeps every row, and more goes on from them", async () => {
  const x = await threePages();
  void x.l.refresh();
  x.calls[3].resolve({ items: [{ id: 9 }], nextCursor: "n1" });
  await tick();
  x.calls[4].reject(err("internal"));
  await tick();
  assert.deepEqual([ids(x), x.s().status, x.s().hasMore, x.s().refreshing, x.errors.length], [[1, 2, 3, 4, 5, 6], "ok", true, false, 1]);
  void x.l.more();
  assert.equal(x.calls[5].cursor, "c3");
});

test("list: more during a refresh waits; a refresh during more brings that page too", async () => {
  const x = await threePages();
  void x.l.refresh();
  void x.l.more();
  assert.deepEqual([x.calls.length, x.s().loadingMore], [4, false]);
  for (const i of [3, 4, 5]) {
    x.calls[i].resolve({ items: [{ id: i }], nextCursor: "n" + i });
    await tick();
  }
  assert.deepEqual(ids(x), [3, 4, 5]);
  void x.l.more(); // 6
  void x.l.refresh(); // 7-10
  x.calls[6].resolve({ items: [{ id: "late" }], nextCursor: null });
  for (const i of [7, 8, 9, 10]) {
    x.calls[i].resolve({ items: [{ id: i }], nextCursor: "n" + i });
    await tick();
  }
  assert.deepEqual([ids(x), x.calls.length, x.s().loadingMore], [[7, 8, 9, 10], 11, false]);
});

test("list: refresh stops at the end of a list that became shorter, and a new load forgets the pages", async () => {
  const x = await threePages();
  void x.l.refresh();
  x.calls[3].resolve({ items: [{ id: 1 }], nextCursor: null });
  await tick();
  assert.deepEqual([ids(x), x.s().hasMore, x.calls.length], [[1], false, 4]);
  const y = await threePages();
  void y.l.load("q2");
  y.calls[3].resolve({ items: [{ id: 7 }], nextCursor: "c" });
  await tick();
  void y.l.refresh();
  y.calls[4].resolve({ items: [{ id: 8 }], nextCursor: "c" });
  await tick();
  assert.deepEqual([ids(y), y.calls.length], [[8], 5]);
});

test("list: the row of an open dialog stays in the list, and current, when new rows push it to the next page", async () => {
  const x = await threePages((i) => i.id);
  const open = 6;
  void x.l.refresh();
  const pages = [[{ id: 0 }, { id: 1 }], [{ id: 2 }, { id: 3 }], [{ id: 4 }, { id: 5 }], [{ id: 6, downloaded: true }, { id: 7 }]];
  for (const [i, items] of pages.entries()) {
    x.calls[3 + i].resolve({ items, nextCursor: "n" + i });
    await tick();
  }
  assert.deepEqual(x.s().items.find((i) => i.id === open), { id: 6, downloaded: true });
  assert.equal(x.calls.length, 7);
});

test("list: refresh after a failed first page loads again", async () => {
  const x = list();
  void x.l.load("q");
  x.calls[0].reject(err("internal"));
  await tick();
  void x.l.refresh();
  assert.deepEqual([x.s().status, x.calls[1].query], ["loading", "q"]);
  x.calls[1].resolve({ items: [1], nextCursor: null });
  await tick();
  assert.deepEqual([x.s().status, x.s().items], ["ok", [1]]);
});

// ----------------------------- the report -----------------------------
test("loadUpTo: pages through the server up to the limit and says when more exist", async () => {
  const source = (total) => async (cursor) => {
    const from = cursor === null ? 0 : Number(cursor);
    const items = Array.from({ length: Math.min(50, total - from) }, (_, i) => from + i);
    return { items, nextCursor: from + 50 < total ? String(from + 50) : null };
  };
  const seen = [];
  const all = await a.loadUpTo(source(120), 1000, (n) => { seen.push(n); return true; });
  assert.deepEqual([all.rows.length, all.more, seen], [120, false, [50, 100, 120]]);
  const exact = await a.loadUpTo(source(1000), 1000, () => true);
  assert.deepEqual([exact.rows.length, exact.more], [1000, false]);
  const cut = await a.loadUpTo(source(1001), 1000, () => true);
  assert.deepEqual([cut.rows.length, cut.more], [1000, true]);
  assert.deepEqual(new Set(cut.rows).size, 1000);
  let calls = 0;
  assert.equal(await a.loadUpTo((c) => { calls++; return source(500)(c); }, 1000, () => false), null); // the page was left
  assert.equal(calls, 1);
});

const STATES = ["inactive", "unused", "redeemed", "disabled", "expired"];
const counts = (bucket) => STATES.map((s) => bucket[s].count);
test("totals of the report match its filters", () => {
  const one = (denomination, status) => ({ denomination, status });
  const cards = [one(50, "unused"), one(50, "unused"), one(50, "redeemed"), one(500, "disabled"), one(500, "unused")];
  const all = a.summaryOfRows(cards);
  assert.deepEqual(all.total.generated, { count: 5, value: 1150 });
  assert.deepEqual(counts(all.total), [0, 3, 1, 1, 0]);
  assert.deepEqual(all.total.unused, { count: 3, value: 600 });
  assert.deepEqual(all.byDenomination["50"].generated, { count: 3, value: 150 });
  assert.equal(Object.keys(all.byDenomination).length, 9);

  assert.deepEqual(a.narrowSummary(all, {}), all);
  const fifty = a.narrowSummary(all, { denomination: 50 });
  assert.deepEqual([fifty.total.generated, counts(fifty.total)], [{ count: 3, value: 150 }, [0, 2, 1, 0, 0]]);
  const unused = a.narrowSummary(all, { status: "unused" });
  assert.deepEqual([unused.total.generated, counts(unused.total)], [{ count: 3, value: 600 }, [0, 3, 0, 0, 0]]);
  assert.deepEqual(a.narrowSummary(all, { denomination: 500, status: "unused" }).total.generated, { count: 1, value: 500 });
});

// ----------------------------- files -----------------------------
test("saveFile: the browser saves it under its name, and has a minute to read it before the address is revoked", async () => {
  for (const fails of [false, true]) {
    const log = [];
    const timers = [];
    let blob;
    const link = { click: () => { log.push(`click ${link.download} ${link.href}`); if (fails) throw new Error("no"); } };
    const run = () => a.saveFile({ filename: "a.pdf", base64: Buffer.from("%PDF").toString("base64") }, "application/pdf", {
      createElement: () => link,
      createObjectURL: (b) => { blob = b; return "blob:1"; },
      revokeObjectURL: (u) => log.push(`revoke ${u}`),
      later: (f, ms) => timers.push([f, ms]),
    });
    fails ? assert.throws(run) : run();
    // Not yet: a browser may read the file after click() returns, and a back file cannot be made again once erased.
    assert.deepEqual(log, ["click a.pdf blob:1"]);
    assert.deepEqual(timers.map(([, ms]) => ms), [60_000]);
    timers[0][0]();
    assert.deepEqual(log, ["click a.pdf blob:1", "revoke blob:1"]);
    assert.deepEqual([blob.type, await blob.text()], ["application/pdf", "%PDF"]);
  }
});
