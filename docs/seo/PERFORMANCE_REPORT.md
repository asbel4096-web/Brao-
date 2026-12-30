# Performance report

## What was changed

| Change | Effect |
|---|---|
| Listing, city, dealer and guide content is in the HTML | Text and links no longer wait for JavaScript, sign-in state and Firestore |
| First cards and the listing photo start visible | No fade before the largest paint |
| `/categories` imports only the 24 icons it uses | Page code 163 kB → 3.1 kB; first load 410 kB → 244 kB |
| Home page keeps one screen of space until its sections arrive | Layout shift 1.177 → 0.005 (both measured on this branch) |
| Marketplace pages cached for 10 minutes | No Firestore read for each visit |

## Laboratory measurements

Final build, local server, test data, one run per page. Phone screen, 4× slower processor, 1.6 Mbit/s, 150 ms delay. Images were not real photos.

| Page | Largest paint (LCP) | Layout shift (CLS) |
|---|---|---|
| `/` | 1.5 s | 0.005 |
| `/listings` | 0.9 s | 0 |
| `/cars/tripoli` | 1.0 s | 0 |
| `/listings/{id}` | 1.1 s | 0 |
| `/guides/engine-oil-guide` | 1.0 s | 0 |
| `/categories` | 1.7 s | 0 |

Google's "good" limits are LCP 2.5 s and CLS 0.1.

## Limits of these numbers

- They are not real-visitor numbers. Real listing photos and Libyan networks will be slower. Use the Core Web Vitals report after launch.
- The old production pages were not measured with the same tool, so no "before" LCP is claimed. The live server answered in 0.5–1.3 s on the audit day.
- INP (reaction to taps) was not measured.

## Still possible later

- First load is about 330 kB on `/`, `/listings` and listing pages, mostly Firebase and animation code. Reducing it means loading Firebase later, which touches sign-in, so it was left alone.
