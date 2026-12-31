/** The electronics block of the home page. Pure code, the same as in the app (lib/features/electronics/domain/electronics_home.dart). */
import { isListingVisible, type Category } from "./core";
import { matches, parseQuery, type Item, type Query } from "./query";

/** One read: the newest of the whole section, or of one of the ten. Twice a row, because a whole row of one can already be among the newest. */
export const HOME_FIRST = 20;
/** Cards in one row. */
export const HOME_ROW = 10;

export interface HomeSection { id: string; title: string; icon: string; category: string; subcategory?: string }

/** The owner's ten, in the owner's order. Tablets are a kind of phone in the catalog. */
export const HOME_SECTIONS: readonly HomeSection[] = [
  { id: "phones", title: "الهواتف الذكية", icon: "smartphone", category: "phones", subcategory: "smartphones" },
  { id: "computers", title: "الكمبيوترات واللابتوبات", icon: "laptop", category: "computers" },
  { id: "tvs", title: "التلفزيونات والشاشات", icon: "tv", category: "tvs" },
  { id: "tablets", title: "الأجهزة اللوحية", icon: "tablet", category: "phones", subcategory: "tablets" },
  { id: "watches", title: "الساعات الذكية", icon: "watch", category: "watches" },
  { id: "audio", title: "السماعات والصوتيات", icon: "headphones", category: "audio" },
  { id: "cameras", title: "الكاميرات", icon: "camera", category: "cameras" },
  { id: "gaming", title: "أجهزة الألعاب", icon: "gamepad-2", category: "gaming" },
  { id: "accessories", title: "الإكسسوارات الإلكترونية", icon: "cable", category: "accessories" },
  { id: "appliances", title: "الأجهزة المنزلية والإلكترونية", icon: "refrigerator", category: "appliances" },
];

/** Those that staff have not turned off; all of them while the catalog is not known. */
export const homeSections = (categories: readonly Category[] | null) =>
  HOME_SECTIONS.filter((s) => {
    if (!categories) return true;
    const c = categories.find((x) => x.id === s.category);
    return !!c?.active && (!s.subcategory || c.subcategories.some((x) => x.id === s.subcategory && x.active));
  });

export const homeQuery = (s?: HomeSection): Query =>
  parseQuery(s ? { category: s.category, ...(s.subcategory ? { subcategory: s.subcategory } : {}) } : {});

type Blocked = (uid: string) => boolean;

/** The listings of a row: newest first, on sale, and not from a blocked seller. */
export const homeRow = (items: readonly Item[], q: Query, now: number, blocked: Blocked): Item[] =>
  items.filter((l) => isListingVisible(l.status, l.expiresAt, now) && matches(q, l, now) && !blocked(l.ownerId)).slice(0, HOME_ROW);

/** The row of a section, without what the row of the newest already shows: no product is on the home page twice. */
export function sectionRow(first: readonly Item[], items: readonly Item[], q: Query, now: number, blocked: Blocked): Item[] {
  const shown = new Set(homeRow(first, homeQuery(), now, blocked).map((l) => l.id));
  return homeRow(items.filter((l) => !shown.has(l.id)), q, now, blocked);
}

/**
 * The row of `q` when the first read already holds it, so that it costs nothing more: all of the section was read, or
 * enough of the newest are in it. Null when the row needs its own read.
 */
export function rowFromFirst(first: { items: readonly Item[]; hasMore: boolean }, q: Query, now: number, blocked: Blocked): Item[] | null {
  const row = sectionRow(first.items, first.items, q, now, blocked);
  return !first.hasMore || row.length >= HOME_ROW ? row : null;
}
