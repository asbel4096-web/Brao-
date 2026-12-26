# Security

| Risk | Protection |
| --- | --- |
| Forged webhook | HMAC signature on the raw body, compared in constant time |
| Repeated webhook | Comment ID is the document ID |
| One customer reading another's data | The role is read from the database on every request, and each document's tenant is checked |
| Stolen access tokens | AES-256-GCM, bound to the tenant and account. Never sent to the browser. |
| Stolen Firebase key | The deployed app can run without one: Google accepts only this Vercel project's short-lived token |
| Forged login return | Signed, short-lived state tied to the user and a cookie |
| Stolen session | HTTP-only cookie, checked for revocation. "Sign out everywhere" ends every session. |
| Request from another site | Origin check on every change, plus SameSite cookies |
| Script injection | Content Security Policy with a new nonce per request |
| Comment that gives orders to AI | Suspicious text never reaches AI. AI has no tools and returns only checked JSON. |
| Invented price or link | Checked against verified facts before publishing |
| Runaway AI cost | Daily and monthly limits, reserved before each call |
| Abuse | Request limits per user and route |

## Roles

| Role | Can |
| --- | --- |
| Viewer | See comments and numbers |
| Moderator | Also approve, reject and stop publishing |
| Tenant administrator | Also accounts, rules, settings, team |
| Tenant owner | Also delete all data |
| Super administrator | Uses the admin panel: customers, all accounts, problems, activity, plans, server. The panel never returns comment text or keys. Set by `SUPER_ADMIN_UIDS`, never from the dashboard. |

## Changing the encryption key

Put the old key in `TOKEN_ENCRYPTION_KEY_PREVIOUS` and the new one in `TOKEN_ENCRYPTION_KEY`. Old tokens stay readable and are rewritten when an account is renewed or reconnected. Keep the old key until every account has been reconnected: it also lets a Meta deletion request find older data.

## Known limits

- The encryption key is an environment variable, not a key service such as Cloud KMS.
- Accounts with two-step verification cannot sign in here yet.
- `npm audit`: 0 known vulnerabilities in shipped packages. Three (two critical) remain in the test runner, which is never deployed. Fixing them needs Node 20.19 or newer; this computer has 20.3.1.
- No outside security review has been done.
