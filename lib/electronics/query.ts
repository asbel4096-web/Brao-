/**
 * What an electronics list shows: the search text, the filters and the order.
 * The app reads the same links and gives the same answers (contract: electronics.search).
 */
import { CONDITIONS, LIMITS, SELLER_TYPES, normalizeText, parseListing, queryToken, searchTokens, type Doc, type Listing } from "./core";

export const SORTS = {
  newest: { label: "الأحدث", field: "publishedAt", descending: true },
  cheapest: { label: "الأقل سعرًا", field: "price", descending: false },
  dearest: { label: "الأعلى سعرًا", field: "price", descending: true },
  /** Featured and VIP listings that fit come first, then the newest. */
  featured: { label: "المميزة أولًا", field: "publishedAt", descending: true },
} as const;
export type Sort = keyof typeof SORTS;

export const DAYS = [1, 7, 30];
export const WARRANTY_FILTERS = ["any", "store", "agent"];
export const WARRANTY_MONTHS = [3, 6, 12, 24];
const TEXT_MAX = 60;
const SPECS_MAX = 25;

/** A listing with the words that searching looks in. */
export type Item = Listing & { searchTokens: string[] };

export interface Query {
  /** Only this seller's. The server is asked for all of them, and `matches` does the rest. */
  store?: string;
  text?: string;
  category?: string;
  /** A subcategory and specs always come with their category. */
  subcategory?: string;
  brand?: string;
  model?: string;
  city?: string;
  condition?: string;
  seller?: string;
  warranty?: string;
  months?: number;
  tradeIn: boolean;
  priceMin?: number;
  priceMax?: number;
  days?: number;
  /** Option ids with commas (any of them), `1` for yes, or a range of numbers. */
  specs: Record<string, string>;
  sort: Sort;
}
export type Params = Record<string, string>;

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const NUMBER = "[0-9]{1,9}(?:\\.[0-9]{1,2})?";
const SPEC = new RegExp(`^(?:[A-Za-z0-9_-]{1,40}(?:,[A-Za-z0-9_-]{1,40}){0,39}|${NUMBER}\\.\\.(?:${NUMBER})?|\\.\\.${NUMBER})$`);

/** The ends of a range such as `80..` or `31.5..55`; null when `value` is not one. */
export function specRange(value: string): { min: number | null; max: number | null } | null {
  const ends = value.split("..");
  const num = (s: string) => (s === "" ? null : Number(s));
  return ends.length === 2 ? { min: num(ends[0]), max: num(ends[1]) } : null;
}

/** From a link; what cannot be right is ignored. */
export function parseQuery(p: Params): Query {
  const at = (key: string) => (Object.prototype.hasOwnProperty.call(p, key) ? p[key] : "");
  const id = (key: string) => (ID.test(at(key)) ? at(key) : undefined);
  const oneOf = (key: string, all: readonly string[]) => (all.includes(at(key)) ? at(key) : undefined);
  const oneOfNumbers = (key: string, all: readonly number[]) => all.find((n) => String(n) === at(key));
  const price = (key: string) => {
    const n = /^[0-9]{1,9}$/.test(at(key)) ? Number(at(key)) : 0;
    return n > 0 ? Math.min(n, LIMITS.priceMax) : undefined;
  };
  /** Without a word to look for it would show everything as if it were found. */
  const words = (key: string) => {
    let v = at(key).replace(/\s+/g, " ").trim();
    if (v.length > TEXT_MAX) v = [...v].slice(0, TEXT_MAX).join("").trim();
    return queryToken(v) === null ? undefined : v;
  };

  const category = id("category");
  const warranty = oneOf("warranty", WARRANTY_FILTERS);
  const min = price("priceMin");
  const max = price("priceMax");
  const pricesFit = min === undefined || max === undefined || min <= max;
  const specs: Record<string, string> = {};
  if (category) {
    for (const k of Object.keys(p).filter((x) => x.startsWith("s.")).sort()) {
      if (Object.keys(specs).length === SPECS_MAX) break;
      const key = k.slice(2);
      const value = p[k];
      if (!ID.test(key) || key === "__proto__" || !SPEC.test(value)) continue;
      const range = specRange(value);
      if (range && range.min !== null && range.max !== null && range.min > range.max) continue;
      specs[key] = range ? value : [...new Set(value.split(","))].sort().join(",");
    }
  }
  const city = at("city");
  const sort = at("sort");
  return {
    store: /^[A-Za-z0-9_-]{1,128}$/.test(at("store")) ? at("store") : undefined,
    text: words("q"),
    category,
    subcategory: category ? id("subcategory") : undefined,
    brand: id("brand"),
    model: words("model"),
    city: /^[\p{L}\p{M} ()-]{2,40}$/u.test(city) ? city.trim() || undefined : undefined,
    condition: oneOf("condition", CONDITIONS),
    seller: oneOf("seller", SELLER_TYPES),
    warranty,
    months: warranty ? oneOfNumbers("months", WARRANTY_MONTHS) : undefined,
    tradeIn: at("tradeIn") === "1",
    priceMin: pricesFit ? min : undefined,
    priceMax: pricesFit ? max : undefined,
    days: oneOfNumbers("days", DAYS),
    specs,
    sort: Object.prototype.hasOwnProperty.call(SORTS, sort) ? (sort as Sort) : "newest",
  };
}

export function toParams(q: Query): Params {
  const p: Params = {};
  const put = (key: string, v: string | number | undefined) => {
    if (v !== undefined) p[key] = String(v);
  };
  put("store", q.store);
  put("q", q.text);
  put("category", q.category);
  put("subcategory", q.subcategory);
  put("brand", q.brand);
  put("model", q.model);
  put("city", q.city);
  put("condition", q.condition);
  put("seller", q.seller);
  put("warranty", q.warranty);
  put("months", q.months);
  if (q.tradeIn) p.tradeIn = "1";
  put("priceMin", q.priceMin);
  put("priceMax", q.priceMax);
  put("days", q.days);
  for (const k of Object.keys(q.specs).sort()) p[`s.${k}`] = q.specs[k];
  if (q.sort !== "newest") p.sort = q.sort;
  return p;
}

