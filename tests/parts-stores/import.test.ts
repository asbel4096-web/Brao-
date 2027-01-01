// From the table of a file to the stock: titles, keys repeated in the file, calls that fail, and starting again.
import test from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, CONDITIONS, LIMITS, ORIGINALITY, parseItem, type PartsItem } from "../../lib/parts-stores/core";
import { COLUMNS, badRowsFile, checkRows, countsOf, exportTable, fileId, runImport, templateSheets, toRows, unreadTitles, type Batch, type Row } from "../../lib/parts-stores/import";
import contract from "../../contracts/bratsho_contracts.json";

const says = (re: RegExp) => (e: Error) => e.name === "SheetError" && re.test(e.message);
const HEAD = ["اسم القطعة", "القسم", "الحالة", "الكمية"];
const pause = async () => {};
const rows = (n: number, cells: (i: number) => Record<string, string> = (i) => ({ name: `قطعة ${i}`, category: "فرامل", condition: "جديدة", quantity: "1" })): Row[] =>
  Array.from({ length: n }, (_, i) => ({ row: i + 2, cells: cells(i) }));

test("the titles are those of the contract", () => {
  assert.deepEqual(COLUMNS, (contract as unknown as { partsStores: { sheet: unknown } }).partsStores.sheet);
});

test("columns are found by title, in any order, under a line of text, and others are left out", () => {
  const got = toRows([["محل النور"], [], [" الكميه", "ملاحظات", "اسم القطعه", "الحالة", "القسم"], ["3", "x", "فحمات", "جديدة", "فرامل"], ["", "only a note"], ["٤", "", "فلتر"]]);
  assert.deepEqual(got, [
    { row: 4, cells: { quantity: "3", name: "فحمات", condition: "جديدة", category: "فرامل" } },
    { row: 6, cells: { quantity: "٤", name: "فلتر" } },
  ]);
});
test("titles shops often use are known, and columns nobody reads are named", () => {
  const own = [["البيان", "القسم", "الحالة", "المخزون", "سعر البيع", "رقم", "", "ملاحظات"], ["فحمات", "فرامل", "جديدة", "3", "85", "7", "", "x"]];
  assert.deepEqual(toRows(own)[0].cells, { name: "فحمات", category: "فرامل", condition: "جديدة", quantity: "3", price: "85" });
  assert.deepEqual(unreadTitles(own), ["رقم", "ملاحظات"]);
  const both = [[...HEAD, "السعر", "سعر البيع"], ["a", "b", "c", "1", "5", "6"]];
  assert.equal(toRows(both)[0].cells.price, "5");
  assert.deepEqual(unreadTitles(both), ["سعر البيع"]);
});
test("a missing required column is named, unless the file says which parts it changes", () => {
  assert.throws(() => toRows([["اسم القطعة", "الحالة"], ["a", "b"]]), says(/القسم.*الكمية/));
  assert.deepEqual(toRows([["رمز المحل", "الكمية"], ["A-1", "4"]]), [{ row: 2, cells: { sku: "A-1", quantity: "4" } }]);
  assert.throws(() => toRows([["hello", "world"], ["1", "2"]]), says(/النموذج/));
  assert.throws(() => toRows([]), says(/./));
  assert.throws(() => toRows([HEAD]), says(/./));
  assert.throws(() => toRows([[...HEAD, "الكمية"], ["a", "b", "c", "1", "2"]]), says(/الكمية/));
  assert.throws(() => toRows([HEAD, ...Array.from({ length: LIMITS.fileRows + 1 }, () => ["a", "b", "c", "1"])]), says(/5000/));
});
test("the examples of the template are never added to a shop", () => {
  const [sheet, values] = templateSheets();
  const filled = [...sheet.rows, ["", "فحمات", "فرامل", "جديدة", "", "", "", "", "", 2]].map((r) => r.map((v) => (v === null ? "" : String(v))));
  assert.deepEqual(toRows(filled).map((r) => r.cells.name), ["فحمات"]);
  assert.equal(sheet.rows.length, 3);
  for (const label of [...Object.values(CATEGORIES), ...Object.values(CONDITIONS), ...Object.values(ORIGINALITY)]) assert.ok(values.rows.flat().includes(label), label);
});

