/** What every kind of stock file shares: its limits, and errors the shop can read. */
import { LIMITS } from "./core";

export class SheetError extends Error {
  name = "SheetError";
}
export const NOT_A_TABLE = "هذا ليس ملف Excel. اختر ملفاً ينتهي بـ xlsx أو csv.";
/** Lines above the titles, as the server accepts row numbers. */
const LINES = LIMITS.fileRows + 50;

/** Cells at their places, from 0. Empty ones are not kept, so a coloured empty column is not a column. */
export class Table {
  readonly rows: string[][] = [];
  put(row: number, column: number, value: string) {
    if (!value.trim()) return;
    if (column >= LIMITS.fileColumns) throw new SheetError(`في الملف أكثر من ${LIMITS.fileColumns} عموداً. احذف الأعمدة الزائدة أو انسخ قطعك إلى النموذج.`);
    if (row >= LINES) throw new SheetError(`الملف أطول من ${LIMITS.fileRows} صف. قسّمه إلى ملفين.`);
    while (this.rows.length <= row) this.rows.push([]);
    const r = this.rows[row];
    while (r.length < column) r.push("");
    r[column] = value;
  }
}
