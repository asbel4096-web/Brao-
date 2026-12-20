/**
 * F04 — Libyan market filters (same definition as the app's libya_filters.dart and the shared
 * contract libyaMarketFilters; tests/contracts checks they agree).
 * Chips on the same field match any of them; chips on different fields must all match.
 * A listing without the field matches none of its chips.
 */
export interface ListingTrait {
  id: string;
  label: string;
  field: string;
  equals?: string;
  notIn?: string[];
}

export const LISTING_TRAITS: ListingTrait[] = [
  { id: "inspected", label: "مفحوصة", field: "inspectionStatus", equals: "مفحوصة" },
  { id: "notInspected", label: "غير مفحوصة", field: "inspectionStatus", equals: "غير مفحوصة" },
  { id: "transferReady", label: "جاهزة للنقل", field: "ownershipTransfer", equals: "جاهزة للنقل" },
  { id: "needsMaintenance", label: "تحتاج إلى صيانة", field: "mechanicalCondition", equals: "تحتاج صيانة" },
  { id: "personal", label: "استخدام شخصي", field: "sellerKind", equals: "personal" },
  { id: "showroom", label: "معرض سيارات", field: "sellerKind", equals: "showroom" },
  { id: "imported", label: "مستوردة", field: "importSource", notIn: ["", "محلي"] },
  { id: "local", label: "محلية", field: "importSource", equals: "محلي" },
];

export const FEATURED_CITIES = ["طرابلس", "بنغازي", "مصراتة", "الزاوية", "سبها", "زليتن", "البيضاء", "درنة", "طبرق", "سرت"];
export const OTHER_CITIES_TOKEN = "__other__";
export const OTHER_CITIES_LABEL = "باقي المدن الليبية";
export const PREFERRED_CITY_KEY = "bratsho.searchPreferredCity";

// Any listing shape (Listing interface or raw doc data).
type AnyListing = object;

const valueOf = (l: AnyListing, field: string) => {
  const v = (l as Record<string, unknown>)[field];
  return v === null || v === undefined ? "" : String(v).trim();
};

export function matchesTraits(l: AnyListing, ids: Iterable<string>): boolean {
  const want = new Set(ids);
  if (!want.size) return true;
  const byField = new Map<string, ListingTrait[]>();
  for (const t of LISTING_TRAITS) if (want.has(t.id)) byField.set(t.field, [...(byField.get(t.field) ?? []), t]);
  for (const [field, traits] of byField) {
    const v = valueOf(l, field);
    if (field === "importSource" && !v) return false; // not stated ≠ imported
    const ok = traits.some((t) => (t.equals !== undefined ? v === t.equals : t.notIn ? !t.notIn.includes(v) : false));
    if (!ok) return false;
  }
  return true;
}

export function matchesCities(l: AnyListing, cities: string[]): boolean {
  if (!cities.length) return true;
  const c = String((l as Record<string, unknown>).city ?? "").trim();
  return cities.some((w) => (w === OTHER_CITIES_TOKEN ? !!c && !FEATURED_CITIES.includes(c) : c === w));
}

export const cityLabel = (c: string) => (c === OTHER_CITIES_TOKEN ? OTHER_CITIES_LABEL : c);

/** Only one real city is worth remembering (not «باقي المدن», not several). */
export function singleCity(cities: string[]): string | null {
  return cities.length === 1 && cities[0] !== OTHER_CITIES_TOKEN ? cities[0] : null;
}

/** URL form: ?cities=طرابلس,__other__&traits=inspected,local */
export const parseList = (v: string | null) => (v ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);
