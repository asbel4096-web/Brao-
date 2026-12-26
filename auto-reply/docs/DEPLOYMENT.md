# Deployment

A protected staging version is at https://bratsho-auto-reply-staging.vercel.app. Each step below changes a live service and needs the owner's decision.

1. **Vercel project.** `bratsho-auto-reply` exists and is separate from the website's project `brao`. It is not connected to GitHub: publish from the `auto-reply` folder. Vercel's Hobby plan is for non-commercial use, so a paid service needs a paid plan.
2. **Address.** Add a subdomain, then add it to Firebase Authentication's authorised domains.
3. **Variables.** Enter them as described in [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md). Previews must use the staging Firebase project, not production.
   Firebase access needs no key: follow [FIREBASE_ACCESS.md](FIREBASE_ACCESS.md).
4. **Rules and indexes.** `firebase deploy --only firestore --project bratsho-auto-reply`. Never run it against another project: it would replace that project's rules.
5. **Sign-in.** In the Firebase console, turn on Email/Password and Google.
6. **Scheduled function.** From `auto-reply/`:

       npm install --prefix functions
       firebase functions:secrets:set AUTO_REPLY_WORKER_SECRET --project PROJECT
       firebase deploy --only functions:auto-reply --project PROJECT

   Use the same secret as `WORKER_SECRET`. The command asks for `AUTO_REPLY_URL`. The codebase name keeps the existing functions out of this deploy: stop if Firebase offers to delete any function.
7. **Meta.** Follow [META_SETUP.md](META_SETUP.md).
8. **First customer.** Sign in with a user listed in `SUPER_ADMIN_UIDS`, open "Customers and plans", and add the business.
9. **Trial.** Keep `PUBLISHING_ENABLED=false` and read what it would have answered for a few days.
10. **Go live.** Set it to `true` and redeploy. Start in manual mode.

Do staging first, all the way to step 9.

## Stopping

- The "Stop publishing" button stops one customer. "Stop the whole platform" stops everyone.
- Setting `PUBLISHING_ENABLED=false` and redeploying is the last resort.
- Staging: the stored Preview value is `false`, so replies are only live when the deployment is made with `-e PUBLISHING_ENABLED=true`. A plain preview deployment moved to the staging address stops all replies.
- To undo a release, promote the previous deployment in Vercel. No data migration is involved.

## Watch

Errors in Vercel's logs, failures of `autoReplySweep` in Cloud Logging, failed comments on the overview page, and AI cost under Usage.
