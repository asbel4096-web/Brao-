import type { Metadata } from "next";
import { getAdminApp, getAdminFirestore } from "@/lib/admin/api-helpers";
import { DEFAULT_DESCRIPTION, DEFAULT_OG_IMAGE, SITE_NAME, truncateDescription } from "@/lib/seo";
import type { SitemapUrl } from "@/lib/seo-market";
import {
  CATEGORIES, CONDITIONS, COUNTRY, FLAG, countLabel, itemLink, itemPath, parseItem, parseShop, priceLabel, shopLink, shopPath, type PartsItem, type PartsShop,
} from "./core";
import { formatCars } from "./fit";

/**
 * What the server puts in a page before the browser asks: only what everybody may see. The Admin SDK does not
 * follow the rules, so the section and the state are checked here. Null on any doubt: the browser then reads it itself.
 */
const db = () => getAdminFirestore(getAdminApp());
const isOpen = async () => (await db().doc(`featureFlags/${FLAG}`).get()).data()?.enabled === true;
export const partsStoresOpen = (): Promise<boolean> => isOpen().catch(() => false);

async function readShop(uid: string): Promise<PartsShop | null> {
  const d = await db().collection("partsStores").doc(uid).get();
  const s = d.exists ? parseShop(d.id, d.data() ?? {}) : null;
  return s?.visible ? s : null;
}
export async function publicShop(uid: string): Promise<PartsShop | null> {
  if (!uid || uid.includes("/")) return null;
  try {
    const [open, shop] = await Promise.all([isOpen(), readShop(uid)]);
    return open ? shop : null;
  } catch {
    return null;
  }
}

export interface PublicPart { item: PartsItem; shop: PartsShop }
/** The shop is asked too: after it is stopped, its parts follow a little later. */
export async function publicPart(id: string): Promise<PublicPart | null> {
  if (!id || id.includes("/")) return null;
  try {
    const [open, d] = await Promise.all([isOpen(), db().collection("partsItems").doc(id).get()]);
    const item = open && d.exists ? parseItem(d.id, d.data() ?? {}) : null;
    if (!item?.shown) return null;
    const shop = await readShop(item.ownerId);
    return shop && { item, shop };
  } catch {
    return null;
  }
}

const hidden = (title: string): Metadata => ({ title, description: DEFAULT_DESCRIPTION, robots: { index: false, follow: true } });
function shown(name: string, text: string, url: string, picture: string | null): Metadata {
  const title = `${name} | ${SITE_NAME}`, description = truncateDescription(text), image = picture ?? DEFAULT_OG_IMAGE;
  return {
    title: { absolute: title }, description, alternates: { canonical: url },
    openGraph: { type: "website", siteName: SITE_NAME, title, description, url, images: [{ url: image, alt: name }], locale: "ar_LY" },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
export const shopMetadata = (s: PartsShop | null): Metadata =>
  s ? shown(s.name, ["محل قطع غيار", s.city, countLabel(s.itemsCount), s.about].filter(Boolean).join(" · "), shopLink(s.uid), s.cover ?? s.logo) : hidden("محل قطع غيار");
export const partMetadata = (p: PublicPart | null): Metadata =>
  p ? shown(`${p.item.name} - ${priceLabel(p.item)}`,
    [CATEGORIES[p.item.categoryId], CONDITIONS[p.item.condition], formatCars(p.item.cars, p.item.universal), p.shop.name, p.shop.city, p.item.description].filter(Boolean).join(" · "),
    itemLink(p.item.id), p.item.images[0] ?? null) : hidden("قطعة غيار");
export const shopsMetadata = (open: boolean): Metadata =>
  open ? shown("محلات قطع الغيار", "محلات قطع غيار السيارات المعتمدة لدى براتشو: ابحث باسم القطعة أو رقمها أو سيارتك.", shopLink("").replace(/store\/$/, "stores"), null) : hidden("محلات قطع الغيار");

/** Whether the site map names the section. On a failed read it is left out, so the rest of the map never waits for it. */
export const partsInSitemap = partsStoresOpen;

/** The section in the site map: nothing while it is closed. A failed read is thrown (lib/sitemap-response.ts answers 503). */
export async function partsPages(): Promise<SitemapUrl[]> {
  if (!(await isOpen())) return [];
  const [shops, items] = await Promise.all([
    db().collection("partsStores").where("visible", "==", true).where("countryCode", "==", COUNTRY).orderBy("itemsCount", "desc").limit(500).get(),
    db().collection("partsItems").where("shown", "==", true).where("countryCode", "==", COUNTRY).orderBy("inStock", "desc").orderBy("updatedAt", "desc").limit(2000).get(),
  ]);
  const open = shops.docs.map((d) => parseShop(d.id, d.data())).filter((s): s is PartsShop => s?.visible === true);
  const known = new Set(open.map((s) => s.uid));
  return [
    { path: "/parts/stores" },
    ...open.map((s) => ({ path: shopPath(s.uid) })),
    ...items.docs.map((d) => parseItem(d.id, d.data())).filter((i): i is PartsItem => i !== null && known.has(i.ownerId))
      .map((i) => ({ path: itemPath(i.id), ...(i.updatedAt ? { lastmod: i.updatedAt } : {}) })),
  ];
}
