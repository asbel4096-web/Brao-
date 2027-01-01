/**
 * The stock of a shop as a file: titles, mistakes that are seen without the server, and sending the rows. The server reads each row
 * again and applies it once for a file (functions/src/partsStores/import.ts), so starting again after a cut repeats nothing.
 */
import { CATEGORIES, CONDITIONS, LIMITS, ORIGINALITY, type PartsItem, type PartsPrivate } from "./core";
import { readCsv } from "./csv";
import { formatCars, latinDigits, normalize } from "./fit";
import { SheetError } from "./table";
import { readXlsx, type Sheet } from "./xlsx";

/** The same as `partsStores.sheet` in the contract. */
export const COLUMNS = [
  { id: "id", title: "معرّف براتشو" }, { id: "sku", title: "رمز المحل" }, { id: "name", title: "اسم القطعة" }, { id: "category", title: "القسم" },
  { id: "condition", title: "الحالة" }, { id: "originality", title: "الأصالة" }, { id: "partNumber", title: "رقم القطعة" }, { id: "maker", title: "الشركة المصنّعة" },
  { id: "cars", title: "السيارات المتوافقة" }, { id: "price", title: "السعر" }, { id: "quantity", title: "الكمية" }, { id: "shelf", title: "مكان الرف" },
  { id: "description", title: "الوصف" }, { id: "stockVersion", title: "نسخة الكمية" },
];
const TITLES: Record<string, string> = Object.fromEntries(COLUMNS.map((c) => [c.id, c.title]));
export const titleOf = (column: string) => TITLES[column] ?? "الصف";
const WIDTHS: Record<string, number> = { id: 38, name: 34, cars: 46, description: 40 };
const NUMBERS = ["price", "quantity", "stockVersion"];
const NEEDED = ["name", "category", "condition", "quantity"];

/** `row`: its number in the file, as Excel shows it. */
export interface Row { row: number; cells: Record<string, string> }
export interface CellError { column: string; message: string }
export interface Answer { row: number; kind: string; itemId?: string; stockKept?: boolean; quantity?: number; errors?: CellError[]; warnings?: string[] }

/* ------------------------------ reading ------------------------------ */
export async function readTable(data: ArrayBuffer): Promise<string[][]> {
  if (data.byteLength > LIMITS.fileBytes) throw new SheetError("الملف أكبر من 5 ميغابايت. قسّمه إلى ملفين.");
  const b = new Uint8Array(data);
  return (b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf) || !b.length ? readXlsx(data) : readCsv(data);
}
/** The name the server knows the file by. */
export const fileId = async (data: ArrayBuffer): Promise<string> =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map((x) => x.toString(16).padStart(2, "0")).join("");

const KNOWN = new Map([
  ...COLUMNS.flatMap((c) => [[normalize(c.title), c.id], [normalize(c.id), c.id]]),
] as [string, string][]);
/** Titles shops use. A column with the title of the template comes before them. */
const ALSO = new Map(Object.entries({
  "الاسم": "name", "القطعة": "name", "الصنف": "name", "اسم الصنف": "name", "البيان": "name", "العدد": "quantity", "المخزون": "quantity", "الكمية المتوفرة": "quantity", qty: "quantity",
  "سعر البيع": "price", "سعر القطعة": "price", "الثمن": "price", "السيارات": "cars", "السيارة": "cars", "الرف": "shelf", "الرمز": "sku", "رقم القطعة الأصلي": "partNumber", "part number": "partNumber", oem: "partNumber",
  "الشركة": "maker", "المصنع": "maker", "الملاحظات": "description",
}).map(([t, id]) => [normalize(t), id] as const));
const EXAMPLE = "مثال:";

const columnsOf = (titles: string[]): (string | null)[] => {
  const exact = titles.map((t) => KNOWN.get(normalize(t)) ?? null);
  return titles.map((t, i) => {
    const also = ALSO.get(normalize(t));
    return exact[i] ?? (also && !exact.includes(also) ? also : null);
  });
};
const headOf = (table: string[][]) => table.slice(0, 10).findIndex((r) => columnsOf(r).filter(Boolean).length > 1);
/** The titles of the columns that are not read, so a price under another title is not lost in silence. */
export function unreadTitles(table: string[][]): string[] {
  const titles = table[headOf(table)] ?? [], columns = columnsOf(titles);
  return titles.flatMap((t, i) => (t?.trim() && !columns[i] ? [t.trim()] : []));
}

