# Native app plan (Android and iPhone)

Replaces the WebView app in `mobile/`. Everything the dashboard does is drawn by Flutter itself. No WebView, no browser, no PWA.

## What was found first

- The dashboard is a thin client: every action already goes through `/api/…`. The app uses the **same** addresses, database and rules. Nothing is copied or migrated.
- Those addresses knew only a browser cookie, so three things were missing: signing in with a token, connecting Meta accounts from an app, and notifications.
- Bratsho Car is read as a design reference only: its colours, Inter and Tajawal fonts, spacing, Lucide icons, Riverpod and go_router. Its code and project are not changed.
- **Vercel's own sign-in protects the trial address.** It answers every app with a redirect to Vercel. See "What the owner decides".

## Server additions

All new, under `/api/app/`. Website behaviour is unchanged.

| Address | Purpose |
| --- | --- |
| `Authorization: Bearer …` on every existing address | The person's one-hour Firebase token instead of a cookie. The header is judged alone, never mixed with a cookie. |
| `GET /api/app/config` | Public values the app needs before sign-in |
| `POST /api/app/session` | Opens waiting invitations after sign-in |
| `POST /api/app/connect`, `POST /api/app/connect/finish` | Meta's window. Only the person who started can finish |
| `PUT` and `DELETE /api/app/devices` | A phone's notification address, in the new collection `autoReplyDevices` |
| `DELETE /api/app/account` | Deleting one's own account, required by both stores |

Notifications: a comment needs a decision, a reply was not published, an account needs reconnecting. They never contain the customer's words.

## Screens

| Tab | Covers these dashboard pages |
| --- | --- |
| Home | Overview, emergency stop, state of publishing |
| Comments | Inbox, pending approvals, published replies, details and history |
| Posts | Posts, filters, bulk changes, templates, copy, test, reply log |
| Accounts | Connected accounts, Facebook, Instagram, connect, disconnect, settings of each |
| More | Rules, AI, analytics, usage, plans, team, security, settings, platform, language, appearance, legal |

Arabic right to left and English left to right, light and dark.

## The one exception to "no browser"

Meta allows signing in to Facebook and Instagram only in its own page inside the phone's **system sign-in window** (ASWebAuthenticationSession on iPhone, Auth Tab on Android). It opens over the app and closes by itself. It appears only while connecting an account. No other function leaves the app. "Open the post" opens the Facebook or Instagram app if it is installed, and otherwise copies the link.

## What the owner decides

1. **An address the app can reach**: either switch off Vercel's sign-in for the trial version, or publish a production version. The dashboard keeps its own sign-in in both cases.
2. **Notifications**: register an Android and an iPhone app in Firebase, upload an Apple push key, give the server's service account the role `roles/firebasecloudmessaging.admin`, and turn on Push Notifications for `com.bratsho.autoreply` at Apple.
3. **Stores**: a Google Play signing key, store listings, and the missing legal details.
