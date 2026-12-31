# Route architecture

| Address | Rendering | Google | Structured data |
|---|---|---|---|
| `/` | static, refreshed every 10 min | index | Organization, WebSite |
| `/listings` | static, 10 min, then live search in the browser | index | – |
| `/listings/{id}` | on each request | index when approved; **404** if missing; `noindex` and no data if pending, rejected, removed or expired | Product + Offer (price in LYD and a photo required), BreadcrumbList |
| `/cars`, `/cars/{city}`, `/cars/brand/{brand}`, `/cars/brand/{brand}/{model}`, `/cars/year/{year}` | cached 10 min | index from 3 listings; unknown name → 404 | BreadcrumbList |
| `/spare-parts`, `/spare-parts/{city}`, `/car-services`, `/car-services/{city}` | cached 10 min | index from 3 listings | BreadcrumbList |
| `/traders` | cached 10 min | index when a verified dealer exists | BreadcrumbList |
| `/@{name}` (also `/store/{name}`) , `/traders/{uid}` | on request | verified dealer with listings; canonical is `/@{name}` | AutoDealer, BreadcrumbList |
| `/service-providers`, `/service-providers/{id}` | client page, server tags | index when a provider is visible | – |
| `/guides`, `/guides/{slug}` | static | index | Article, BreadcrumbList |
| `/categories`, `/contact`, `/download`, `/privacy`, `/terms`, `/delete-account` | as before | index | – |
| Account, wallet, chat, posting, admin, real estate and similar | as before, sign-in required | `X-Robots-Tag: noindex` | – |

## Sitemaps

`/sitemap.xml` is an index. It names `/sitemaps/static.xml`, `guides.xml`, `categories.xml` (indexable city, brand, model and year pages), `dealers.xml`, `vehicles-N.xml`, `parts-N.xml` and `services-N.xml`. Listing files are paged and cached. Sold, hidden and expired listings are left out. Empty groups are not listed.

## Who can open what

`lib/guest-access.ts` holds the one list of pages open to guests. A test compares it with every page in `app/` and with the `noindex` headers in `next.config.mjs`, so a new private page cannot be forgotten.

## Redirects

`/listing/{id}` → `/listings/{id}` still works. `bratshocar.com` → `www.bratshocar.com` is done by Vercel. No existing address was removed.

## Electronics, when its branch is merged

That branch edits the old `app/sitemap.ts` and `components/guest-gate.tsx`, so expect conflicts. Move its public addresses into `lib/guest-access.ts`, and its sitemap entries into a new group beside the existing ones in `lib/seo-market.ts`.
