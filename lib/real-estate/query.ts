/** What a list or the map shows, as written in its link. Same rules as the app's PropertyQuery. Pure code. */
import { normalizeForMatch } from "../parts-finder/match";
import { parseDay } from "./calendar";
import {
  ADVERTISER_TYPES, AMENITIES, FIELDS_BY_TYPE, INFRASTRUCTURE, isDailyRent, LEGAL_STATUSES, LIMITS, offers, PROPERTY_TYPES, PURPOSES, RENT_PERIODS,
  type Property,
} from "./core";
import { parseZone, zoneContains, zoneText, type Zone } from "./zone";

export const SORTS = { newest: "الأحدث", cheapest: "الأقل سعرًا", cheapestPerMeter: "الأقل سعرًا للمتر" } as const;
export type PropertySort = keyof typeof SORTS;

export interface PropertyQuery {
  purpose: string | null;
  type: string | null;
  period: string | null;
  city: string | null;
  text: string | null;
  advertiser: string | null;
  priceMin: number | null;
  priceMax: number | null;
  areaMin: number | null;
  areaMax: number | null;
  /** The fewest rooms wanted. */
  rooms: number | null;
  amenities: string[];
  infrastructure: string[];
  /** A document the listing must have. */
  legal: string | null;
  papers: boolean;
  covered: boolean;
  /** The fewest cars its garage takes. */
  garage: number | null;
  truck: boolean;
  /** The people who come; only for daily rent, like the days. */
  guests: number | null;
  /** First and last day of a stay, both or none. */
  from: string | null;
  to: string | null;
  /** A listing without a place on the map is never in it. */
  zone: Zone | null;
  sort: PropertySort;
}
export type QueryParams = Record<string, string>;

const has = (o: object, k: string | undefined): k is string => k !== undefined && Object.prototype.hasOwnProperty.call(o, k);

/** May listings of this type have the field? Without a type any may. */
export const typeTakes = (field: keyof typeof FIELDS_BY_TYPE, type: string | null) =>
  type === null || FIELDS_BY_TYPE[field].required.includes(type) || FIELDS_BY_TYPE[field].optional.includes(type);

/** A sale price and a rent, or a day's rent and a year's, are not compared by the metre. */
const comparesPerMeter = (purpose: string | null, period: string | null) => purpose === "sale" || (purpose === "rent" && period !== null);
/** The orders this query may have. */
export const sortsOf = (q: PropertyQuery): PropertySort[] =>
  (Object.keys(SORTS) as PropertySort[]).filter((s) => s !== "cheapestPerMeter" || comparesPerMeter(q.purpose, q.period));

/** From a link; unknown values are ignored. */
export function parseQuery(p: Partial<QueryParams>): PropertyQuery {
  const known = (key: string, options: object) => (has(options, p[key]) ? (p[key] as string) : null);
  const words = (key: string, max: number) => {
    const v = (p[key] ?? "").trim();
    return v && v.length <= max ? v : null;
  };
  const whole = (key: string, max: number) => {
    const v = /^\d{1,12}$/.test(p[key] ?? "") ? Number(p[key]) : 0;
    return v >= 1 && v <= max ? v : null;
  };
  const range = (key: string, max: number) => {
    const a = whole(`${key}Min`, max), b = whole(`${key}Max`, max);
    return a !== null && b !== null && a > b ? [b, a] : [a, b];
  };
  const purpose = known("purpose", PURPOSES), type = known("type", PROPERTY_TYPES);
  const [priceMin, priceMax] = range("price", LIMITS.priceMax);
  const [areaMin, areaMax] = range("area", LIMITS.areaMax);
  const several = (key: string, options: object) => {
    const wanted = (p[key] ?? "").split(",");
    return Object.keys(options).filter((o) => wanted.includes(o));
  };
  const period = purpose === "rent" ? known("period", RENT_PERIODS) : null, daily = isDailyRent(purpose, period);
  const day = (key: string) => (daily && parseDay(p[key]) ? p[key]! : null);
  const stay = [day("from") ?? day("to"), day("to") ?? day("from")].sort();
  const sort = (known("sort", SORTS) as PropertySort | null) ?? "newest";
  return {
    purpose,
    type,
    period,
    city: words("city", LIMITS.cityMax),
    text: words("text", LIMITS.titleMax),
    advertiser: known("advertiser", ADVERTISER_TYPES),
    priceMin,
    priceMax,
    areaMin,
    areaMax,
    rooms: typeTakes("rooms", type) ? whole("rooms", LIMITS.roomsMax) : null,
    amenities: several("amenities", AMENITIES),
    infrastructure: several("infrastructure", INFRASTRUCTURE),
    legal: known("legal", LEGAL_STATUSES),
    papers: p.papers === "1",
    covered: p.covered === "1" && typeTakes("parkingCovered", type),
    garage: typeTakes("parkingCapacity", type) ? whole("garage", LIMITS.parkingCapacityMax) : null,
    truck: p.truck === "1",
    guests: daily ? whole("guests", LIMITS.maxGuestsMax) : null,
    from: stay[0],
    to: stay[1],
    zone: parseZone(p.zone),
    sort: sort === "cheapestPerMeter" && !comparesPerMeter(purpose, period) ? "newest" : sort,
  };
}

const PARAMS = [
  "purpose", "type", "period", "city", "text", "advertiser", "priceMin", "priceMax", "areaMin", "areaMax", "rooms", "legal", "garage", "guests", "from", "to",
] as const;

export function queryParams(q: PropertyQuery): QueryParams {
  const out: QueryParams = {};
  for (const k of PARAMS) if (q[k] !== null) out[k] = String(q[k]);
  if (q.amenities.length) out.amenities = q.amenities.join(",");
  if (q.infrastructure.length) out.infrastructure = q.infrastructure.join(",");
  for (const k of ["papers", "covered", "truck"] as const) if (q[k]) out[k] = "1";
  if (q.zone) out.zone = zoneText(q.zone);
  if (q.sort !== "newest") out.sort = q.sort;
  return out;
}

