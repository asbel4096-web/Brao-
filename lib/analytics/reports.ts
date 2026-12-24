/** تقارير لوحة التحليلات من مجاميع الأيام. بلا أي استيراد لـ Firebase كي تُختبر وحدها. */
export const MAX_DAYS = 90;
const TOP_LISTINGS = 20;
const TOP_SEARCHES = 10;
export const SERVICE_KINDS = ["mechanic", "electrician", "tire", "towing", "spare_parts", "other"] as const;

type Counts = Record<string, number>;
interface Split { search?: Record<string, Counts>; services?: Record<string, Counts> }
/** وثيقة analytics_daily/{day} كما يكتبها analyticsRollup. */
export interface DailyDoc extends Split {
  listings?: Record<string, Counts>;
  countries?: Record<string, Split & Record<string, unknown>>;
  people?: { users: number; guests: number; newUsers: number; newGuests: number };
}
export interface ListingRow {
  listingId: string; day: string;
  impressions?: number; opens?: number; uniques?: number; contacts?: number;
}
export interface ListingTotals {
  impressions: number; opens: number; uniques: number; contacts: number;
  /** تواصل ÷ مشاهدون؛ null بلا مشاهدات. */
  conversion: number | null;
}
export interface Ranked { name: string; count: number }
export interface ListingsReport {
  totals: ListingTotals;
  top: (ListingTotals & { listingId: string })[];
  brands: Ranked[];
  models: Ranked[];
  countries: string[];
}
export interface ServicesReport {
  services: { kind: (typeof SERVICE_KINDS)[number]; views: number; contacts: number }[];
  countries: string[];
}
export interface UsersReport {
  days: {
    day: string; counted: boolean; users: number; guests: number;
    newUsers: number; newGuests: number; returningUsers: number; returningGuests: number;
  }[];
}

const DAY_MS = 86_400_000;

/** أيام المدى بالترتيب، أو null إن كان غير صالح. */
export function parseRange(from: string | null, to: string | null, today: string): string[] | null {
  const at = (day: string | null) => {
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return NaN;
    const ms = Date.parse(`${day}T00:00:00Z`);
    return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === day ? ms : NaN;
  };
  const [start, end] = [at(from), at(to)];
  if (!(start <= end) || end > at(today)) return null;
  const count = (end - start) / DAY_MS + 1;
  if (count > MAX_DAYS) return null;
  return Array.from({ length: count }, (_, i) => new Date(start + i * DAY_MS).toISOString().slice(0, 10));
}

export const LISTING_FIELDS = ["impressions", "opens", "uniques", "contacts"] as const;

function totalsOf(rows: Partial<Record<(typeof LISTING_FIELDS)[number], number>>[]): ListingTotals {
  const t = { impressions: 0, opens: 0, uniques: 0, contacts: 0 };
  for (const row of rows) for (const f of LISTING_FIELDS) t[f] += row[f] ?? 0;
  return { ...t, conversion: t.uniques ? t.contacts / t.uniques : null };
}

const splits = (daily: Record<string, DailyDoc>, country: string | null): Split[] =>
  Object.values(daily).map((d) => (country ? d.countries?.[country] ?? {} : d));

function ranked(parts: Split[], field: string): Ranked[] {
  const sum: Counts = {};
  for (const p of parts) for (const [k, n] of Object.entries(p.search?.[field] ?? {})) sum[k] = (sum[k] ?? 0) + n;
  return Object.entries(sum)
    .filter(([name]) => name !== "other")
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, TOP_SEARCHES);
}

function countriesOf(daily: Record<string, DailyDoc>): string[] {
  const codes = Object.values(daily).flatMap((d) => [...Object.keys(d.listings ?? {}), ...Object.keys(d.countries ?? {})]);
  return [...new Set(codes)].sort();
}

export function listingsReport(input: { daily: Record<string, DailyDoc>; rows: ListingRow[]; country: string | null }): ListingsReport {
  const { daily, rows, country } = input;
  const byCountry = Object.values(daily).flatMap((d) =>
    Object.entries(d.listings ?? {}).filter(([code]) => !country || code === country).map(([, counts]) => counts));
  const byListing = new Map<string, ListingRow[]>();
  for (const r of rows) byListing.set(r.listingId, [...(byListing.get(r.listingId) ?? []), r]);
  const parts = splits(daily, country);
  return {
    totals: totalsOf(byCountry),
    top: [...byListing]
      .map(([listingId, days]) => ({ listingId, ...totalsOf(days) }))
      .sort((a, b) => b.uniques - a.uniques)
      .slice(0, TOP_LISTINGS),
    brands: ranked(parts, "brand"),
    models: ranked(parts, "model"),
    countries: countriesOf(daily),
  };
}

export function servicesReport({ daily, country }: { daily: Record<string, DailyDoc>; country: string | null }): ServicesReport {
  const parts = splits(daily, country);
  const sum = (kind: string, field: string) => parts.reduce((n, p) => n + (p.services?.[kind]?.[field] ?? 0), 0);
  return {
    services: SERVICE_KINDS.map((kind) => ({ kind, views: sum(kind, "views"), contacts: sum(kind, "contacts") })),
    countries: countriesOf(daily),
  };
}

export function usersReport({ daily, days }: { daily: Record<string, DailyDoc>; days: string[] }): UsersReport {
  return {
    days: days.map((day) => {
      const people = daily[day]?.people;
      const p = people ?? { users: 0, guests: 0, newUsers: 0, newGuests: 0 };
      return {
        day, counted: !!people, ...p,
        returningUsers: Math.max(0, p.users - p.newUsers),
        returningGuests: Math.max(0, p.guests - p.newGuests),
      };
    }),
  };
}
