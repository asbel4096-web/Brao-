/**
 * Excel files, without a library: only the texts and numbers of the first sheet are read, and nothing in the file is run.
 * The browser unpacks them itself (DecompressionStream), and it stops when a small file unpacks to too much.
 */
import { NOT_A_TABLE, SheetError, Table } from "./table";

const UNPACKED_MAX = 50 * 1024 * 1024;
const BROKEN = "الملف تالف أو غير مكتمل. افتحه في Excel واحفظه من جديد ثم اختره.";
const TOO_BIG = "محتوى الملف كبير جداً. انسخ قطعك إلى النموذج ثم ارفعه.";

/* ------------------------------ the zip around it ------------------------------ */
/** gzip is the same packing with a head and a tail; older browsers know it and not the bare one. */
const GZIP_HEAD = [0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 3];
interface Entry { packed: boolean; size: number; crc: number; data: Uint8Array }

function entriesOf(b: Uint8Array): Map<string, Entry> {
  const v = new DataView(b.buffer, b.byteOffset, b.length), names = new TextDecoder(), all = new Map<string, Entry>();
  let end = b.length - 22;
  for (const last = Math.max(0, end - 65535); end >= last && v.getUint32(end, true) !== 0x06054b50; end--);
  if (end < 0 || v.getUint32(end, true) !== 0x06054b50) throw new SheetError(BROKEN);
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new SheetError(BROKEN);
    if (v.getUint16(at + 8, true) & 1) throw new SheetError(PROTECTED);
    const method = v.getUint16(at + 10, true), crc = v.getUint32(at + 16, true), length = v.getUint32(at + 20, true), size = v.getUint32(at + 24, true);
    const name = v.getUint16(at + 28, true), local = v.getUint32(at + 42, true);
    if (method !== 0 && method !== 8) throw new SheetError(BROKEN);
    const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    all.set(names.decode(b.subarray(at + 46, at + 46 + name)).replace(/^\//, ""), { packed: method === 8, size, crc, data: b.subarray(from, from + length) });
    at += 46 + name + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return all;
}

async function unpack(e: Entry, left: { bytes: number }): Promise<string> {
  const text = new TextDecoder();
  if (!e.packed) {
    if ((left.bytes -= e.data.length) < 0) throw new SheetError(TOO_BIG);
    return text.decode(e.data);
  }
  const tail = new DataView(new ArrayBuffer(8));
  tail.setUint32(0, e.crc, true);
  tail.setUint32(4, e.size, true);
  const reader = new Blob([new Uint8Array(GZIP_HEAD), e.data as BlobPart, tail.buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  let out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out + text.decode();
    if ((left.bytes -= value.length) < 0) {
      void reader.cancel().catch(() => {});
      throw new SheetError(TOO_BIG);
    }
    out += text.decode(value, { stream: true });
  }
}

/** The files as one zip. */
export async function zip(files: Record<string, Uint8Array>): Promise<Uint8Array> {
  const parts: Uint8Array[] = [], list: Uint8Array[] = [];
  let at = 0;
  for (const [path, data] of Object.entries(files)) {
    const gz = new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    const packed = gz.subarray(10, gz.length - 8), name = new TextEncoder().encode(path), head = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x02014b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 20, true);
    head.setUint16(8, 0x800, true);
    head.setUint16(10, 8, true);
    head.setUint16(14, 0x21, true);
    head.setUint32(16, new DataView(gz.buffer, gz.length - 8).getUint32(0, true), true);
    head.setUint32(20, packed.length, true);
    head.setUint32(24, data.length, true);
    head.setUint16(28, name.length, true);
    head.setUint32(42, at, true);
    const central = new Uint8Array(head.buffer), local = new Uint8Array(30);
    local.set([0x50, 0x4b, 3, 4]);
    local.set(central.subarray(6, 32), 4);
    parts.push(local, name, packed);
    list.push(central, name);
    at += 30 + name.length + packed.length;
  }
  const end = new DataView(new ArrayBuffer(22)), count = Object.keys(files).length;
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, count, true);
  end.setUint16(10, count, true);
  end.setUint32(12, list.reduce((n, p) => n + p.length, 0), true);
  end.setUint32(16, at, true);
  return new Uint8Array(await new Blob([...parts, ...list, new Uint8Array(end.buffer)] as BlobPart[]).arrayBuffer());
}

/* ------------------------------ reading ------------------------------ */
const PROTECTED = "الملف محمي بكلمة مرور. أزلها في Excel ثم اختره من جديد.";
const NAMED: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const plain = (s: string) => s
  .replace(/\r\n?/g, "\n")
  .replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex, dec, name) => {
    const code = hex ? parseInt(hex, 16) : dec ? Number(dec) : 0;
    return code ? (code <= 0x10ffff ? String.fromCodePoint(code) : "") : NAMED[name] ?? all;
  })
  // Excel writes characters XML has no place for as _x000D_.
  .replace(/_x([0-9a-f]{4})_/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
const attribute = (attributes: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)(?:\\w+:)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attributes);
  return m ? plain(m[1] ?? m[2]) : null;
};

