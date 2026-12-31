# Test results

Run on 2026-12-31 on the final code, on top of `main` at `23d41ca`. Browser and page tests used **local Firebase emulators with invented data**. Production data was never written.

| Test | Result |
|---|---|
| Unit tests, 23 suites | **431 passed, 0 failed** (19 are new, `npm run test:seo`) |
| TypeScript | No errors |
| Production build | Passed |
| Page crawl without JavaScript (status, tags, canonical, structured data, sitemap, robots, private data) | **377 passed, 0 failed** |
| 34 addresses opened as a guest in Chrome, phone size | No script or hydration errors, no sideways scroll |
| Signed-in pages in Chrome | Passed, see below |

## Brief's checklist

| Area | Result |
|---|---|
| Missing listing, city, brand, model, year, guide, dealer | 404 |
| Pending, rejected, removed, expired listing | No data shown to guests or Google, `noindex`, not in the sitemap |
| Every sitemap address | 200, indexable, canonical equals itself |
| Guest | No phone, WhatsApp, address, VIN or map link in the HTML |
| Private pages as a guest | Go to login and return afterwards |
| Signed-in buyer | Sees the number and contact buttons; saving a favourite and searching work |
| Seller | Opens their own pending listing and «إعلاناتي» |
| Admin | Dashboard, review list and pending listing open |
| Script typed into a listing title | Shown as text, does not run |
| Wallet, real estate, profile, add listing, messages | Open for a signed-in user |

During one long run the browser tab crashed on `/wallet` while the computer had little free memory. The page was opened three more times without a crash.

## Not tested

- The real login screens (SMS code, Google). The tests signed in directly to the emulator; login code was not changed.
- Creating, editing and approving a listing from start to finish, sending a chat message, and uploads. Their code was not changed.
- A Vercel preview, real phones, Safari, and dark mode.
- Google's Rich Results Test and Search Console: they need the public site.
