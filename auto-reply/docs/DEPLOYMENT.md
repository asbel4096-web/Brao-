# Deployment

Nothing has been deployed. Each step below changes a live service and needs the owner's decision.

1. **Vercel project.** Create a second project from the same GitHub repository with Root Directory `auto-reply`. The existing project `brao` stays as it is. Vercel's Hobby plan is for non-commercial use, so a paid service needs a paid plan.
2. **Address.** Add a subdomain, then add it to Firebase Authentication's authorised domains.
3. **Variables.** Enter them as described in [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md). Previews must use the staging Firebase project, not production.
4. **Indexes.** Merge `firestore.indexes.auto-reply.json` into the main index file and deploy that. Never deploy the partial file alone.
5. **Rules.** No change needed.
6. **Scheduled function.** From `auto-reply/`:

       npm install --prefix functions
       firebase functions:secrets:set AUTO_REPLY_WORKER_SECRET --project PROJECT
       firebase deploy --only functions:auto-reply --project PROJECT

   Use the same secret as `WORKER_SECRET`. The command asks for `AUTO_REPLY_URL`. The codebase name keeps the existing functions out of this deploy: stop if Firebase offers to delete any function.
7. **Meta.** Follow [META_SETUP.md](META_SETUP.md).
8. **First customer.** Sign in with a user listed in `SUPER_ADMIN_UIDS`, open "Customers and plans", and add Bratsho Car with Bratsho Car's listings as the source.
9. **Trial.** Keep `PUBLISHING_ENABLED=false` and read what it would have answered for a few days.
10. **Go live.** Set it to `true` and redeploy. Start in manual mode.

Do staging first, all the way to step 9.

## Stopping

- The "Stop publishing" button stops one customer. "Stop the whole platform" stops everyone.
- Setting `PUBLISHING_ENABLED=false` and redeploying is the last resort.
- To undo a release, promote the previous deployment in Vercel. No data migration is involved.

## Watch

Errors in Vercel's logs, failures of `autoReplySweep` in Cloud Logging, failed comments on the overview page, and AI cost under Usage.
