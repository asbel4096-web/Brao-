import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/**
 * robots.txt: only what search engines must not fetch at all. Pages that need a sign-in are kept out of
 * results by the noindex header in next.config.mjs, and a crawler has to be able to fetch a page to see
 * its noindex, so those pages are not blocked here. Images, CSS and JavaScript stay open.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
