# Architecture

Bratsho Auto Reply is a separate Next.js application in `auto-reply/`. It is independent of Bratsho Car: it has its own packages, its own hosting project and its own Firebase project (`bratsho-auto-reply`), so accounts and data are never shared.

## How a comment is answered

1. Meta calls `POST /api/meta/webhooks`.
2. The app checks `X-Hub-Signature-256` against the raw body. A bad signature gets 401 and nothing is stored.
3. The Page or Instagram account in the event is looked up. An unknown or disconnected account is ignored.
4. The comment and its job are written in one transaction, using the comment's ID as the document ID. A repeated event finds the document and stops.
5. The app answers 200, then works on the job in the background (`after()`).
6. The engine decides, in this order: the customer's own rules, built-in keywords with templates, then AI.
7. The reply is checked. It is then published, or left for a person.
8. The scheduled function `autoReplySweep` calls `/api/auto-reply/process` every minute to retry failures and finish work lost in a crash. Once an hour it renews Instagram tokens and deletes expired data.

## Why this queue

| Option | Decision |
| --- | --- |
| Firestore documents with leases, plus a one-minute sweep | **Chosen.** Comment and job are saved together, so neither can be lost alone. No new service. |
| Cloud Tasks | Good at scale, but the task cannot be created in the same transaction as the comment. |
| Vercel cron alone | The current Hobby plan runs cron jobs once a day. |

A job is held for two minutes by one worker. Retries wait about 30 s, 2 min, 8 min, 32 min and 2 h, with six attempts at most.

## Never replying twice

Before sending, the comment moves to `publishing` in a transaction. If Meta's answer is lost (timeout, crash), the result is unknown, so the reply is **not** sent again: the comment shows as failed and a person checks it. The app's own replies are recognised and ignored.

## Deciding

- **Rules**: exact text, contained words or a category, ordered by priority.
- **Keywords**: Arabic (including Libyan wording) and English. Letters are normalised (أ/ا, ة/ه, diacritics).
- **AI**: only when the first two gave no answer, the plan and settings allow it, and the spending limits have room.

Every reply is checked for prices, numbers, links and availability claims that are not in the verified facts. A template with a missing fact is never used.

| Mode | Behaviour |
| --- | --- |
| Manual | Suggests, never publishes by itself. New accounts start here. |
| Hybrid | Each category is automatic, reviewed or ignored. |
| Automatic | AI looks after every comment without review. It may state what the business's own post says. When the answer is missing or fails a check, it publishes an invitation to message the page instead. Spam, insults, praise and remarks get no reply. Only two things still wait: a legal threat, and an unclear comment when AI itself is down or over its limit. A post with its own on/off choice keeps it. |

## Bratsho Car listings

**Not connected.** The listings are in another Firebase project, so this source finds nothing until a read-only link is built. The code below was written for one shared project.

`src/lib/listings/index.ts` is the only file that reads `listings`, and it only reads. It uses listings the public can see. A car is tied to a post by a listing link in the post, or by a person in the comment's details. Only a platform administrator can give a customer access to this source.

## Code map

| Folder | Content |
| --- | --- |
| `src/app/api` | Routes |
| `src/app/dashboard` | The 15 sections and the platform administrator's page |
| `src/lib/automation` | Rules, keywords, templates, safety checks, decision |
| `src/lib/ai` | Providers, cache, cost |
| `src/lib/meta` | Graph API for Facebook and Instagram |
| `src/lib/queue`, `src/lib/services` | Jobs, pipeline, accounts, members, deletion |
| `src/lib/security` | Encryption, sessions, roles, request limits |
| `functions` | The scheduled sweep |

Your prompt listed separate `functions/src/webhooks` and `workers`. Webhooks and workers live in the web app instead, so there is one copy of the logic and one place for secrets.
