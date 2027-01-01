/** Text tables. Excel with Arabic Windows writes them in windows-1256 with «;», Google Sheets in UTF-8 with «,». */
import { NOT_A_TABLE, SheetError, Table } from "./table";

function textOf(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b.includes(0)) throw new SheetError(NOT_A_TABLE);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("windows-1256").decode(b);
  }
}

/** The one the first line has most of, outside quotes. */
function separatorOf(s: string): string {
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 };
  let quoted = false;
  for (const c of s) {
    if (c === '"') quoted = !quoted;
    else if (!quoted && c === "\n" && Object.values(counts).some(Boolean)) break;
    else if (!quoted && c in counts) counts[c]++;
  }
  return Object.entries(counts).reduce((best, x) => (x[1] > best[1] ? x : best))[0];
}

export function readCsv(data: ArrayBuffer): string[][] {
  const s = textOf(new Uint8Array(data)).replace(/\r\n?/g, "\n"), table = new Table();
  const said = /^sep=(.)\n/.exec(s), separator = said?.[1] ?? separatorOf(s);
  let row = said ? 1 : 0, column = 0, now = "", quoted = false;
  const end = () => (table.put(row, column++, now.trim()), (now = ""));
  for (let i = said?.[0].length ?? 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') now += c;
      else if (s[i + 1] === '"') now += s[i++];
      else quoted = false;
    } else if (c === '"' && !now.trim()) quoted = true;
    else if (c === separator) end();
    else if (c === "\n") { end(); row++; column = 0; }
    else now += c;
  }
  end();
  return table.rows;
}
