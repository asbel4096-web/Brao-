# Pull Request: enterprise SEO

Branch `feat/enterprise-seo` → `main`. **Do not merge before approval: merging publishes to production.**

## What changes for visitors

- Approved listings, city, brand, dealer and guide pages open without signing in. Before, visitors and Google were sent to the login page.
- Phone, WhatsApp, chat, favourites, comments and posting still need sign-in. Phone numbers inside descriptions are masked for guests.
- New pages: `/cars`, brands, models, years, `/spare-parts`, `/car-services`, their cities, and five Arabic guides.
- The design is the same.

## What changes for Google

- One address everywhere: `www.bratshocar.com` (before: `brao-chi.vercel.app`).
- A sitemap index with real approved listings (before: none).
- Content, titles, canonical addresses and structured data are in the HTML.
- Missing pages answer 404. Private and thin pages are `noindex`.

## Not changed

Flutter, Firestore rules, schemas, authentication, Cloud Functions, `app/api`, `app/admin`, and listing creation, editing and approval.

## Reviewer notes

- Five page files were **moved** into `components/` so that a server page can wrap them. Compare: `app/page.tsx` → `components/home-page.tsx`; `listings/page.tsx` → `components/listings-search.tsx`; `listings/[id]/page.tsx` → `components/listing-details.tsx`; `traders/page.tsx` → `components/trader/dealers-index.tsx`; `store/[handle]/page.tsx` → `components/trader/store-by-handle.tsx`.
- `lib/public-listing.ts` decides which listing fields may leave the server. `lib/guest-access.ts` decides which pages are open.
- Decisions for the owner are in [SEO_AUDIT.md](SEO_AUDIT.md), section 8.
- Rollback steps are in [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

## Files (A added, M changed, D removed)

```text
M .gitignore
A app/(public)/car-services/[city]/page.tsx
A app/(public)/car-services/page.tsx
M app/(public)/cars/[city]/page.tsx
A app/(public)/cars/brand/[brand]/[model]/page.tsx
A app/(public)/cars/brand/[brand]/page.tsx
A app/(public)/cars/page.tsx
A app/(public)/cars/year/[year]/page.tsx
A app/(public)/categories/layout.tsx
M app/(public)/categories/page.tsx
A app/(public)/contact/layout.tsx
M app/(public)/download/page.tsx
A app/(public)/guides/[slug]/page.tsx
A app/(public)/guides/page.tsx
D app/(public)/listings/[id]/layout.tsx
M app/(public)/listings/[id]/page.tsx
M app/(public)/listings/page.tsx
M app/(public)/privacy/page.tsx
A app/(public)/service-providers/[id]/layout.tsx
M app/(public)/service-providers/[id]/page.tsx
A app/(public)/service-providers/layout.tsx
A app/(public)/spare-parts/[city]/page.tsx
A app/(public)/spare-parts/page.tsx
A app/(public)/store/[handle]/not-found.tsx
M app/(public)/store/[handle]/page.tsx
M app/(public)/terms/page.tsx
A app/(public)/traders/[uid]/not-found.tsx
M app/(public)/traders/[uid]/page.tsx
M app/(public)/traders/page.tsx
M app/layout.tsx
M app/page.tsx
M app/robots.ts
D app/sitemap.ts
A app/sitemap.xml/route.ts
A app/sitemaps/[name]/route.ts
M components/guest-gate.tsx
A components/home-page.tsx
M components/listing-card.tsx
A components/listing-details.tsx
A components/listings-search.tsx
A components/seo/dealer-page.tsx
A components/seo/group-pages.tsx
A components/seo/json-ld.tsx
A components/seo/links.tsx
A components/seo/market-page.tsx
M components/site-footer.tsx
M components/sponsored-spotlight.tsx
A components/trader/dealers-index.tsx
A components/trader/store-by-handle.tsx
M components/trader/trader-storefront.tsx
M components/trader/trader-tabs.tsx
A hooks/use-contact-locked.ts
A lib/guest-access.ts
A lib/guides.ts
A lib/public-listing.ts
A lib/seo-market.ts
A lib/seo-server.ts
M lib/seo.ts
A lib/sitemap-response.ts
M lib/wallet/referrals.ts
M next.config.mjs
M package.json
A tests/seo/access.test.ts
A tests/seo/market.test.ts
A tests/seo/public-listing.test.ts
A tsconfig.seo-unit.json
```