/** Changes by link name; null takes a filter off. What no longer fits (a period without rent) goes too. */
export function changeQuery(q: PropertyQuery, changes: Record<string, string | null>): PropertyQuery {
  const p = queryParams(q);
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) delete p[k];
    else p[k] = v;
  }
  return parseQuery(p);
}

const link = (path: string, q: PropertyQuery) => {
  const s = new URLSearchParams(queryParams(q)).toString();
  return s ? `${path}?${s}` : path;
};
export const listPath = (q: PropertyQuery) => link("/real-estate/list", q);
export const mapPath = (q: PropertyQuery) => link("/real-estate/map", q);

/** Equality filters of the Firestore query. Every combination has its index. */
export function equalityFilters(q: PropertyQuery, country: string): Record<string, string> {
  return {
    countryCode: country,
    status: "approved",
    ...(q.purpose && { purpose: q.purpose }),
    ...(q.type && { propertyType: q.type }),
    ...(q.period && { rentPeriod: q.period }),
    ...(q.city && { city: q.city }),
    ...(q.advertiser && { advertiserType: q.advertiser }),
  };
}

/** Firestore can limit the price only when it also sorts by it. */
export const serverPrice = (q: PropertyQuery): [number | null, number | null] =>
  q.sort === "cheapest" ? [q.priceMin, q.priceMax] : [null, null];

/** Everything Firestore was not asked for. */
export function matches(q: PropertyQuery, p: Property): boolean {
  const within = (v: number, min: number | null, max: number | null) => (min === null || v >= min) && (max === null || v <= max);
  if (
    (q.purpose && p.purpose !== q.purpose) ||
    (q.type && p.propertyType !== q.type) ||
    (q.period && p.rentPeriod !== q.period) ||
    (q.city && p.city !== q.city) ||
    (q.advertiser && p.advertiserType !== q.advertiser) ||
    !within(p.price, q.priceMin, q.priceMax) ||
    !within(p.area, q.areaMin, q.areaMax) ||
    (q.rooms !== null && (p.rooms ?? 0) < q.rooms) ||
    !q.amenities.every((a) => offers(p, a)) ||
    !q.infrastructure.every((i) => p.infrastructure.includes(i)) ||
    (q.legal && p.legalStatus !== q.legal) ||
    (q.papers && !p.papersReady) ||
    (q.covered && !p.parkingCovered) ||
    (q.garage !== null && (p.parkingCapacity ?? 0) < q.garage) ||
    (q.truck && !p.truckEntrance) ||
    (q.zone && (!p.location || !zoneContains(q.zone, p.location.lat, p.location.lng))) ||
    (q.guests !== null && (p.maxGuests ?? 0) < q.guests) ||
    // A calendar the owner never filled hides nothing: the listing's page says to ask.
    (q.from !== null && p.bookedDays.some((d) => d >= q.from! && d <= q.to!))
  ) return false;
  if (!q.text) return true;
  const hay = normalizeForMatch(`${p.title} ${p.city} ${p.district} ${p.description}`);
  return normalizeForMatch(q.text).split(" ").every((w) => hay.includes(w));
}

/** The filters that have no chips of their own above a list, each with the link names it uses. */
export function filterLabels(q: PropertyQuery, currency: string): { key: string; label: string; params: string[] }[] {
  const n = (v: number) => new Intl.NumberFormat("ar-LY").format(v);
  const range = (min: number | null, max: number | null, unit: string) =>
    min !== null && max !== null ? `${n(min)} – ${n(max)} ${unit}` : min !== null ? `من ${n(min)} ${unit}` : `حتى ${n(max!)} ${unit}`;
  const out: { key: string; label: string; params: string[] }[] = [];
  const add = (on: unknown, key: string, label: () => string, params = [key]) => on && out.push({ key, label: label(), params });
  add(q.text, "text", () => `«${q.text}»`);
  add(q.city, "city", () => q.city!);
  add(q.priceMin ?? q.priceMax, "price", () => range(q.priceMin, q.priceMax, currency), ["priceMin", "priceMax"]);
  add(q.areaMin ?? q.areaMax, "area", () => range(q.areaMin, q.areaMax, "م²"), ["areaMin", "areaMax"]);
  add(q.rooms, "rooms", () => `غرف: ${q.rooms} أو أكثر`);
  add(q.advertiser, "advertiser", () => ADVERTISER_TYPES[q.advertiser!]);
  add(q.amenities.length, "amenities", () => q.amenities.map((a) => AMENITIES[a]).join("، "));
  add(q.infrastructure.length, "infrastructure", () => q.infrastructure.map((i) => INFRASTRUCTURE[i]).join("، "));
  add(q.legal, "legal", () => LEGAL_STATUSES[q.legal!]);
  add(q.papers, "papers", () => "أوراق جاهزة");
  add(q.covered, "covered", () => "موقف مغطى");
  add(q.garage, "garage", () => `جراج: ${q.garage} أو أكثر`);
  add(q.truck, "truck", () => "مدخل شاحنات");
  add(q.guests, "guests", () => `أشخاص: ${q.guests} أو أكثر`);
  const short = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
  add(q.from, "stay", () => (q.from === q.to ? short(q.from!) : `من ${short(q.from!)} إلى ${short(q.to!)}`), ["from", "to"]);
  add(q.zone, "zone", () => (q.zone!.km === null ? "منطقة مرسومة على الخريطة" : `دائرة نصف قطرها ${q.zone!.km} كم`));
  return out;
}
