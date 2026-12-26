# Execution status

> **Added 2026-12-26:** [posts and replies](docs/POSTS_AND_REPLIES.md), with its own settings and template for each post, and [a Flutter app](docs/FLUTTER_APP.md). Both are deployed or built for the trial version only. Tests: unit 110, integration 45, security 21, end to end 9, Flutter 3, all passing. Real posts were read from the three connected accounts. Not checked with real comments, because Meta does not deliver them yet. TikTok is not connected.

> **Changed after this summary (2026-12-26):** the app is now fully separate from Bratsho Car. It has its own Vercel project and its own Firebase project, both named `bratsho-auto-reply`. Reading Bratsho Car's listings therefore needs a link that is not built yet. Where this summary describes a shared Firebase project, [the architecture](docs/ARCHITECTURE.md) and [the deployment guide](docs/DEPLOYMENT.md) are correct.

Updated 2026-12-26. Branch `feat/bratsho-auto-reply`, worktree `D:\bratsho_web_auto_reply`. Committed locally. Nothing is pushed or deployed.

## Progress

| Part | State | Done |
| --- | --- | --- |
| Repository audit | Done | 100% |
| Meta app audit | Documentation read; live dashboard not opened (sign-in needed) | 70% |
| Backend, Facebook and Instagram code | Done, tested with a fake Meta | 100% |
| AI engine | Done, tested with a fake provider | 100% |
| Dashboard, sign-in, public pages | Done, checked in a browser | 100% |
| Scheduled function | Written, tested, loads; never run in the cloud | 90% |
| Tests, lint, types, build | Passing | 100% |
| Documents | Done; legal text needs the owner's review | 95% |
| Deployment | Prepared, not started | 0% |
| Real Meta connection and approval | Not started | 0% |

The software is about 95% complete. The service is **not live**: the last two rows depend on the owner and Meta.

**Current phase:** finished what can be done without the owner. **Next task:** push the branch, then deploy to staging.

## Tests, last run

| Check | Result |
| --- | --- |
| Unit | 90 of 90 |
| Integration | 27 of 27 |
| Security | 21 of 21 |
| End to end (mock Meta) | 9 of 9 |
| Type check, lint, production build | Pass |
| Secret scan | Nothing found |
| `npm audit`, shipped packages | 0 vulnerabilities |

## Errors found and fixed

- AI could rename a comment that needed review and publish it automatically.
- Strict request limits shared one counter with ordinary edits.
- A comment whose every attempt crashed stayed "in progress" forever. It now shows as failed.
- Meta's deletion request missed accounts already disconnected, and accounts saved before a key change.
- If a person linked a car before the post was read, the post's text was never read.
- A customer with the ID `platform` could have stopped every customer.
- Known vulnerabilities in shipped packages, by pinning patched versions of `postcss`, `@grpc/grpc-js` and `uuid`.

## Files and packages

- Created: everything in `auto-reply/`.
- Modified: the root `tsconfig.json`, one word added to `exclude`, so the website's type check skips the new app.
- Installed inside `auto-reply/` only: next, react, firebase, firebase-admin, zod, clsx, lucide-react, Readex Pro font, and development tools (typescript, tailwindcss, eslint, vitest).

## Outstanding

- Three known vulnerabilities (two critical) in the test runner. It is never deployed; the fix needs Node 20.19 or newer.
- Drive C: on this computer is full (18 MB free at the last check).
- Not implemented: Meta's "Unified Login", two-step verification at sign-in, a cloud key service, email invitations, online payment.

## Blockers and owner actions

See sections 19 and 20 of [the final report](BRATSHO_AUTO_REPLY_FINAL_REPORT.md).

Update, 26 December 2026: the server can now enter Firebase without a stored key. The trust between Google and Vercel was created for the Preview environment, and staging reads its database. Production has no access yet. See docs/FIREBASE_ACCESS.md.
