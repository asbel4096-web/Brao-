/**
 * Server reads behind the public pages. The Admin SDK does not follow the Firestore rules, so every
 * read here asks for what the rules already show to everybody (approved listings, publicProfiles,
 * visible providers) and hands on the public fields only (lib/public-listing.ts).
 *
 * Results are cached, so visits and crawlers do not turn into Firestore reads. An error is thrown, not
 * hidden: an empty page or sitemap would tell search engines that the listings are gone.
 */
import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getAdminApp, getAdminFirestore } from "@/lib/admin/api-helpers";
import { isPubliclyVisible, maskPhones, toMs, toPublicListing, type PublicListing } from "@/lib/public-listing";
import { PAGE_CATEGORIES, SITEMAP_CATEGORIES, SITEMAP_PAGE, type GroupKey, type PublicDealer, type SitemapUrl } from "@/lib/seo-market";
import { inStock, normalizeHandle, storePath } from "@/lib/storefront/core";
import { getTraderDisplayName } from "@/lib/utils";

const db = () => getAdminFirestore(getAdminApp());
type Doc = Record<string, any>;

/** The newest listings a category page chooses from. Older ones stay reachable by search and sitemap. */
const GROUP_LIMIT = 300;
const TEN_MINUTES = 600;
const HOUR = 3600;

/** `next build` and `next dev` may run without the server key; the page is then rebuilt on its first visits. */
export async function orEmptyInBuild<T>(read: Promise<T>, empty: T): Promise<T> {
  try {
    return await read;
  } catch (e) {
    if (process.env.NEXT_PHASE === "phase-production-build" || process.env.NODE_ENV === "development") return empty;
    throw e;
  }
}

const readGroup = unstable_cache(
  async (group: GroupKey): Promise<PublicListing[]> => {
    const snap = await db().collection("listings")
      .where("status", "==", "approved").where("category", "in", PAGE_CATEGORIES[group])
      .orderBy("createdAt", "desc").limit(GROUP_LIMIT).get();
    const now = Date.now();
    return snap.docs.filter((d) => isPubliclyVisible(d.data(), now)).map((d) => {
      const l = toPublicListing(d.id, d.data());
      // Cards need one photo and no long text; this keeps the cached entry small.
      return { ...l, description: "", images: l.images.slice(0, 1) };
    });
  },
  ["seo-group-v1"],
  { revalidate: TEN_MINUTES, tags: ["public-listings"] },
);
export const groupListings = cache((group: GroupKey) => orEmptyInBuild(readGroup(group), []));

/**
 * One listing. "missing" = no such document (404). "hidden" = it exists but is not public: the page
 * still opens, because its owner and the staff may see it, with nothing about it in the HTML.
 */
export type ListingState = { state: "public"; listing: PublicListing } | { state: "hidden" | "missing" | "unknown" };
export const listingState = cache(async (id: string): Promise<ListingState> => {
  try {
    const snap = await db().collection("listings").doc(id).get();
    if (!snap.exists) return { state: "missing" };
    const d = snap.data()!;
    return isPubliclyVisible(d, Date.now()) ? { state: "public", listing: toPublicListing(id, d) } : { state: "hidden" };
  } catch (e) {
    console.error("[seo] listing read failed", (e as Error).message);
    return { state: "unknown" };
  }
});

/* ------------------------------ dealers ------------------------------ */
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const isDealer = (d: Doc) => d.isVerifiedDealer === true || (toMs(d.verifiedUntil) ?? 0) > Date.now();

function toDealer(uid: string, d: Doc): PublicDealer {
  return {
    uid, name: getTraderDisplayName(d), city: text(d.city), bio: maskPhones(text(d.dealerBio) || text(d.bio)),
    image: text(d.dealerLogo) || text(d.photoURL), cover: text(d.dealerCover) || text(d.coverURL), username: text(d.username),
    verifiedDealer: isDealer(d), workingHours: d.workingHours ?? null, followersCount: Number(d.followersCount) || 0,
    averageRating: Number(d.averageRating) || 0, listingsCount: Number(d.listingsCount) || 0,
  };
}