/** `changes` by link name; null takes a filter off. Another category drops the subcategory and the dynamic fields. */
export function change(q: Query, changes: Record<string, string | null | undefined>): Query {
  let p = toParams(q);
  if ("category" in changes && (changes.category ?? undefined) !== q.category) {
    p = Object.fromEntries(Object.entries(p).filter(([k]) => k !== "subcategory" && !k.startsWith("s.")));
  }
  for (const [k, v] of Object.entries(changes)) {
    if (v == null) delete p[k];
    else p[k] = v;
  }
  return parseQuery(p);
}

/** Without the words and the filters: the category, the order and the store stay. */
export const cleared = (q: Query): Query => ({ store: q.store, category: q.category, sort: q.sort, tradeIn: false, specs: {} });

/** Address of a page that takes a query. */
export function pathOf(q: Query, page = "list"): string {
  const s = new URLSearchParams(toParams(q)).toString();
  return `/electronics/${page}${s ? `?${s}` : ""}`;
}

/** The one word the server looks up in `searchTokens`; `matches` checks the others. */
export const tokenOf = (q: Query) => (q.store ? null : queryToken(`${q.text ?? ""} ${q.model ?? ""}`));

/** Equality filters of the Firestore query. */
export function equalsOf(q: Query, country: string): Record<string, string | boolean> {
  if (q.store) return { ownerId: q.store, status: "approved" };
  const e: Record<string, string | boolean> = { countryCode: country, status: "approved" };
  if (q.category) e.categoryId = q.category;
  if (q.subcategory) e.subcategoryId = q.subcategory;
  if (q.brand) e.brandId = q.brand;
  if (q.city) e.city = q.city;
  if (q.condition) e.condition = q.condition;
  if (q.seller) e.sellerType = q.seller;
  if (q.warranty) e.hasWarranty = true;
  if (q.tradeIn) e.acceptsTradeIn = true;
  return e;
}

const sinceOf = (q: Query, now: number) => (q.days === undefined ? null : now - q.days * 86_400_000);

/** The range of the Firestore query, on the field of the order only; `matches` checks the other one. Times in ms. */
export const rangeOf = (q: Query, now: number): { min: number | null; max: number | null } =>
  SORTS[q.sort].field === "price" ? { min: q.priceMin ?? null, max: q.priceMax ?? null } : { min: sinceOf(q, now), max: null };

function specFits(wanted: string, value: unknown): boolean {
  const range = specRange(wanted);
  if (range) return typeof value === "number" && (range.min === null || value >= range.min) && (range.max === null || value <= range.max);
  const any = wanted.split(",");
  if (typeof value === "boolean") return value && wanted === "1";
  if (typeof value === "number") return Number(wanted) === value;
  if (typeof value === "string") return any.includes(value);
  return Array.isArray(value) && value.some((v) => any.includes(v as string));
}

/** Does the listing fit every filter? Also those the server cannot check in one query. */
export function matches(q: Query, l: Item, now: number): boolean {
  const same = (wanted: string | undefined, value: string | null) => wanted === undefined || wanted === value;
  const since = sinceOf(q, now);
  const own = (key: string) => (Object.prototype.hasOwnProperty.call(l.specs, key) ? (l.specs as Doc)[key] : undefined);
  const modelWords = new Set(normalizeText(l.model ?? "").split(" "));
  return (
    same(q.store, l.ownerId) &&
    same(q.category, l.categoryId) &&
    same(q.subcategory, l.subcategoryId) &&
    same(q.brand, l.brandId) &&
    same(q.city, l.city) &&
    same(q.condition, l.condition) &&
    same(q.seller, l.sellerType) &&
    (!q.tradeIn || l.acceptsTradeIn) &&
    (!q.warranty || (l.warranty.type !== "none" && (q.warranty === "any" || q.warranty === l.warranty.type))) &&
    (q.months === undefined || (l.warranty.months ?? 0) >= q.months) &&
    (q.priceMin === undefined || l.price >= q.priceMin) &&
    (q.priceMax === undefined || l.price <= q.priceMax) &&
    (since === null || (l.publishedAt !== null && l.publishedAt > since)) &&
    (!q.text || searchTokens([q.text]).every((w) => l.searchTokens.includes(w))) &&
    (!q.model || searchTokens([q.model]).every((w) => modelWords.has(w))) &&
    Object.entries(q.specs).every(([key, wanted]) => specFits(wanted, own(key)))
  );
}

/** Is what was typed the start of a word of this name? Either language, with or without «ال». */
export function nameStarts(name: { ar: string; en: string }, typed: string): boolean {
  const forms = (s: string) => {
    const plain = normalizeText(s);
    return [plain, plain.split(" ").map((w) => (w.length > 4 && w.startsWith("ال") ? w.slice(2) : w)).join(" ")];
  };
  const wanted = forms(typed);
  return wanted[0] !== "" && [...forms(name.ar), ...forms(name.en)].some((n) => wanted.some((w) => ` ${n}`.includes(` ${w}`)));
}

/** Reads any stored listing, with its search words. */
export function parseItem(id: string, raw: unknown): Item {
  const words = typeof raw === "object" && raw !== null ? (raw as Doc).searchTokens : null;
  return { ...parseListing(id, raw), searchTokens: Array.isArray(words) ? words.filter((w): w is string => typeof w === "string") : [] };
}
