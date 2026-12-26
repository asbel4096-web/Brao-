# Meta integration audit

Meta's documentation was read on 2026-12-26. The live App Dashboard was opened with the owner on 2026-12-26. With their approval, two use cases, the permissions below and one redirect address were added; WhatsApp and ads settings were not touched. Items marked "recorded" come from project records dated 2026-12-25, and items marked "not checked" still need a look.

## The existing app

| Item | State |
| --- | --- |
| App | `bratsho`, App ID 4680263668888130 |
| Mode | Published (seen) |
| Use cases | Marketing API, app ads, WhatsApp, Pages, Instagram (seen) |
| Facebook Login for Business | Added. Redirect address: `https://bratsho-auto-reply-staging.vercel.app/api/meta/oauth/callback`. No deauthorize or data deletion address yet (seen) |
| Instagram login | Not added |
| Facebook/Instagram permissions | The five `pages_*` permissions, `instagram_basic` and `instagram_manage_comments` are "ready for testing" (seen) |
| Access level | None recorded for Pages or Instagram |
| Webhook | Not configured (recorded) |
| Business verification | Not completed (recorded) |
| Second app needed? | No reason found. This app accepted both needed use cases. |

The WhatsApp use case gives no right to read or answer Facebook or Instagram comments.

## Compatibility

| Need | Facebook Pages | Instagram, linked to a Page | Instagram alone |
| --- | --- | --- | --- |
| Login | Facebook Login for Business | Facebook Login for Business | Instagram login |
| Permissions | `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`, `pages_manage_engagement`, `pages_manage_metadata` | The same, plus `instagram_basic`, `instagram_manage_comments` | `instagram_business_basic`, `instagram_business_manage_comments` |
| Webhook field | `feed` | `comments` | `comments` |
| Reply call | `POST /{comment-id}/comments` | `POST /{ig-comment-id}/replies` | `POST /{ig-comment-id}/replies` |
| Token life | Page tokens made from a long-lived token do not expire on a date | Same | 60 days, renewed by the app |

Graph API version: v27.0.

## Limits

- Personal Instagram accounts are not supported. The account must be professional, and public for comment webhooks.
- Instagram accepts replies to top-level comments only, and not on hidden comments or live video.
- The app must be published (Live) to receive real webhooks.
- Meta's pages disagree on whether the Instagram `comments` webhook needs Advanced Access. Plan for it.
- Meta now offers a third setup, "Unified Login", and recommends it for new integrations. It is **not implemented**; the two setups used here are documented and supported.

## Needed to serve other businesses

Advanced Access to each permission, which requires Business Verification and App Review. The dashboard will say whether Tech Provider onboarding also applies (not checked). Until then only people with a role on the app can connect their accounts.

Nothing here has been approved by Meta.