test("a code repeated 300 rows apart is found before anything is saved", () => {
  const all = rows(400, (i) => ({ name: `ق ${i}`, sku: `A-${i}` }));
  all[10].cells.sku = "x-1";
  all[310].cells.sku = "X-1";
  const wrong = checkRows(all);
  assert.deepEqual([...wrong.keys()], [all[310].row]);
  assert.match(wrong.get(all[310].row)?.[0].message ?? "", new RegExp(String(all[10].row)));
  assert.equal(wrong.get(all[310].row)?.[0].column, "sku");
});
test("the same part number, condition and maker twice is one part, unless each row has a code of its own", () => {
  const a = { partNumber: "04465-33450", condition: "جديدة", maker: "Toyota" }, b = { partNumber: "0446533450", condition: "جديده", maker: "toyota" };
  assert.equal(checkRows([{ row: 2, cells: a }, { row: 3, cells: b }]).get(3)?.[0].column, "partNumber");
  assert.equal(checkRows([{ row: 2, cells: { ...a, sku: "1" } }, { row: 3, cells: { ...b, sku: "2" } }]).size, 0);
  assert.equal(checkRows([{ row: 2, cells: { ...a, sku: "1" } }, { row: 3, cells: b }]).size, 1);
  assert.equal(checkRows([{ row: 2, cells: a }, { row: 3, cells: { ...b, condition: "مستعملة" } }]).size, 0);
  assert.equal(checkRows([{ row: 2, cells: { id: "abc" } }, { row: 3, cells: { id: "abc" } }]).get(3)?.[0].column, "id");
});
test("a date made by Excel and a text too long are errors of their row", () => {
  const wrong = checkRows([{ row: 2, cells: { partNumber: "#DATE" } }, { row: 3, cells: { description: "x".repeat(1001) } }, { row: 4, cells: { name: "a" } }]);
  assert.match(wrong.get(2)?.[0].message ?? "", /تاريخ/);
  assert.equal(wrong.get(3)?.[0].column, "description");
  assert.equal(wrong.has(4), false);
});

/** A server that keeps what it applied, by file and row. */
class Server {
  calls: Batch[] = [];
  applied = new Set<string>();
  failures: number[] = [];
  lost: number[] = [];
  call = async (b: Batch) => {
    const n = this.calls.push(structuredClone(b));
    if (this.failures.includes(n)) throw new Error("offline");
    const answers = b.rows.map((r) => {
      const key = `${b.importId} ${r.row}`, kind = this.applied.has(key) ? "done" : "create";
      if (b.mode === "save") this.applied.add(key);
      return { row: r.row, kind };
    });
    if (this.lost.includes(n)) throw new Error("the answer was lost");
    return { rows: answers };
  };
}
const ID = "a".repeat(64);
const opts = { importId: ID, mode: "save" as const, stock: "keep" as const, pause };

