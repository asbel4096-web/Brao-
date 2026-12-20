/**
 * F03 — zero-result search analytics (pure; node:test in tests/search-insights).
 *
 * Builds on the existing /api/search-log → searchLogs and /api/admin/search-insights (website +
 * app admin). F03 adds: the app logs too; country, category, source and a short filter summary are
 * recorded; Arabic spellings of the same word group together; logs carry expiresAt (180 days, for a
 * Firestore TTL policy); the admin report has a date window and country/category filters.
 *
 * Privacy (default chosen 2026-12-21): anonymous — no user id and no network address is stored; the
 * per-address dedupe key is a one-way hash that itself expires after 2 hours.
 */

export const LOG_RETENTION_DAYS = 180;
export const DEDUPE_TTL_MS = 2 * 3_600_000;
export const WINDOWS_DAYS = [7, 30, 90] as const;
export const DEFAULT_WINDOW_DAYS = 30;
export const MAX_SCAN = 5000;
export const SOURCES = ["web", "app"] as const;
export type Source = (typeof SOURCES)[number];
export const COUNTRY_CODES = ["LY", "TN", "DZ", "EG", "MA", "SA", "AE", "KW", "QA", "BH", "OM", "IQ", "JO"];
/** Filter keys kept in a log (short strings only). */
export const FILTER_KEYS = [
  "brand", "model", "fuel", "transmission", "minPrice", "maxPrice", "minYear", "maxYear", "subcategory", "condition",
] as const;

/**
 * Groups spellings of the same search: case, spaces, Arabic diacritics and tatweel,
 * أ/إ/آ/ٱ → ا, ى → ي, ة → ه, ؤ → و, ئ → ي, Arabic-Indic digits → 0-9.
 */
