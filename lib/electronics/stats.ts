/** The figures of one seller, as the server counted them. The app does the same sums. */
import { STATS_FIELDS, type Doc } from "./core";

export type Counters = Record<string, number>;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : 0);
const map = (v: unknown): Doc => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Doc) : {});

export const countersOf = (raw: unknown): Counters => Object.fromEntries(STATS_FIELDS.map((f) => [f, num(map(raw)[f])]));
/** Every way a buyer reached the seller. */
export const contactsOf = (c: Counters) => c.phones + c.whatsapps + c.chats;
export const viewsOf = (c: Counters) => c.views + c.storeViews;

export const STATS_DAYS = 30;
/** Ids of the last days, oldest first. The server counts by the clock of Tripoli, two hours ahead of UTC all year. */
export function statsDays(now: number): string[] {
  const today = now + 2 * 3_600_000;
  return Array.from({ length: STATS_DAYS }, (_, i) => new Date(today - (STATS_DAYS - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}

export interface Stats {
  total: Counters;
  /** Oldest first; a day without events is there with zeros. */
  days: { day: string; counters: Counters }[];
  /** Events in each hour of the day, over `days`. */
  hours: number[];
}
export function statsOf(total: unknown, stored: Record<string, unknown>, now: number): Stats {
  const hours = Array<number>(24).fill(0);
  const days = statsDays(now).map((day) => {
    for (const [h, n] of Object.entries(map(map(stored[day]).hours))) {
      if (/^[0-9]{1,2}$/.test(h) && Number(h) < 24) hours[Number(h)] += num(n);
    }
    return { day, counters: countersOf(stored[day]) };
  });
  return { total: countersOf(total), days, hours };
}
export const isEmptyStats = (s: Stats) => Object.values(s.total).every((n) => n === 0);
/** The busiest hour; null while there is too little to say so. */
export const peakOf = (hours: readonly number[]) =>
  hours.reduce((a, b) => a + b, 0) < 10 ? null : hours.indexOf(Math.max(...hours));
