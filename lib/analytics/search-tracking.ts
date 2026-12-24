import { findCategoryByName, findCategoryBySlug } from "../categories";
import brandList from "./brands.json";
import { priceBand } from "./params";
import { track, type EventParams } from "./track";

// brands.json منسوخ من functions-analytics/src/brands.json في مستودع التطبيق.
const BRANDS = Object.entries(brandList as Record<string, { names: string[]; models: string[] }>);

function matchBrand(value: string | null | undefined) {
  const q = value?.trim().toLowerCase();
  if (!q) return undefined;
  return BRANDS.find(([, b]) => b.names.some((n) => n.toLowerCase() === q));
}

export interface SearchState {
  query?: string;
  category?: string;
  brand?: string;
  city?: string;
  minPrice?: number;
  maxPrice?: number;
}

/** يحوّل البحث والفلاتر إلى أحداث؛ نص البحث لا يُرسل، فقط ما طابقه. */
export function createSearchTracking() {
  const sent = new Map<string, string>();

  return function apply(s: SearchState) {
    const typed = s.query?.trim() ?? "";
    const words = typed.split(/\s+/);
    let match = matchBrand(s.brand);
    for (const w of words) match ??= matchBrand(w);
    const model = match?.[1].models.find((m) => words.some((w) => w.toLowerCase() === m.toLowerCase()));
    const values: Record<string, string | undefined> = {
      brand: match?.[0],
      model,
      priceBand: priceBand(s.maxPrice || s.minPrice),
      city: s.city || undefined,
    };
    const category = s.category
      ? (findCategoryBySlug(s.category) ?? findCategoryByName(s.category))?.slug ?? ""
      : "";
    const found = Object.values(values).filter(Boolean);
    const state = [typed, category, ...found].join("|");
    if (state === sent.get("state")) return;
    if (!typed && !category && !found.length) {
      sent.clear();
      return;
    }
    sent.set("state", state);

    const base: EventParams = category ? { category } : {};
    track("search_performed", base);
    if (values.city || values.priceBand || s.brand) track("listing_filter", base);

    const once = (key: string, event: string, params: EventParams) => {
      const v = values[key];
      if (v === sent.get(key)) return;
      if (!v) {
        sent.delete(key);
        return;
      }
      sent.set(key, v);
      track(event, params);
    };
    once("brand", "vehicle_brand_search", { brand: values.brand ?? "" });
    once("model", "vehicle_model_search", { brand: values.brand ?? "", model: values.model ?? "" });
    once("priceBand", "vehicle_price_filter", { priceBand: values.priceBand ?? "" });
    once("city", "location_filter", { city: values.city ?? "" });
  };
}
