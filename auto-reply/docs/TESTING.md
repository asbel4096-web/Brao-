# Testing

Tests never contact Meta or an AI provider. Any unexpected network request fails the test.

| Command | What it checks |
| --- | --- |
| `npm run test:unit` | Language, keywords, rules, safety checks, encryption, cost |
| `npm run test:integration` | Webhook to reply, retries, crashes, limits, approval |
| `npm run test:security` | Tenant isolation, roles, sessions, Firestore rules |
| `npm run test:e2e` | Connecting an account through to deletion |
| `npm run type-check`, `npm run lint` | Code |
| `npm run build`, then `npm run secret:check` | Build, and no secrets in browser files |

All but the unit tests use the Firestore and Auth emulators, which need Java 21. Set `JAVA21_HOME` if the default Java is older. `EMU_SLOT=1` moves the ports, so two groups can run side by side.

## Trying it by hand

`npm run dev:local` starts the app with made-up data at http://localhost:3100. The accounts and password are in `scripts/seed-local.mjs`. Then send a fake comment:

    node scripts/send-test-comment.mjs "شن سعرها؟"
    node scripts/send-test-comment.mjs "بكم" post0      (another post)

## Not covered

- Real Facebook or Instagram accounts, and a real AI provider.
- Google sign-in (it needs the real Firebase project).
- The deployed scheduled function. Its code is tested and it loads, but it has never run in the cloud.
- Load.
- Automated clicks: the "e2e" tests call the routes directly. The dashboard was checked by hand in a browser.
