import type { Metadata } from "next";
import { getAdminApp, getAdminFirestore } from "@/lib/admin/api-helpers";
import { isListingId, isListingVisible, priceNow, isStoreSlug, parseStore, type Store } from "@/lib/electronics/core";
import { change, parseItem, parseQuery, pathOf, type Item } from "@/lib/electronics/query";
import { CONDITION_LABELS, listingLink, storeLink } from "@/lib/electronics/text";
import { DEFAULT_DESCRIPTION, DEFAULT_OG_IMAGE, SITE_NAME, SITE_URL, truncateDescription } from "@/lib/seo";
import type { SitemapUrl } from "@/lib/seo-market";
import { formatPrice } from "@/lib/utils";

/**
 * What the server puts in a page before the browser asks: only what everybody may see. The Admin SDK does not
 * follow the rules, so the section and the state are checked here. Null on any doubt: the browser then reads it itself.
 */
const db = () => getAdminFirestore(getAdminApp());
const isOpen = async () => (await db().doc("featureFlags/electronics").get()).data()?.enabled === true;

export async function publicListing(id: string): Promise<Item | null> {
  if (!isListingId(id)) return null;
  try {
    const [open, doc] = await Promise.all([isOpen(), db().collection("electronics").doc(id).get()]);
    if (!open || !doc.exists) return null;
    const l = parseItem(doc.id, doc.data() ?? {});
    return isListingVisible(l.status, l.expiresAt, Date.now()) ? l : null;
  } catch {
    return null;
  }
}

export async function publicStore(uid: string): Promise<Store | null> {
  if (!uid || uid.includes("/")) return null;
  try {
    const [open, doc] = await Promise.all([isOpen(), db().collection("electronicsStores").doc(uid).get()]);
    if (!open || !doc.exists) return null;
    const s = parseStore(doc.id, doc.data() ?? {});
    return s.visible ? s : null;
  } catch {
    return null;
  }
}

export async function publicStoreOfSlug(slug: string): Promise<Store | null> {
  if (!isStoreSlug(slug)) return null;
  try {
    const uid = (await db().collection("electronicsStoreSlugs").doc(slug).get()).data()?.uid;
    return typeof uid === "string" ? await publicStore(uid) : null;
  } catch {
    return null;
  }
}

const hidden = (title: string): Metadata => ({ title, description: DEFAULT_DESCRIPTION, robots: { index: false, follow: true } });
const shown = (title: string, text: string, url: string, picture: string | null, alt: string): Metadata => {
  const description = truncateDescription(text);
  const image = picture ?? DEFAULT_OG_IMAGE;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: SITE_NAME, title, description, url, images: [{ url: image, alt }], locale: "ar_LY" },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
};

export const listingMetadata = (l: Item | null): Metadata =>
  l ? shown(`${l.title} - ${l.auctionId ? "مزاد" : formatPrice(priceNow(l, Date.now()))} | ${SITE_NAME}`, [CONDITION_LABELS[l.condition], l.city, l.description].filter(Boolean).join(" · "), listingLink(l.id), l.images[0] ?? null, l.title)
    : hidden("تفاصيل المنتج");

/** The canonical address is the readable one, so the two addresses of a store count as one page. */
export const storeMetadata = (s: Store | null): Metadata =>
  s ? shown(`${s.name} | ${SITE_NAME}`, ["متجر إلكترونيات", s.city, s.bio].filter(Boolean).join(" · "), storeLink(s), s.cover ?? s.logo, s.name)
    : hidden("صفحة المتجر");

/** Whether the site map names the section. On a failed read it is left out, so the rest of the map never waits for it. */
export const electronicsInSitemap = (): Promise<boolean> => isOpen().catch(() => false);

/** The section in the site map: nothing while it is closed. A failed read is thrown (lib/sitemap-response.ts answers 503). */
export async function electronicsPages(now: number): Promise<SitemapUrl[]> {
  if (!(await isOpen())) return [];
  const [categories, stores, listings] = await Promise.all([
    db().collection("electronicsCategories").get(),
    db().collection("electronicsStores").where("status", "==", "approved").where("visible", "==", true).orderBy("productsCount", "desc").limit(500).get(),
    db().collection("electronics").where("countryCode", "==", "LY").where("status", "==", "approved").orderBy("publishedAt", "desc").limit(1000).get(),
  ]);
  const path = (url: string) => url.replace(SITE_URL, "");
  return [
    ...["", "/categories", "/featured", "/stores"].map((p) => ({ path: `/electronics${p}` })),
    ...categories.docs.filter((d) => d.data().active !== false).map((d) => ({ path: pathOf(change(parseQuery({}), { category: d.id })) })),
    ...stores.docs.map((d) => ({ path: path(storeLink(parseStore(d.id, d.data()))) })),
    ...listings.docs.map((d) => parseItem(d.id, d.data())).filter((l) => isListingVisible(l.status, l.expiresAt, now))
      .map((l) => ({ path: path(listingLink(l.id)), lastmod: l.publishedAt })),
  ];
}
