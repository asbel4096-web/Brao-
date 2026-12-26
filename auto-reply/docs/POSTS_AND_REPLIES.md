# Posts and replies

The page `/dashboard/posts` controls automatic replies for each post.

## How a comment is answered

1. A keyword rule that matches, unless the post has rules switched off.
2. The post's own template.
3. The account's template.
4. The general ready-made reply for that kind of question, or AI when it is on and the kind is not recognised.
5. The general template, when nothing above can answer.

A template with a missing fact (a price, for example) holds the reply for a person. It does not fall through to another template. A missing customer name is left out instead.

## A post's state

| State | Result |
| --- | --- |
| Follows the account (default) | The account's mode and category table decide, as before this feature |
| On | Replies by itself to the kinds chosen for this post, whatever the account's mode |
| Off | Every reply waits for a person |

Always stronger than a post's settings: the emergency stop, the account's automatic-replies switch, `PUBLISHING_ENABLED`, the safety checks, and the limit of three replies to one person on one post in 24 hours. Complaints, insults, spam and attempts to give the AI orders are never answered automatically.

The reply limit counts automatic replies only. A reply that was refused or stopped before it was sent gives its place back.

## Reading posts

- Facebook: `/{page}/published_posts`. Instagram: `/{user}/media`. 25 posts per account on each request; older posts on demand.
- Posts are read when the page opens, if the last reading is older than 15 minutes.
- Pictures go through the app's own address, and only from Meta's picture servers.
- The page shows up to 1,000 stored posts.

## TikTok

Not connected, and the page says so. The official way is TikTok API for Business, Accounts API: list the account's own videos, list comments, reply, and receive `comment.update` events. The owner must first:

1. Have a TikTok Business account.
2. Submit TikTok's "Accounts API Access Application Form" (needed since 20 March 2026).
3. After approval, create a developer app with the "TikTok Accounts" scope.

The ordinary TikTok Display API cannot read or answer comments. Source: https://business-api.tiktok.com/portal/docs/manage-comments-on-owned-tiktok-videos/v1.3

## Instagram comments without an event

Meta sends Instagram `comments` events only to apps with Advanced Access (App Review and Business Verification). Until then the server reads new comments itself: `src/lib/services/instagram-reader.ts` asks for the newest 25 posts and up to 30 comments on each, at most once every 45 seconds. A reading starts when any Meta event arrives, when the overview is opened, and with the scheduled sweep once that is running. Without one of these nothing is read.

- The first reading covers the last 2 hours; later ones start where the last one ended, at most 24 hours back.
- Comments on older posts, and replies under a comment, are not read.
- A comment that the account already answered by hand is left out. An event and a reading of the same comment give one reply.
- The log line `instagram_read` shows how many comments Instagram counts (`counted`) and how many it let us read (`readable`).
