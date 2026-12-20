/**
 * F04 — the website listings search → a saved search alert (same fields the app writes:
 * category, query, brand, city, cities, traits, priceFrom, priceTo). Pure; tested in tests/libya-filters.
 */
import { LISTING_TRAITS } from "./libya-filters";

export interface SavedSearchInput {
  query: string;
  category: string;
  brand: string;
  city: string;
  cities: string[];
  traits: string[];
  minPrice: string;
  maxPrice: string;
}

export function buildSavedSearch(i: SavedSearchInput): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  const q = i.query.trim();
  if (q) out.query = q.slice(0, 80);
  if (i.category) out.category = i.category;
  if (i.brand) out.brand = i.brand;
  if (i.city) out.city = i.city;
  const cities = [...new Set(i.cities.filter(Boolean))].filter((c) => c !== i.city);
  if (cities.length) out.cities = cities;
  const known = new Set(LISTING_TRAITS.map((t) => t.id));
  const traits = [...new Set(i.traits)].filter((t) => known.has(t)).sort();
  if (traits.length) out.traits = traits;
  const num = (v: string) => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
  const pf = num(i.minPrice);
  const pt = num(i.maxPrice);
  if (pf !== null) out.priceFrom = pf;
  if (pt !== null) out.priceTo = pt;
  return Object.keys(out).length ? out : null;
}