export function normalizeQuery(raw: string): string {
  return String(raw ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^\p{L}\p{N}\s.+-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const short = (v: unknown, max: number): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().slice(0, max);
  return s ? s : null;
};

export interface LogEntry {
  query: string;
  queryRaw: string;
  city: string | null;
  category: string | null;
  countryCode: string;
  source: Source;
  filters: Record<string, string>;
  resultCount: 0;
  zero: true;
}

/** Validates a POST body. null = ignore silently (too short/long, results > 0, junk). */
export function parseLogBody(body: unknown): LogEntry | null {
  const b = (body ?? {}) as Record<string, unknown>;
  const raw = String(b.query ?? "").trim();
  if (raw.length < 2 || raw.length > 80) return null;
  if (Number(b.resultCount ?? 0) !== 0) return null; // zero-result searches only
  const query = normalizeQuery(raw);
  if (query.length < 2) return null;
  const cc = String(b.countryCode ?? "LY").toUpperCase();
  const filters: Record<string, string> = {};
  const rawFilters = (b.filters && typeof b.filters === "object" ? b.filters : {}) as Record<string, unknown>;
  for (const k of FILTER_KEYS) {
    const v = short(rawFilters[k], 40);
    if (v) filters[k] = v;
  }
  return {
    query,
    queryRaw: raw.slice(0, 80),
    city: short(b.city, 40),
    category: short(b.category, 40),
    countryCode: COUNTRY_CODES.includes(cc) ? cc : "LY",
    source: b.source === "app" ? "app" : "web",
    filters,
    resultCount: 0,
    zero: true,
  };
}

export function parseWindow(v: unknown): number {
  const n = Number(v);
  return (WINDOWS_DAYS as readonly number[]).includes(n) ? n : DEFAULT_WINDOW_DAYS;
}

export interface StoredLog {
  query?: string;
  queryRaw?: string;
  city?: string | null;
  category?: string | null;
  countryCode?: string | null;
  source?: string | null;
  zero?: boolean;
  filters?: Record<string, unknown> | null;
  atMs: number;
}

export interface InsightItem {
  query: string;
  count: number;
  lastAt: number;
  firstAt: number;
  cities: string[];
  categories: string[];
  countries: string[];
  app: number;
  web: number;
}

export interface Insights {
  items: InsightItem[];
  totalZeroSearches: number;
  uniqueQueries: number;
  bySource: { app: number; web: number };
  daily: { day: string; count: number }[];
  /** F03: demand across all searches in the window (cities, categories, brands from the filters). */
  topCities: { name: string; count: number }[];
  topCategories: { name: string; count: number }[];
  topBrands: { name: string; count: number }[];
  windowDays: number;
  truncated: boolean;
}

const top = (m: Map<string, number>, n: number) =>
  [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
const ranked = (m: Map<string, number>, n: number) =>
  [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));
const bump = (m: Map<string, number>, k: string | null | undefined) => {
  if (k) m.set(k, (m.get(k) ?? 0) + 1);
};
const dayOf = (ms: number) => new Date(ms + 2 * 3_600_000).toISOString().slice(0, 10); // Africa/Tripoli (UTC+2)

/** Groups zero-result logs. Old logs without country are Libya's; without source, the website's. */
export function aggregate(
  logs: StoredLog[],
  opts: { windowDays: number; nowMs: number; country?: string | null; category?: string | null; truncated?: boolean; limit?: number },
): Insights {
  const since = opts.nowMs - opts.windowDays * 86_400_000;
  const groups = new Map<string, {
    raws: Map<string, number>; count: number; lastAt: number; firstAt: number;
    cities: Map<string, number>; categories: Map<string, number>; countries: Map<string, number>; app: number; web: number;
  }>();
  const daily = new Map<string, number>();
  const allCities = new Map<string, number>();
  const allCategories = new Map<string, number>();
  const allBrands = new Map<string, number>();
  const bySource = { app: 0, web: 0 };
  let total = 0;
  for (const l of logs) {
    if (l.zero === false || l.atMs < since) continue;
    const country = l.countryCode || "LY";
    if (opts.country && country !== opts.country) continue;
    if (opts.category && l.category !== opts.category) continue;
    const key = normalizeQuery(l.query || l.queryRaw || "");
    if (!key) continue;
    total++;
    const src: Source = l.source === "app" ? "app" : "web";
    bySource[src]++;
    bump(daily, dayOf(l.atMs));
    bump(allCities, l.city);
    bump(allCategories, l.category);
    const brand = l.filters && typeof l.filters.brand === "string" ? l.filters.brand.trim().toLowerCase() : null;
    bump(allBrands, brand);
    let g = groups.get(key);
    if (!g) {
      g = { raws: new Map(), count: 0, lastAt: 0, firstAt: Infinity, cities: new Map(), categories: new Map(), countries: new Map(), app: 0, web: 0 };
      groups.set(key, g);
    }
    g.count++;
    g.lastAt = Math.max(g.lastAt, l.atMs);
    g.firstAt = Math.min(g.firstAt, l.atMs);
    bump(g.raws, l.queryRaw || l.query);
    bump(g.cities, l.city);
    bump(g.categories, l.category);
    bump(g.countries, country);
    g[src]++;
  }
  const items = [...groups.values()]
    .map((g) => ({
      query: top(g.raws, 1)[0] ?? "",
      count: g.count,
      lastAt: g.lastAt,
      firstAt: g.firstAt === Infinity ? g.lastAt : g.firstAt,
      cities: top(g.cities, 3),
      categories: top(g.categories, 3),
      countries: top(g.countries, 3),
      app: g.app,
      web: g.web,
    }))
    .sort((a, b) => b.count - a.count || b.lastAt - a.lastAt)
    .slice(0, opts.limit ?? 100);
  return {
    items,
    totalZeroSearches: total,
    uniqueQueries: groups.size,
    bySource,
    daily: [...daily.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, count]) => ({ day, count })),
    topCities: ranked(allCities, 10),
    topCategories: ranked(allCategories, 10),
    topBrands: ranked(allBrands, 10),
    windowDays: opts.windowDays,
    truncated: !!opts.truncated,
  };
}

/** F03: CSV (Excel opens it; the BOM keeps Arabic readable). One row per search phrase. */
export function toCsv(items: InsightItem[]): string {
  const esc = (v: unknown) => {
    const t = String(v ?? "");
    const safe = /^[=+\-@]/.test(t) ? "'" + t : t; // never a spreadsheet formula
    return /[",\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
  };
  const iso = (ms: number) => (ms ? new Date(ms).toISOString().slice(0, 10) : "");
  const head = ["query", "count", "app", "web", "cities", "categories", "countries", "first_seen", "last_seen"];
  const rows = items.map((i) =>
    [i.query, i.count, i.app, i.web, i.cities.join(" | "), i.categories.join(" | "), i.countries.join(" | "), iso(i.firstAt), iso(i.lastAt)]
      .map(esc)
      .join(","),
  );
  return "\uFEFF" + [head.join(","), ...rows].join("\r\n") + "\r\n";
}
