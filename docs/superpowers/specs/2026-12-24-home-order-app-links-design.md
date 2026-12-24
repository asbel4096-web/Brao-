# Home section order + shared links open the app

Approved by the owner 2026-12-24.

**Why:** the owner wants to order every home section from the dashboard, and a shared listing to open in the app
instead of the website.

**App links.** The Android app already declares verified links for www.bratshocar.com; the site never served the proof.
Serve `/.well-known/assetlinks.json` (release key + the two other release keys registered in Firebase for
`com.bratshocar.app`; never the debug key) and `/.well-known/apple-app-site-association` (team F32MBHW677) as static files.
iOS additionally needs the Associated Domains entitlement in its next build. No rules or function changes.

**Order.** Additive fields on `homepageConfig/main`: `webOrder: string[]`, `webHidden: string[]`. The old
`sectionsOrder` / `enabledSections` stay untouched and only decide whether banners start visible when `webHidden` is absent.
Unknown keys are ignored; a section missing from the saved order goes after its nearest earlier default neighbour (same rule as the app).
The search box can move but never be hidden. The footer stays last.
The app list edits the existing `taxonomy` nodes (`kind: home_section`, `order` / `active`) that the app reads live.

**Approaches:** one shared order (rejected: the two home pages have different sections); two lists in the existing tab (chosen);
a new admin page (rejected: duplicates the tab that already exists).

**No reorder flash:** sections other than search wait for the config, at most 1.5 s, then the order is fixed for that view.
