# Firestore collections

The collections live in their own Firebase project, `bratsho-auto-reply`. Nothing in Bratsho Car's project was changed. Browsers cannot read any of these: `firestore.rules` denies everything, and a test confirms it.

| Collection | Document ID | Content |
| --- | --- | --- |
| `autoReplyTenants` | tenant ID | Name, status |
| `autoReplyMembers` | `{tenant}_{uid}` or an invitation | Email, role, status |
| `autoReplyAccounts` | `{platform}_{external ID}` | Page or Instagram account, mode, category choices |
| `autoReplyTokens` | same as the account | Encrypted access token, expiry |
| `autoReplyRules` | automatic | Owner's rules |
| `autoReplyPrompts` | tenant ID | Business facts, tone, templates |
| `autoReplySettings` | tenant ID | Emergency stop, AI limits, retention. The document `platform` holds the platform-wide stop. |
| `autoReplyComments` | `{platform}_{comment ID}` | Comment, decision, reply, status |
| `autoReplyQueue` | same as the comment | Job state, attempts, next try |
| `autoReplyLogs` | automatic | Who did what; Meta deletion requests |
| `autoReplyUsage` | `{tenant}_{day or month}` | Counters and AI cost |
| `autoReplyPlans` | plan ID | Limits |
| `autoReplySubscriptions` | tenant ID | Plan, status, end date |

Three more were needed:

| Collection | Why |
| --- | --- |
| `autoReplyPosts` | Post text and the car it shows, so that Meta is not asked for every comment |
| `autoReplyPostSettings` | One post's own reply settings and its count of automatic replies. Same ID as the post. Never expires. A post without a document follows its account |
| `autoReplyAiCache` | Reuses an AI answer for the same question |
| `autoReplyRateLimits` | Request limits shared by all servers |

Added later, all optional, so older documents stay valid: `replyTemplate` and `postsSyncedAt` on accounts, `generalReply` on prompt settings, `postCounted` on comments, and `image`, `kind`, `publishedAt` and `commentsCount` on posts.

## Not stored

The commenter's name and ID. The ID becomes a keyed hash, used only to limit repeated replies.

## Retention

Comments, posts, cached answers and logs carry `expireAt`. The hourly sweep deletes them. Comments last 7 to 365 days, 90 by default.

## Indexes

`firestore.indexes.auto-reply.json` lists the indexes the app needs. Deploy it, with the rules, **only to the project `bratsho-auto-reply`**: in any other project it would replace that project's rules and could delete its indexes. A filter that combines several fields may need one more index: Firestore's error in the server log contains the link that creates it.