/** Every tag and text of an XML file in order, in one pass. Names come without their prefix. */
function scan(xml: string, on: { open?: (name: string, attributes: string) => void; close?: (name: string) => void; text?: (s: string) => void }) {
  const tags = /<(\/?)(?:[\w.-]+:)?([\w.-]+)([^>]*)>|([^<]+)/g;
  for (let m = tags.exec(xml); m; m = tags.exec(xml)) {
    if (m[4] !== undefined) on.text?.(m[4]);
    else if (m[1]) on.close?.(m[2]);
    else {
      on.open?.(m[2], m[3]);
      if (m[3].endsWith("/")) on.close?.(m[2]);
    }
  }
}

function sharedOf(xml: string): string[] {
  const all: string[] = [];
  let now = "", reading = false, aside = false;
  scan(xml, {
    open: (n) => { if (n === "si") now = ""; else if (n === "t") reading = true; else if (n === "rPh") aside = true; },
    text: (s) => { if (reading && !aside) now += s; },
    close: (n) => { if (n === "si") all.push(plain(now)); else if (n === "t") reading = false; else if (n === "rPh") aside = false; },
  });
  return all;
}

/** Which cell styles show a date: «10-12» typed for a part number is stored as a day. */
function dateStyles(xml: string): Set<number> {
  const formats = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]), dates = new Set<number>();
  let inside = false, n = 0;
  scan(xml, {
    open: (name, a) => {
      if (name === "numFmt" && /[dmyhs]/i.test((attribute(a, "formatCode") ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\.|General/gi, ""))) formats.add(Number(attribute(a, "numFmtId")));
      else if (name === "cellXfs") inside = true;
      else if (name === "xf" && inside && formats.has(Number(attribute(a, "numFmtId") ?? 0))) dates.add(n++);
      else if (name === "xf" && inside) n++;
    },
    close: (name) => { if (name === "cellXfs") inside = false; },
  });
  return dates;
}

const columnOf = (letters: string) => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

function cellsOf(xml: string, shared: string[], dates: Set<number>): string[][] {
  const table = new Table();
  let row = -1, column = -1, type = "", date = false, value = "", inline = "", at = "", aside = false;
  scan(xml, {
    open: (n, a) => {
      if (n === "row") {
        const r = Number(attribute(a, "r"));
        row = r > 0 ? r - 1 : row + 1;
        column = -1;
      } else if (n === "c") {
        const letters = /^([A-Z]{1,3})\d+$/.exec(attribute(a, "r") ?? "");
        column = letters ? columnOf(letters[1]) : column + 1;
        type = attribute(a, "t") ?? "n";
        date = dates.has(Number(attribute(a, "s") ?? 0));
        value = inline = "";
      } else if (n === "v" || n === "t") at = n;
      else if (n === "rPh") aside = true;
    },
    text: (s) => { if (at === "v") value += s; else if (at === "t" && !aside) inline += s; },
    close: (n) => {
      if (n === "v" || n === "t") at = "";
      else if (n === "rPh") aside = false;
      else if (n === "c") table.put(row, column, cell());
    },
  });
  function cell(): string {
    if (type === "inlineStr") return plain(inline);
    if (type === "s") return shared[Number(value)] ?? "";
    if (type === "b") return value.trim() === "1" ? "TRUE" : "FALSE";
    if (type !== "n") return plain(value);
    const s = plain(value).trim(), n = Number(s);
    if (!s || !Number.isFinite(n)) return s;
    // 0.1 + 0.2 is kept as 0.30000000000000004, and shown as 0.3.
    return date ? "#DATE" : String(Number(n.toPrecision(15)));
  }
  return table.rows;
}