export function toRows(table: string[][]): Row[] {
  const head = headOf(table);
  if (head < 0) throw new SheetError("لم نجد عناوين الأعمدة. نزّل النموذج وانسخ قطعك إليه.");
  const columns = columnsOf(table[head]), has = (id: string) => columns.includes(id);
  const twice = columns.find((id, i) => id && columns.indexOf(id) !== i);
  if (twice) throw new SheetError(`عمود «${titleOf(twice)}» مكرر في الملف. احذف أحدهما.`);
  const missing = has("id") || has("sku") ? [] : NEEDED.filter((id) => !has(id));
  if (missing.length) throw new SheetError(`ينقص الملف: ${missing.map(titleOf).join("، ")}. أضف العمود أو استعمل النموذج.`);
  const rows = table.flatMap((r, i): Row[] => {
    if (i <= head) return [];
    const cells = Object.fromEntries(columns.flatMap((id, c) => (id && r[c]?.trim() ? [[id, r[c].trim()]] : [])));
    return Object.keys(cells).length && !cells.name?.startsWith(EXAMPLE) ? [{ row: i + 1, cells }] : [];
  });
  if (!rows.length) throw new SheetError("لا توجد قطع في الملف");
  if (rows.length > LIMITS.fileRows) throw new SheetError(`في الملف أكثر من ${LIMITS.fileRows} قطعة. قسّمه إلى ملفين.`);
  return rows;
}

/* ------------------------------ mistakes seen here ------------------------------ */
const numberKey = (v: string) => latinDigits(v).toUpperCase().replace(/[^\p{L}\p{N}]/gu, "");
/** By row. The server sees 100 rows at a time, so what is repeated anywhere in the file is found here. */
export function checkRows(rows: Row[]): Map<number, CellError[]> {
  const wrong = new Map<number, CellError[]>(), seen = new Map<string, Row[]>();
  for (const r of rows) {
    const errors: CellError[] = [], { id, sku, partNumber, condition, maker } = r.cells;
    for (const [column, v] of Object.entries(r.cells)) {
      if (v === "#DATE") errors.push({ column, message: "حوّل Excel هذه الخانة إلى تاريخ. اجعل تنسيقها نصاً واكتبها من جديد" });
      else if (v.length > (column === "cars" ? 6000 : 1000)) errors.push({ column, message: "النص أطول من المسموح" });
    }
    const repeated = (column: string, key: string, same: (o: Row) => boolean = () => true) => {
      const others = seen.get(key) ?? [], first = others.find(same);
      if (first) errors.push({ column, message: `مكرر: القطعة نفسها في الصف ${first.row}` });
      seen.set(key, [...others, r]);
    };
    if (id) repeated("id", `id ${id}`);
    if (sku) repeated("sku", `sku ${sku.toUpperCase()}`);
    // Two codes of the shop are two parts, also with one number.
    if (partNumber && condition && numberKey(partNumber)) {
      repeated("partNumber", `key ${numberKey(partNumber)}|${normalize(condition)}|${normalize(maker ?? "")}`, (o) => !(id && o.cells.id) && !(sku && o.cells.sku));
    }
    if (errors.length) wrong.set(r.row, errors);
  }
  return wrong;
}

/* ------------------------------ sending ------------------------------ */
export interface Batch { importId: string; rows: Row[]; mode: "check" | "save"; stock: "keep" | "file" }
export interface Progress { done: number; total: number }
/** `error`: why it stopped before the end. What was answered is done; starting again does the rest. */
export interface Summary { answers: Answer[]; error: unknown }
const TRIES = 4, BATCH_CHARS = 400_000;

function batches(rows: Row[]): Row[][] {
  const all: Row[][] = [];
  let size = 0;
  for (const r of rows) {
    const n = JSON.stringify(r).length, last = all[all.length - 1];
    if (last && last.length < LIMITS.importRows && size + n < BATCH_CHARS) { last.push(r); size += n; }
    else { all.push([r]); size = n; }
  }
  return all;
}

