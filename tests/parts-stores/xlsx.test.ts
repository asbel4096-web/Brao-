// The stock file of a shop: made by the real Excel 2007 (excel2007.xlsx, old.xls, protected.xlsx), by this site, or hostile.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LIMITS } from "../../lib/parts-stores/core";
import { readXlsx, writeXlsx, zip } from "../../lib/parts-stores/xlsx";

const fixture = (name: string) => {
  const b = readFileSync(join(__dirname, "..", "..", "..", "tests", "parts-stores", "fixtures", name));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer;
};
const buffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer;
const bytes = (s: string) => new TextEncoder().encode(s);
/** A workbook with this inside <sheetData>. */
const book = async (rows: string, more: Record<string, string> = {}) => buffer(await zip({
  "xl/workbook.xml": bytes('<workbook xmlns:r="r"><sheets><sheet name="a" sheetId="1" r:id="rId7"/></sheets></workbook>'),
  "xl/_rels/workbook.xml.rels": bytes('<Relationships><Relationship Id="rId7" Target="worksheets/first.xml"/></Relationships>'),
  "xl/worksheets/first.xml": bytes(`<worksheet><sheetData>${rows}</sheetData></worksheet>`),
  ...Object.fromEntries(Object.entries(more).map(([k, v]) => [k, bytes(v)])),
}));
const says = (re: RegExp) => (e: Error) => e.name === "SheetError" && re.test(e.message);

test("a file of the real Excel: shared texts, empty cells, a stored result, an error, a date and a coloured empty row", async () => {
  assert.deepEqual(await readXlsx(fixture("excel2007.xlsx")), [
    ["الكمية", "اسم القطعة", "القسم", "الحالة", "السيارات المتوافقة", "السعر", "رقم القطعة"],
    ["4", "فحمات فرامل", "فرامل", "جديدة", "تويوتا كامري 2015-2020", "85.05", "04465"],
    ["1", "فحمات فرامل & <2>", "فرامل", "جديدة", "", "#DIV/0!", "#DATE"],
    [],
    ["0", "a\nb", "فرامل"],
  ]);
});

test("written then read gives the same table, and nothing typed becomes a formula", async () => {
  const rows = [["رقم", "اسم", "سعر"], ["04465", "=1+1", 85.5], ["", " مسافة ", null], ["<a&\"b\">", "سطر\nثان", 0], ["_x0041_", "😀\u0001", 1e21]];
  const file = await writeXlsx([{ name: "القطع", rows }, { name: "القيم", rows: [["x"]] }]);
  assert.deepEqual(await readXlsx(buffer(file)), [["رقم", "اسم", "سعر"], ["04465", "=1+1", "85.5"], ["", " مسافة "], ["<a&\"b\">", "سطر\nثان", "0"], ["_x0041_", "😀", "1e+21"]]);
  assert.doesNotMatch(new TextDecoder("latin1").decode(file), /<f>/);
});

test("other programs: inline texts, rich texts, prefixes, cells without a place, numbers as Excel stores them", async () => {
  assert.deepEqual(await readXlsx(await book(
    '<row><c t="inlineStr"><is><t>أ</t></is></c><c/><c t="str"><f>A1</f><v>ب</v></c></row>'
    + '<row r="3"><c r="B3"><v>0.30000000000000004</v></c><c r="C3" t="b"><v>1</v></c><c r="D3"><v>1.5E3</v></c><c r="E3" t="s"><v>0</v></c></row>',
    { "xl/sharedStrings.xml": "<sst><si><r><t>فح</t></r><r><t xml:space=\"preserve\">مات </t></r><rPh sb=\"0\"><t>x</t></rPh></si></sst>" },
  )), [["أ", "", "ب"], [], ["", "0.3", "TRUE", "1500", "فحمات "]]);
  const prefixed = await book("", { "xl/worksheets/first.xml": '<x:worksheet><x:sheetData><x:row r="1"><x:c r="A1"><x:v>٥</x:v></x:c></x:row></x:sheetData></x:worksheet>' });
  assert.deepEqual(await readXlsx(prefixed), [["٥"]]);
});

test("a hidden first sheet is passed over", async () => {
  const file = await book("", {
    "xl/workbook.xml": '<workbook><sheets><sheet name="h" state="hidden" r:id="rId7"/><sheet name="v" r:id="rId8"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Target="/xl/worksheets/two.xml" Id="rId8"/><Relationship Id="rId7" Target="worksheets/first.xml"/></Relationships>',
    "xl/worksheets/two.xml": '<worksheet><sheetData><row r="1"><c r="A1"><v>2</v></c></row></sheetData></worksheet>',
  });
  assert.deepEqual(await readXlsx(file), [["2"]]);
});

test("a file that cannot be read says what to do", async () => {
  await assert.rejects(readXlsx(fixture("old.xls")), says(/xlsx/));
  await assert.rejects(readXlsx(fixture("protected.xlsx")), says(/كلمة مرور/));
  await assert.rejects(readXlsx(buffer(bytes("not a zip at all"))), says(/Excel/));
  await assert.rejects(readXlsx(buffer(await zip({ "word/document.xml": bytes("<a/>") }))), says(/Excel/));
  const good = new Uint8Array(fixture("excel2007.xlsx"));
  await assert.rejects(readXlsx(buffer(good.slice(0, 5000))), says(/./));
  const spoilt = good.slice();
  for (let i = 100; i < 9000; i += 7) spoilt[i] ^= 0xff;
  await assert.rejects(readXlsx(buffer(spoilt)), says(/./));
  await assert.rejects(readXlsx(new ArrayBuffer(0)), says(/./));
});

test("a small file that unpacks to more than 50 MB is stopped", async () => {
  const bomb = await book("", { "xl/sharedStrings.xml": `<sst>${" ".repeat(60_000_000)}</sst>` });
  assert.ok(bomb.byteLength < LIMITS.fileBytes);
  await assert.rejects(readXlsx(bomb), says(/كبير/));
});

test("too many rows or columns are refused, and a far empty cell is not", async () => {
  await assert.rejects(readXlsx(await book('<row r="1"><c r="GR1"><v>1</v></c></row>')), says(/40/));
  await assert.rejects(readXlsx(await book('<row r="1048576"><c r="A1048576"><v>1</v></c></row>')), says(/5000/));
  assert.deepEqual(await readXlsx(await book('<row r="1"><c r="A1"><v>1</v></c><c r="XFD1" s="3"/></row><row r="1048576"/>')), [["1"]]);
});
