import { electronicsInSitemap } from "@/lib/electronics/server";
import { GROUPS, indexableLandingPaths, sitemapIndexXml, type GroupKey } from "@/lib/seo-market";
import { groupListings, sitemapPages, verifiedDealers } from "@/lib/seo-server";
import { xmlResponse } from "@/lib/sitemap-response";

/** The sitemap index. Groups without listings are left out: an empty sitemap file is an error to Google. */
export const dynamic = "force-dynamic";

export const GET = () =>
  xmlResponse(async () => {
    const keys = Object.keys(GROUPS) as GroupKey[];
    const [pages, dealers, electronics] = await Promise.all([Promise.all(keys.map((k) => sitemapPages(k))), verifiedDealers(), electronicsInSitemap()]);
    const [vehicles, parts, services] = await Promise.all([groupListings("vehicles"), groupListings("parts"), groupListings("services")]);
    const names = [
      "static", "guides",
      ...(indexableLandingPaths({ vehicles, parts, services }).length ? ["categories"] : []),
      ...(dealers.length ? ["dealers"] : []),
      ...(electronics ? ["electronics"] : []),
      ...keys.flatMap((k, i) => Array.from({ length: pages[i] }, (_, n) => `${k}-${n + 1}`)),
    ];
    return sitemapIndexXml(names.map((n) => ({ path: `/sitemaps/${n}.xml` })));
  });
