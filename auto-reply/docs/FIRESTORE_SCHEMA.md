# Firestore collections

All collections are new. No existing collection, rule or index was changed. Browsers cannot read any of these: the project's current rules deny every unknown collection, and a test confirms it against the website's `firestore.rules`.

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
| `autoReplyAiCache` | Reuses an AI answer for the same question |
| `autoReplyRateLimits` | Request limits shared by all servers |

## Not stored

The commenter's name and ID. The ID becomes a keyed hash, used only to limit repeated replies.

## Retention

Comments, posts, cached answers and logs carry `expireAt`. The hourly sweep deletes them. Comments last 7 to 365 days, 90 by default.

## Indexes

`firestore.indexes.auto-reply.json` lists the indexes the app needs. **Do not deploy that file alone**: Firebase treats an index file as the complete list and may offer to delete the others. Merge its entries into the project's main index file first. Until they exist, comment filters, logs and the queue will fail. A filter that combines several fields may need one more index: Firestore's error in the server log contains the link that creates it.
