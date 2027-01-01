/**
 * Marketplace pages for search engines: which listings each page shows, when a page is worth indexing,
 * structured data and sitemap XML. Pure code; the reads are in lib/seo-server.ts.
 */
import { CAR_BRANDS, inferBrandId } from "./car-brands";
import { categories } from "./categories";
import { typeLabel, type Merchant } from "./merchant/core";
import type { PublicItem } from "./merchant/read";
import { maskPhones, type PublicListing } from "./public-listing";
import { SEO_CITIES, SITE_NAME, SITE_NAME_EN, SITE_URL, truncateDescription } from "./seo";

/** Fewer listings than this make a thin page: it opens, but is not offered to search engines. */
export const MIN_INDEXABLE = 3;
export const isIndexable = (count: number) => count >= MIN_INDEXABLE;

export type GroupKey = "vehicles" | "parts" | "services";
export interface MarketGroup { key: GroupKey; path: string; name: string; sale: string; intro: string }

export const GROUPS: Record<GroupKey, MarketGroup> = {
  vehicles: {
    key: "vehicles", path: "/cars", name: "السيارات", sale: "سيارات للبيع",
    intro: "سيارات مستعملة وجديدة معروضة من أصحابها ومن المعارض، مع الصور والسعر والمواصفات كما كتبها البائع.",
  },
  parts: {
    key: "parts", path: "/spare-parts", name: "قطع الغيار", sale: "قطع غيار سيارات للبيع",
    intro: "قطع غيار وكماليات وزيوت وإطارات. تأكد من توافق القطعة مع سنة وموديل سيارتك قبل الشراء.",
  },
  services: {
    key: "services", path: "/car-services", name: "خدمات السيارات", sale: "صيانة وخدمات سيارات",
    intro: "ميكانيكي متنقل وكهربائي سيارات وورش وساحبات. اتفق على السعر ومدة العمل قبل البدء.",
  },
};

/** Stored as the Arabic name or, in old listings, as the slug. */
const stored = (slugs: string[]) => categories.filter((c) => slugs.includes(c.slug)).flatMap((c) => [c.slug, c.name]);
const inGroup = (group: string) => categories.filter((c) => c.group === group).map((c) => c.slug);

/** What the page of a group shows. /cars promises cars, so only cars are there. */
export const PAGE_CATEGORIES: Record<GroupKey, string[]> = {
  vehicles: stored(["cars", "accessible-vehicles"]),
  parts: stored(inGroup("parts")),
  services: stored(inGroup("services")),
};

/** What each sitemap lists: every category is in exactly one. At most 30 values (Firestore "in"). */
export const SITEMAP_CATEGORIES: Record<GroupKey, string[]> = {
  vehicles: stored(categories.filter((c) => c.group !== "parts" && c.group !== "services").map((c) => c.slug)),
  parts: PAGE_CATEGORIES.parts,
  services: PAGE_CATEGORIES.services,
};

export function groupOfCategory(category: string): GroupKey | null {
  return (Object.keys(GROUPS) as GroupKey[]).find((k) => PAGE_CATEGORIES[k].includes(category)) ?? null;
}

/* ------------------------------ brands, models, years ------------------------------ */
export const brandOf = (l: Pick<PublicListing, "brand">) => inferBrandId(l.brand) ?? null;
export const brandById = (id: string) => CAR_BRANDS.find((b) => b.id === id) ?? null;

export const modelSlug = (model: unknown) =>
  typeof model === "string" ? model.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") : "";

export interface Facet { slug: string; label: string; count: number }
export function facets<T>(rows: T[], of: (row: T) => { slug: string; label: string } | null): Facet[] {
  const out = new Map<string, Facet>();
  for (const row of rows) {
    const f = of(row);
    if (!f?.slug) continue;
    const known = out.get(f.slug);
    if (known) known.count++;
    else out.set(f.slug, { ...f, count: 1 });
  }
  return [...out.values()].sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug));
}

export const cityFacets = (rows: PublicListing[]) =>
  facets(rows, (l) => {
    const c = SEO_CITIES.find((x) => x.ar === l.city);
    return c ? { slug: c.slug, label: c.ar } : null;
  });
export const brandFacets = (rows: PublicListing[]) =>
  facets(rows, (l) => {
    const b = brandById(brandOf(l) ?? "");
    return b ? { slug: b.id, label: b.nameAr } : null;
  });