test("a call that fails once is sent again, one call at a time", async () => {
  const s = new Server(), seen: number[] = [];
  s.failures = [2];
  const r = await runImport(rows(250), s.call, (p) => seen.push(p.done), opts);
  assert.deepEqual(s.calls.map((b) => b.rows.length), [100, 100, 100, 50]);
  assert.deepEqual(seen, [0, 100, 200, 250]);
  assert.equal(r.error, null);
  assert.equal(r.answers.length, 250);
  assert.equal(s.applied.size, 250);
});
test("a lost answer does not add the rows twice", async () => {
  const s = new Server();
  s.lost = [1];
  const r = await runImport(rows(3), s.call, () => {}, opts);
  assert.deepEqual(countsOf(r.answers), { create: 0, update: 0, same: 0, done: 3, error: 0, stockKept: 0 });
});
test("it stops after three more tries, and the same file started again finishes without repeating", async () => {
  const s = new Server();
  s.failures = [2, 3, 4, 5];
  const first = await runImport(rows(250), s.call, () => {}, opts);
  assert.match((first.error as Error).message, /offline/);
  assert.equal(first.answers.length, 100);
  assert.equal(s.calls.length, 5);
  const again = await runImport(rows(250), s.call, () => {}, opts);
  assert.deepEqual(countsOf(again.answers), { create: 150, update: 0, same: 0, done: 100, error: 0, stockKept: 0 });
  assert.equal(s.applied.size, 250);
});
test("a refusal is not tried again, and the page can stop it", async () => {
  const s = new Server();
  s.failures = [1];
  const r = await runImport(rows(5), s.call, () => {}, { ...opts, final: () => true });
  assert.equal(s.calls.length, 1);
  assert.notEqual(r.error, null);
  const t = new Server();
  const stopped = await runImport(rows(250), t.call, () => {}, { ...opts, stopped: () => t.calls.length === 1 });
  assert.equal(stopped.answers.length, 100);
  assert.equal(stopped.error, null);
});
test("long rows go in smaller calls", async () => {
  const s = new Server();
  await runImport(rows(100, () => ({ name: "ق", description: "و".repeat(1000), cars: "ت".repeat(5000) })), s.call, () => {}, opts);
  assert.ok(s.calls.length > 1);
  for (const b of s.calls) assert.ok(JSON.stringify(b.rows).length < 900_000);
  assert.equal(s.applied.size, 100);
});

test("the same file has the same name, another has another", async () => {
  const a = new TextEncoder().encode("a").buffer as ArrayBuffer;
  assert.match(await fileId(a), /^[0-9a-f]{64}$/);
  assert.equal(await fileId(a), await fileId(a.slice(0)));
  assert.notEqual(await fileId(a), await fileId(new ArrayBuffer(1)));
});

const ITEM = parseItem("11111111-1111-4111-8111-111111111111", {
  ownerId: "s", name: "فحمات", categoryId: "brakes", condition: "used", originality: "original", partNumber: "04465", maker: null, price: 85.5, description: "وصف",
  cars: [{ brandId: "toyota", modelId: "camry", model: null, from: 2015, to: 2020 }], universal: false, availability: "in", inStock: true, shown: true,
}) as PartsItem;
test("the stock goes out with the same titles and comes back as it was", () => {
  const sheet = exportTable([{ item: ITEM, own: { quantity: 3, sku: "A1", shelf: null, stockVersion: 7 } }, { item: { ...ITEM, price: null, universal: true, cars: [] }, own: null }]);
  assert.deepEqual(sheet.rows[0], COLUMNS.map((c) => c.title));
  const back = toRows(sheet.rows.map((r) => r.map((v) => (v === null ? "" : String(v)))));
  assert.deepEqual(back[0], { row: 2, cells: {
    id: ITEM.id, sku: "A1", name: "فحمات", category: "فرامل", condition: "مستعملة", originality: "أصلية", partNumber: "04465",
    cars: back[0].cells.cars, price: "85.5", quantity: "3", description: "وصف", stockVersion: "7",
  } });
  assert.match(back[0].cells.cars, /2015-2020/);
  assert.equal(back[1].cells.quantity, undefined, "an unknown count is not written as zero");
  assert.equal(back[1].cells.price, undefined);
});
test("the bad rows go out as they were, with the reason", () => {
  const sheet = badRowsFile([{ row: 2, cells: { name: "a", quantity: "x" } }, { row: 3, cells: { name: "b" } }], new Map([[2, [{ column: "quantity", message: "اكتب عدداً" }]]]));
  assert.equal(sheet.rows.length, 2);
  assert.ok(sheet.rows[1].includes("x") && sheet.rows[1].includes("الكمية: اكتب عدداً"));
});
