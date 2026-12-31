# Google Search Console guide

Nothing was submitted to Google. No access to Search Console was available, and no page is claimed to be indexed. Do these steps **after** the deployment.

1. Open <https://search.google.com/search-console> and add a **Domain** property: `bratshocar.com`.
2. Google shows a TXT record. Add it where the domain's DNS is managed, then press **Verify**.
3. Open **Sitemaps**, enter `https://www.bratshocar.com/sitemap.xml` and submit.
4. Use **URL inspection** → **Test live URL** on these pages, then **Request indexing**:
   - `https://www.bratshocar.com/`
   - `https://www.bratshocar.com/cars`
   - `https://www.bratshocar.com/cars/tripoli`
   - one listing and one guide
5. Check two listings in the [Rich Results Test](https://search.google.com/test/rich-results).
6. Add the site to Bing Webmaster Tools too; it can import from Search Console.

## Every week for the first two months

| Report | What to look for |
|---|---|
| Pages | "Indexed" rising. "Excluded by noindex" is normal for account pages and small city pages |
| Pages → Soft 404, Duplicate | Should fall. If the canonical shown is `brao-chi.vercel.app`, report it |
| Performance | Real queries and pages with many views but few clicks |
| Core Web Vitals | Appears only after enough real visits |
| Merchant listings / Product | Warnings about missing optional fields are not errors |

New pages usually need days to weeks. Rankings are Google's decision and cannot be guaranteed.