export const modelFacets = (rows: PublicListing[]) => facets(rows, (l) => ({ slug: modelSlug(l.model), label: String(l.model ?? "").trim() }));
export const yearFacets = (rows: PublicListing[]) =>
  facets(rows, (l) => (Number(l.year) >= 1950 ? { slug: String(l.year), label: String(l.year) } : null));

/** Listings that can still be bought. */
export const onSale = (rows: PublicListing[]) => rows.filter((l) => l.sold !== true);

/** Every category page that has enough listings; the same rule decides noindex on the page itself. */
export function indexableLandingPaths(all: Record<GroupKey, PublicListing[]>): { path: string; lastmod: number | null }[] {
  const out: { path: string; lastmod: number | null }[] = [];
  const add = (path: string, rows: PublicListing[]) => {
    if (isIndexable(rows.length)) out.push({ path, lastmod: Math.max(0, ...rows.map((r) => r.updatedAtMs ?? r.createdAtMs ?? 0)) || null });
  };
  for (const g of Object.values(GROUPS)) {
    const rows = onSale(all[g.key]);
    add(g.path, rows);
    for (const c of cityFacets(rows)) add(`${g.path}/${c.slug}`, rows.filter((l) => l.city === c.label));
  }
  const cars = onSale(all.vehicles);
  for (const b of brandFacets(cars)) {
    const ofBrand = cars.filter((l) => brandOf(l) === b.slug);
    add(`/cars/brand/${b.slug}`, ofBrand);
    for (const m of modelFacets(ofBrand)) add(`/cars/brand/${b.slug}/${encodeURIComponent(m.slug)}`, ofBrand.filter((l) => modelSlug(l.model) === m.slug));
  }
  for (const y of yearFacets(cars)) add(`/cars/year/${y.slug}`, cars.filter((l) => String(l.year) === y.slug));
  return out;
}

/* ------------------------------ one listing ------------------------------ */
export function listingMeta(l: PublicListing): { title: string; description: string } {
  const price = Number(l.price) > 0 ? `${Number(l.price).toLocaleString("en-US")} د.ل` : "";
  const title = [l.title, l.city && !l.title.includes(l.city) ? `في ${l.city}` : "", price && `- ${price}`].filter(Boolean).join(" ");
  const description = truncateDescription(
    [price && `السعر: ${price}`, l.city && `المدينة: ${l.city}`, l.year && `موديل ${l.year}`, l.transmission, l.description].filter(Boolean).join(" · "),
  );
  return { title, description };
}

/* ------------------------------ structured data ------------------------------ */
type Json = Record<string, unknown>;
const abs = (path: string) => `${SITE_URL}${path === "/" ? "" : path}`;

export const organizationLd = (): Json => ({
  "@context": "https://schema.org", "@type": "Organization", "@id": `${SITE_URL}/#organization`,
  name: SITE_NAME, alternateName: SITE_NAME_EN, url: SITE_URL, logo: abs("/brand/bratsho-logo.png"),
  areaServed: { "@type": "Country", name: "Libya" },
});
export const websiteLd = (): Json => ({
  "@context": "https://schema.org", "@type": "WebSite", "@id": `${SITE_URL}/#website`,
  name: SITE_NAME, alternateName: SITE_NAME_EN, url: SITE_URL, inLanguage: "ar", publisher: { "@id": `${SITE_URL}/#organization` },
});

export interface Crumb { name: string; path: string }
export const breadcrumbLd = (crumbs: Crumb[]): Json => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: abs(c.path) })),
});

/** Only something for sale with a real price and a photo. A service or «السعر عند الطلب» is not an offer. */
export function productLd(l: PublicListing): Json | null {
  const price = Number(l.price);
  const currency = (l as { currency?: string }).currency; // the page always shows dinars
  if (currency && !["LYD", "د.ل"].includes(currency.toUpperCase())) return null;
  if (!(price > 0) || !l.images.length || !l.title || groupOfCategory(l.category) === "services" || l.entityType === "service") return null;
  const brand = brandById(brandOf(l) ?? "")?.nameEn;
  return {
    "@context": "https://schema.org", "@type": "Product", name: l.title, image: l.images.slice(0, 6),
    ...(l.description && { description: truncateDescription(l.description, 500) }),
    ...(brand && { brand: { "@type": "Brand", name: brand } }),
    offers: {
      "@type": "Offer", url: abs(`/listings/${l.id}`), price, priceCurrency: "LYD",
      availability: `https://schema.org/${l.sold ? "SoldOut" : "InStock"}`,
    },
  };
}

