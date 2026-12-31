# Deployment guide

**Deploying waits for your explicit approval.** Merging into `main` publishes to production on Vercel.

## Before merging

1. Open the Vercel preview of the Pull Request.
2. Check that Production has `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL` and `FIREBASE_ADMIN_PRIVATE_KEY` (the site already uses them). `NEXT_PUBLIC_SITE_URL` may be missing; a `vercel.app` value is ignored on purpose.
3. No new variable, package, index, rule or function is needed.

## After merging (10 minutes)

| Check | Expected |
|---|---|
| `https://www.bratshocar.com/robots.txt` | names `https://www.bratshocar.com/sitemap.xml` |
| `/sitemap.xml` and `/sitemaps/vehicles-1.xml` | real listings on `www.bratshocar.com` |
| A listing in a private window | opens, has no phone number, shows the login button |
| The same listing signed in | call, WhatsApp and chat work |
| `/listings/does-not-exist` | 404 |
| `/wallet` in a private window | goes to login |
| Vercel runtime errors | nothing new |

Then follow [GOOGLE_SEARCH_CONSOLE_GUIDE.md](GOOGLE_SEARCH_CONSOLE_GUIDE.md).

## Rollback

**Fastest:** Vercel → project `brao` → Deployments → the previous production deployment (commit `1ab1cb8`) → **Instant Rollback**.

**In Git:** revert the merge commit through a Pull Request:

```powershell
git revert -m 1 <merge-commit>
```

No data was changed, so nothing in Firebase needs to be restored. If the pages had already been indexed, a rollback closes them to Google again.
