# SEO audit — www.bratshocar.com

Audited on 2026-12-30/31. Production commit `1ab1cb8` (same as `main`). Data was read anonymously through the public Firestore rules; nothing was written.

## 1. Current architecture

| Part | What it is |
|---|---|
| Framework | Next.js 14.2.25 App Router, React 18, TypeScript, Tailwind |
| Hosting | Vercel project `brao`; `bratshocar.com` redirects (308) to `www.bratshocar.com`; `brao-chi.vercel.app` serves the same site |
| Data | Firebase (Firestore, Auth, Storage), shared with the Flutter app. The Flutter app stays the source of truth |
| Rendering | Almost every page is a client component that reads Firestore in the browser |
| Access | `GuestGate` sent every visitor who was not signed in to `/login`, except on the home, legal, contact and download pages |

## 2. SEO problems found

| # | Problem | Evidence | Severity |
|---|---|---|---|
| 1 | Marketplace pages closed to visitors **and to Google** | Without JavaScript, every page except the home page held 71 characters of text, no `h1`, no links to listings | Critical |
| 2 | The sitemap listed no listing | It asked for `status == "active"`; the real value is `approved`. The error was swallowed. 10 addresses in all | Critical |
| 3 | Sitemap, robots and canonical tags named `brao-chi.vercel.app` | Google was told that the original site is the preview domain | Critical |
| 4 | City pages always empty | The same wrong status value | High |
| 5 | Same title on most pages, brand name twice on others | Most pages inherited the home title | High |
| 6 | Soft 404s | An unknown listing, city or property answered 200 | High |
| 7 | No structured data | No JSON-LD on any page | Medium |
| 8 | Broken internal link | `/dealers` does not exist (the page is `/traders`) | Low |

## 3. Indexing risks

- Two domains with the same content. Canonical tags now decide; the preview domain keeps working because older app versions may call its API.
- **The catalogue is small**: 17 approved listings on the audit day (14 in Tripoli). Pages for cities, brands or years with fewer than 3 listings would be thin, so they stay `noindex` until they fill up.
- 8 of the 17 descriptions contain the seller's phone number. Once pages are public these would be copied by scrapers, so numbers are masked for visitors.
- Real estate cannot be indexed: its Firestore rules require sign-in.

## 4. Performance problems

- The visible content waited for JavaScript, then for sign-in state, then for Firestore.
- Cards and the listing photo started invisible (`opacity: 0`) and faded in, which delays the largest paint.
- `/categories` loaded the entire icon library (about 160 kB of JavaScript).

Details and measurements: [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md).

## 5. Missing pages

`/cars`, brand, model and year pages, `/spare-parts`, `/car-services` and their city pages, and Arabic guides.

## 6. Implementation plan (carried out on `feat/enterprise-seo`)

1. One site address, correct robots, sitemap index with one file per section, unique tags, canonical addresses, real 404s.
2. Open approved vehicles, parts, services and dealers for reading. Phone, WhatsApp, chat, favourites and posting still need sign-in (your decision on 2026-12-30).
3. Server-rendered listing, city, brand, model, year, parts, services and dealer pages with structured data.
4. Five original Arabic guides linked to the marketplace.
5. Tests, reports, Pull Request. No deployment without approval.

## 7. Files

**Changed or added:** see [PULL_REQUEST_SUMMARY.md](PULL_REQUEST_SUMMARY.md).

**Left untouched:** the Flutter app, `firestore.rules`, `storage.rules`, `functions/`, `app/api/`, `app/admin/`, authentication, and every page that creates, edits, approves or publishes a listing.

## 8. Needs your decision (nothing was changed)

1. **Trust labels.** The listing page shows «تاجر موثّق», «إعلان موثّق» and «متوسط الرد: خلال ساعة» for *every* seller. These are fixed texts, not facts about the seller. They are marked so Google does not quote them, but they should be shown only when true.
2. **Home page claims.** «آلاف السيارات» and «لآلاف المستخدمين» do not match 17 listings. «سوق السيارات الأول في ليبيا» needs proof.
3. **Real estate.** Opening it to Google needs a Firestore rule change, which this project does not allow. The dependency is explained in [FIREBASE_COMPATIBILITY_REPORT.md](FIREBASE_COMPATIBILITY_REPORT.md).
4. **Electronics.** The section is unfinished work on another branch, so it has no pages here.