export const verifiedDealers = unstable_cache(
  async (): Promise<PublicDealer[]> => {
    const col = db().collection("publicProfiles");
    const [marked, paid] = await Promise.all([
      col.where("isVerifiedDealer", "==", true).limit(500).get(),
      col.where("verifiedUntil", ">", new Date()).limit(500).get(),
    ]);
    const all = new Map([...marked.docs, ...paid.docs].map((d) => [d.id, toDealer(d.id, d.data())]));
    return [...all.values()];
  },
  ["seo-dealers-v2"],
  { revalidate: HOUR, tags: ["public-dealers"] },
);

export type DealerState = { state: "public"; dealer: PublicDealer; path: string; listings: PublicListing[] } | { state: "missing" | "unknown" };
export const dealerState = cache(async (uid: string): Promise<DealerState> => {
  try {
    const [profile, items] = await Promise.all([
      db().collection("publicProfiles").doc(uid).get(),
      db().collection("listings").where("ownerId", "==", uid).where("status", "==", "approved").orderBy("createdAt", "desc").limit(24).get(),
    ]);
    if (!profile.exists) return { state: "missing" };
    const dealer = toDealer(uid, profile.data()!);
    // The @handle counts only when the usernames registry says it is this account's.
    const handle = normalizeHandle(dealer.username);
    const owns = handle ? (await db().collection("usernames").doc(handle).get()).data()?.uid === uid : false;
    const now = Date.now();
    return {
      state: "public", dealer, path: storePath(uid, owns ? handle : null),
      listings: items.docs.filter((d) => isPubliclyVisible(d.data(), now) && inStock(d.data())).map((d) => toPublicListing(d.id, d.data())),
    };
  } catch (e) {
    console.error("[seo] dealer read failed", (e as Error).message);
    return { state: "unknown" };
  }
});

/** The account behind bratshocar.com/@handle; undefined when it could not be read. */
export const uidOfHandle = cache(async (raw: string): Promise<string | null | undefined> => {
  const handle = normalizeHandle(raw);
  if (!handle) return null;
  try {
    return (await db().collection("usernames").doc(handle).get()).data()?.uid ?? null;
  } catch {
    return undefined;
  }
});

/* ------------------------------ service providers ------------------------------ */
export const providerCount = unstable_cache(
  async () => (await db().collection("serviceProviders").where("visible", "==", true).count().get()).data().count,
  ["seo-provider-count-v1"],
  { revalidate: HOUR },
);
export interface PublicProvider { name: string; city: string; about: string; logo: string }
export const publicProvider = cache(async (id: string): Promise<PublicProvider | null | undefined> => {
  try {
    const d = (await db().collection("serviceProviders").doc(id).get()).data();
    return d?.visible === true ? { name: text(d.name), city: text(d.city), about: maskPhones(text(d.about)), logo: text(d.logo) } : null;
  } catch {
    return undefined;
  }
});

/* ------------------------------ sitemaps ------------------------------ */
const groupQuery = (group: GroupKey) =>
  db().collection("listings").where("status", "==", "approved").where("category", "in", SITEMAP_CATEGORIES[group]);

export const sitemapPages = unstable_cache(
  async (group: GroupKey) => Math.ceil((await groupQuery(group).count().get()).data().count / SITEMAP_PAGE),
  ["seo-sitemap-pages-v1"],
  { revalidate: HOUR, tags: ["public-listings"] },
);

/** One page of at most 1000 addresses; only the fields it needs are transferred. */
export const sitemapListings = unstable_cache(
  async (group: GroupKey, page: number): Promise<SitemapUrl[]> => {
    const snap = await groupQuery(group).orderBy("createdAt", "desc").offset((page - 1) * SITEMAP_PAGE).limit(SITEMAP_PAGE)
      .select("status", "expiresAt", "moderation", "sold", "updatedAt", "createdAt").get();
    const now = Date.now();
    return snap.docs.filter((d) => isPubliclyVisible(d.data(), now) && d.data().sold !== true)
      .map((d) => ({ path: `/listings/${d.id}`, lastmod: toMs(d.data().updatedAt) ?? toMs(d.data().createdAt) }));
  },
  ["seo-sitemap-listings-v1"],
  { revalidate: HOUR, tags: ["public-listings"] },
);