export const articleLd = (a: { title: string; description: string; updated: string; path: string }): Json => ({
  "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.description, inLanguage: "ar",
  datePublished: a.updated, dateModified: a.updated, mainEntityOfPage: abs(a.path), image: abs("/og-default.png"),
  author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL }, publisher: { "@id": `${SITE_URL}/#organization`, "@type": "Organization", name: SITE_NAME },
});

export interface PublicDealer {
  uid: string; name: string; city: string; bio: string; image: string; cover: string; username: string;
  verifiedDealer: boolean; workingHours: Record<string, { open: string; close: string } | "closed"> | null;
  followersCount: number; averageRating: number; listingsCount: number;
}
export function dealerLd(d: PublicDealer, path: string): Json | null {
  if (!d.verifiedDealer || !d.name || !d.city) return null;
  return {
    "@context": "https://schema.org", "@type": "AutoDealer", name: d.name, url: abs(path),
    ...(d.image && { image: d.image }), ...(d.bio && { description: truncateDescription(d.bio, 300) }),
    address: { "@type": "PostalAddress", addressLocality: d.city, addressCountry: "LY" },
  };
}

const MERCHANT_KINDS: Record<string, string> = {
  car_dealership: "AutoDealer", real_estate_office: "RealEstateAgent", electronics_store: "ElectronicsStore", spare_parts_store: "AutoPartsStore",
};
/** A merchant and the items on its page that a guest can see. No phone number: that is for those who sign in. */
export function merchantLd(m: Merchant, path: string, items: PublicItem[]): Json[] {
  const store: Json = {
    "@context": "https://schema.org", "@type": MERCHANT_KINDS[m.type] ?? "LocalBusiness", name: maskPhones(m.name), url: abs(path),
    ...((m.logo || m.cover) && { image: m.logo || m.cover }), ...(m.bio && { description: truncateDescription(maskPhones(m.bio), 300) }),
    address: { "@type": "PostalAddress", addressLocality: m.city, addressCountry: m.countryCode || "LY" },
  };
  return items.length ? [store, {
    "@context": "https://schema.org", "@type": "ItemList", name: maskPhones(m.name),
    itemListElement: items.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, url: abs(x.path) })),
  }] : [store];
}
/** For pageMetadata. `items`: how many a guest can see. */
export function merchantMeta(m: Merchant, path: string, items: number) {
  const name = maskPhones(m.name), place = m.city ? ` في ${m.city}` : "";
  return {
    title: `${name} - ${typeLabel(m.type) || "متجر"}${place}`, description: maskPhones(m.bio) || `ما يعرضه ${name} على براتشو كار${place}.`,
    path, image: m.cover || m.logo || undefined, index: items > 0,
  };
}

/** "<" is escaped so that text written by a seller can never close the script tag. */
export const ldJson = (data: Json) => JSON.stringify(data).replace(/</g, "\\u003c");

/* ------------------------------ sitemaps ------------------------------ */
export const SITEMAP_PAGE = 1000;
export interface SitemapUrl { path: string; lastmod?: number | null }
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const entry = (tag: string, u: SitemapUrl) =>
  `<${tag}><loc>${xml(abs(u.path))}</loc>${u.lastmod ? `<lastmod>${new Date(u.lastmod).toISOString()}</lastmod>` : ""}</${tag}>`;

export function urlsetXml(urls: SitemapUrl[]): string {
  const seen = new Set<string>();
  const unique = urls.filter((u) => !seen.has(u.path) && seen.add(u.path));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${unique.map((u) => entry("url", u)).join("\n")}\n</urlset>\n`;
}
export const sitemapIndexXml = (maps: SitemapUrl[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${maps.map((m) => entry("sitemap", m)).join("\n")}\n</sitemapindex>\n`;

/** "vehicles-2.xml" → its group and page. */
export function parseSitemapName(name: string): { group: string; page: number } | null {
  const m = /^(static|categories|guides|dealers|electronics|parts-stores|vehicles|parts|services)(?:-([1-9]\d{0,3}))?\.xml$/.exec(name);
  if (!m) return null;
  const listed = m[1] in GROUPS;
  return listed === (m[2] !== undefined) ? { group: m[1], page: Number(m[2] ?? 1) } : null;
}
