# Firebase compatibility report

| Protected item | Result |
|---|---|
| Flutter app | Not touched |
| Collection schemas | No field, collection or index added |
| Authentication | Not touched |
| Firestore and Storage rules | Not touched |
| Cloud Functions, `app/api/` | Not touched |
| Existing records | Never written by the new server code; it only reads |
| Listing creation, editing, approval, publishing | Not touched |

## How the server reads data

- With the site's existing Firebase Admin credentials (server environment only; the module is marked `server-only`, so a build fails if a browser file imports it).
- The Admin SDK is not limited by Firestore rules, so the code applies the public rule itself: `status == "approved"`, not moderated, not expired. Anything else returns no data.
- Only a fixed list of fields leaves the server. **Never sent:** phone, WhatsApp, address, map link, coordinates, VIN, e-mail, moderation notes. Phone numbers typed inside titles, descriptions and dealer bios are masked.
- Existing field values are used as they are (`approved`, Arabic category and city names).
- Results are cached for 10 minutes to an hour, so crawlers do not cause a read for each visit on list pages. Each opened listing page costs a read.

After the page opens, the browser loads the live document exactly as before, under the Firestore rules.

## Limitations to know

1. **Phone numbers are hidden on the page, not in the database.** The current rules already let anyone read an approved `listings` document, including `phone`. That was so before this work. Closing it needs a rules and data change that also affects Flutter.
2. **Real estate.** `real_estate_listings` needs sign-in. Showing it to Google would mean bypassing that rule, so it was not done. **Dependency:** you would have to allow public reading of approved properties in `firestore.rules`, and check the change with the Flutter app. After that, property pages can be added the same way as cars.
3. **Preview deployments** need the same Admin variables to show server data.