/** One call at a time; a failed one is sent three times more, unless it is `final`. */
export async function runImport(
  rows: Row[], call: (b: Batch) => Promise<{ rows: Answer[] }>, on: (p: Progress) => void,
  o: Omit<Batch, "rows"> & { final?: (e: unknown) => boolean; stopped?: () => boolean; pause?: (ms: number) => Promise<void> },
): Promise<Summary> {
  const answers: Answer[] = [], pause = o.pause ?? ((ms) => new Promise((done) => setTimeout(done, ms)));
  let done = 0;
  on({ done, total: rows.length });
  for (const batch of batches(rows)) {
    for (let n = 1; ; n++) {
      if (o.stopped?.()) return { answers, error: null };
      try {
        answers.push(...(await call({ importId: o.importId, rows: batch, mode: o.mode, stock: o.stock })).rows);
        break;
      } catch (error) {
        if (n === TRIES || o.final?.(error)) return { answers, error };
        await pause(1000 * 2 ** n);
      }
    }
    on({ done: (done += batch.length), total: rows.length });
  }
  return { answers, error: null };
}
export function countsOf(answers: Answer[]) {
  const n = { create: 0, update: 0, same: 0, done: 0, error: 0, stockKept: 0 };
  for (const a of answers) {
    if (a.kind in n) n[a.kind as "create"]++;
    if (a.stockKept) n.stockKept++;
  }
  return n;
}

/* ------------------------------ files for the shop ------------------------------ */
const sheetOf = (name: string, columns: string[], rows: (string | number | null)[][]): Sheet => ({
  name, rows: [columns.map(titleOf), ...rows], widths: columns.map((c) => WIDTHS[c] ?? 16), numbers: columns.flatMap((c, i) => (NUMBERS.includes(c) ? [i] : [])),
});

/** To fill in, with two examples that are never added, and a second sheet of the accepted values. */
export function templateSheets(): [Sheet, Sheet] {
  const columns = COLUMNS.map((c) => c.id).filter((id) => id !== "id" && id !== "stockVersion");
  const lists = [CATEGORIES, CONDITIONS, ORIGINALITY].map((x) => Object.values(x));
  return [
    sheetOf("القطع", columns, [
      ["A-101", `${EXAMPLE} فحمات فرامل أمامية`, CATEGORIES.brakes, CONDITIONS.new, ORIGINALITY.original, "04465-33450", "Toyota", "تويوتا كامري 2015-2020؛ تويوتا أفالون 2013-2018", 85, 4, "رف 3", "يُتجاهل صف المثال عند الرفع"],
      [null, `${EXAMPLE} فلتر زيت`, CATEGORIES.filters_oils, CONDITIONS.new, null, null, null, "كل السيارات", null, 10, null, "السعر الفارغ يظهر «السعر عند الطلب»"],
    ]),
    {
      name: "القيم المقبولة", widths: [24, 24, 24, 60],
      rows: [
        ["القسم", "الحالة", "الأصالة", "السيارات المتوافقة"],
        ...lists[0].map((c, i) => [c, lists[1][i] ?? null, lists[2][i] ?? null, ["الماركة ثم الموديل ثم السنوات: تويوتا كامري 2015-2020", "افصل بين السيارات بفاصلة منقوطة ؛", "اكتب «كل السيارات» لما يناسب الجميع"][i] ?? null]),
      ],
    },
  ];
}
/** The whole stock, to change and upload again. `own` is null when its count could not be read: then nothing is said about it. */
export const exportTable = (all: { item: PartsItem; own: PartsPrivate | null }[]): Sheet => sheetOf("القطع", COLUMNS.map((c) => c.id), all.map(({ item: i, own }) => [
  i.id, own?.sku ?? null, i.name, CATEGORIES[i.categoryId], CONDITIONS[i.condition], i.originality && ORIGINALITY[i.originality], i.partNumber, i.maker,
  formatCars(i.cars, i.universal), i.price, own?.quantity ?? null, own?.shelf ?? null, i.description, own?.stockVersion ?? null,
]));
/** The rows that were not saved, as they were written, with why. */
export function badRowsFile(rows: Row[], errors: Map<number, CellError[]>): Sheet {
  const columns = COLUMNS.map((c) => c.id).filter((id) => rows.some((r) => r.cells[id]) || NEEDED.includes(id));
  const sheet = sheetOf("للتصحيح", columns, rows.flatMap((r) => {
    const why = errors.get(r.row);
    return why ? [[...columns.map((id) => (r.cells[id] === "#DATE" ? null : r.cells[id] ?? null)), why.map((e) => `${titleOf(e.column)}: ${e.message}`).join("؛ ")]] : [];
  }));
  sheet.rows[0].push("السبب");
  sheet.widths?.push(60);
  return sheet;
}
