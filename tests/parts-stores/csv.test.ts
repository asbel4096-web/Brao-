// A CSV file as shops have it: from Excel with Arabic Windows, from Google Sheets, or typed.
import test from "node:test";
import assert from "node:assert/strict";
import { readCsv } from "../../lib/parts-stores/csv";

const file = (...b: number[]) => new Uint8Array(b).buffer as ArrayBuffer;
const text = (s: string) => file(...new TextEncoder().encode(s));
const says = (re: RegExp) => (e: Error) => e.name === "SheetError" && re.test(e.message);

test("windows-1256 with semicolons", () => {
  // «اسم;سعر» then «فرامل;85,5»
  const bytes = [0xc7, 0xd3, 0xe3, 0x3b, 0xd3, 0xda, 0xd1, 0x0d, 0x0a, 0xdd, 0xd1, 0xc7, 0xe3, 0xe1, 0x3b, 0x38, 0x35, 0x2c, 0x35, 0x0d, 0x0a];
  assert.deepEqual(readCsv(file(...bytes)), [["اسم", "سعر"], ["فرامل", "85,5"]]);
});
test("quotes, separators and new lines inside a cell, and a mark at the start", () => {
  assert.deepEqual(readCsv(text('\uFEFFاسم,وصف\r\n"a ""b"", c","سطر\nثان"\n\n x ,')), [["اسم", "وصف"], ['a "b", c', "سطر\nثان"], [], ["x"]]);
});
test("the separator is the one of the first line, outside quotes", () => {
  assert.deepEqual(readCsv(text('"a,b,c";d\n1;2')), [["a,b,c", "d"], ["1", "2"]]);
  assert.deepEqual(readCsv(text("a\tb\n1,5\t2")), [["a", "b"], ["1,5", "2"]]);
  assert.deepEqual(readCsv(text("sep=;\na;b")), [[], ["a", "b"]]);
});
test("the Unicode text of Excel", () => {
  const s = "اسم\tسعر\r\n1\t2";
  assert.deepEqual(readCsv(file(0xff, 0xfe, ...[...s].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]))), [["اسم", "سعر"], ["1", "2"]]);
});
test("something else than a table is refused, and so is too much of one", () => {
  assert.throws(() => readCsv(file(0x89, 0x50, 0, 0, 1)), says(/Excel/));
  assert.throws(() => readCsv(text(Array(200).fill("x").join(","))), says(/40/));
  assert.throws(() => readCsv(text("a\n".repeat(5100))), says(/5000/));
});