/** The first visible sheet: stored values, a cell Excel made into a date as «#DATE». */
export async function readXlsx(data: ArrayBuffer): Promise<string[][]> {
  const b = new Uint8Array(data);
  if (b[0] === 0xd0 && b[1] === 0xcf) {
    // Both the files before 2007 and the protected ones are kept this way; the second names its content.
    const sign = [..."EncryptedPackage"].flatMap((c) => [c.charCodeAt(0), 0]);
    const locked = b.some((x, i) => x === sign[0] && sign.every((s, k) => b[i + k] === s));
    throw new SheetError(locked ? PROTECTED : "هذا ملف Excel قديم (xls). افتحه في Excel ثم احفظه بنوع xlsx.");
  }
  if (!(b[0] === 0x50 && b[1] === 0x4b)) throw new SheetError(b.length ? NOT_A_TABLE : "الملف فارغ");
  if (typeof DecompressionStream === "undefined") throw new SheetError("متصفحك قديم ولا يقرأ ملفات Excel. حدّثه أو احفظ الملف بنوع csv.");
  try {
    const files = entriesOf(b), left = { bytes: UNPACKED_MAX };
    const read = async (path: string) => { const e = files.get(path); return e ? unpack(e, left) : ""; };
    const workbook = await read("xl/workbook.xml");
    if (!workbook) throw new SheetError(NOT_A_TABLE);
    const sheets: { id: string | null; hidden: boolean }[] = [], targets = new Map<string | null, string>();
    scan(workbook, { open: (n, a) => { if (n === "sheet") sheets.push({ id: attribute(a, "id"), hidden: /hidden/i.test(attribute(a, "state") ?? "") }); } });
    scan(await read("xl/_rels/workbook.xml.rels"), { open: (n, a) => { if (n === "Relationship") targets.set(attribute(a, "Id"), attribute(a, "Target") ?? ""); } });
    const target = targets.get((sheets.find((s) => !s.hidden) ?? sheets[0])?.id ?? null) ?? "worksheets/sheet1.xml";
    const sheet = await read(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
    if (!sheet) throw new SheetError(BROKEN);
    return cellsOf(sheet, sharedOf(await read("xl/sharedStrings.xml")), dateStyles(await read("xl/styles.xml")));
  } catch (e) {
    throw e instanceof SheetError ? e : new SheetError(BROKEN);
  }
}

/* ------------------------------ writing ------------------------------ */
export interface Sheet {
  name: string;
  /** The first row is the titles. */
  rows: (string | number | null)[][];
  widths?: number[];
  /** Columns to type numbers in. The others take what is typed as text: Excel would make a date of «10-12» and drop the zero of «04465». */
  numbers?: number[];
}
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", PKG = "http://schemas.openxmlformats.org/package/2006";
const escape = (s: string) => s
  .replace(/_(?=x[0-9a-f]{4}_)/gi, "_x005F_")
  // eslint-disable-next-line no-control-regex -- XML has no place for these
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const letters = (n: number): string => (n >= 26 ? letters(Math.floor(n / 26) - 1) : "") + String.fromCharCode(65 + (n % 26));

function sheetXml(s: Sheet): string {
  const columns = Math.max(1, ...s.rows.map((r) => r.length));
  const cols = Array.from({ length: columns }, (_, i) =>
    `<col min="${i + 1}" max="${i + 1}" width="${s.widths?.[i] ?? 16}" customWidth="1"${s.numbers?.includes(i) ? "" : ' style="2"'}/>`).join("");
  const rows = s.rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => {
    const at = `r="${letters(x)}${y + 1}"`;
    if (v === null || v === "") return "";
    return typeof v === "number" ? `<c ${at}><v>${v}</v></c>` : `<c ${at} s="${y ? 2 : 1}" t="inlineStr"><is><t xml:space="preserve">${escape(v)}</t></is></c>`;
  }).join("")}</row>`).join("");
  return `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`;
}

/** Texts stay texts: «=1+1» is not a formula. */
export function writeXlsx(sheets: Sheet[]): Promise<Uint8Array> {
  const part = (name: string, type: string) => `<Override PartName="/xl/${name}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`;
  const files: Record<string, string> = {
    "[Content_Types].xml": `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
      + `${part("workbook", "sheet.main")}${part("styles", "styles")}${sheets.map((_, i) => part(`worksheets/sheet${i + 1}`, "worksheet")).join("")}</Types>`,
    "_rels/.rels": `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${escape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${HEAD}<Relationships xmlns="${PKG}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}`
      + `<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts>`
      + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      + '<xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)])),
  };
  return zip(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, new TextEncoder().encode(v)])));
}
