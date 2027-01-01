import { electronicsPages } from "@/lib/electronics/server";
import { GUIDES } from "@/lib/guides";
import { partsPages } from "@/lib/parts-stores/server";
import { indexableLandingPaths, parseSitemapName, urlsetXml, type GroupKey, type SitemapUrl } from "@/lib/seo-market";
import { dealerState, groupListings, providerCount, sitemapListings, verifiedDealers } from "@/lib/seo-server";
import { xmlResponse } from "@/lib/sitemap-response";
import { trustedStoresOpen } from "@/lib/trusted-stores/server";

export const dynamic = "force-dynamic";

const STATIC = ["/", "/listings", "/categories", "/download", "/contact", "/privacy", "/terms"];

async function urls(group: string, page: number): Promise<SitemapUrl[]> {
  switch (group) {
    case "static":
      return [...STATIC, ...((await providerCount()) > 0 ? ["/service-providers"] : []), ...((await trustedStoresOpen()) ? ["/trusted-stores"] : [])].map((path) => ({ path }));
    case "guides":
      return [{ path: "/guides" }, ...GUIDES.map((g) => ({ path: `/guides/${g.slug}`, lastmod: Date.parse(g.updated) }))];
    case "categories": {
      const [vehicles, parts, services] = await Promise.all([groupListings("vehicles"), groupListings("parts"), groupListings("services")]);
      return indexableLandingPaths({ vehicles, parts, services });
    }
    case "dealers": {
      // The address a dealer page calls its own (/@handle when there is one).
      const dealers = await Promise.all((await verifiedDealers()).slice(0, 200).map((d) => dealerState(d.uid)));
      if (dealers.some((d) => d.state === "unknown")) throw new Error("a dealer could not be read");
      const open = dealers.flatMap((d) => (d.state === "public" && d.listings.length ? [{ path: d.path }] : []));
      return dealers.length ? [{ path: "/traders" }, ...open] : [];
    }
    case "electronics":
      return electronicsPages(Date.now());
    case "parts-stores":
      return partsPages();
    default:
      return sitemapListings(group as GroupKey, page);
  }
}

export const GET = (_: Request, { params }: { params: { name: string } }) =>
  xmlResponse(async () => {
    const name = parseSitemapName(params.name);
    if (!name) return null;
    const rows = await urls(name.group, name.page);
    return rows.length ? urlsetXml(rows) : null;
  });
