/** Days of a property rented by the day, as text: YYYY-MM-DD, so they sort and compare as they are. Pure code. */

/** How far ahead the owner may mark days; the server refuses later ones. */
export const CALENDAR_DAYS_AHEAD = 365;

export const dayKey = (d: Date) =>
  `${String(d.getFullYear()).padStart(4, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Null for anything that is not a real day. */
export function parseDay(v: unknown): Date | null {
  const m = typeof v === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null;
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return dayKey(d) === v ? d : null; // 2027-02-30 would become 2 March
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** The days of a month in rows that start on Saturday; null before the first and after the last. */
export function monthDays(year: number, month: number): (string | null)[] {
  const count = new Date(year, month + 1, 0).getDate(), before = (new Date(year, month, 1).getDay() + 1) % 7;
  const out: (string | null)[] = Array(before).fill(null);
  for (let d = 1; d <= count; d++) out.push(dayKey(new Date(year, month, d)));
  while (out.length % 7) out.push(null);
  return out;
}

/** What to send after an edit: the changes only, so two people of one office do not undo each other. */
export const bookedChanges = (before: readonly string[], now: ReadonlySet<string>) => ({
  book: [...now].filter((d) => !before.includes(d)).sort(),
  free: before.filter((d) => !now.has(d)).sort(),
});
