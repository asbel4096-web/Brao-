# Environment variables

All go in the new Vercel project's settings, except the two marked "Function". For local work use `.env.local`. Mark every secret as Sensitive in Vercel.

| Variable | Secret | Meaning |
| --- | --- | --- |
| `APP_BASE_URL` | | Public address, no slash at the end |
| `PUBLISHING_ENABLED` | | Replies are really published only when it is exactly `true` |
| `SUPER_ADMIN_UIDS` | | Firebase user IDs of platform administrators |
| `WORKER_SECRET` | Yes | Long random value, the same as the function's |
| `META_APP_ID` | | App ID |
| `META_APP_SECRET` | Yes | App secret |
| `META_INSTAGRAM_APP_ID` | | Instagram login ID; only for accounts without a Page |
| `META_INSTAGRAM_APP_SECRET` | Yes | Its secret |
| `META_WEBHOOK_VERIFY_TOKEN` | Yes | You choose it; the server registers it with Meta itself |
| `META_GRAPH_API_VERSION` | | `v27.0` |
| `META_MESSAGING_SCOPES` | | `pages_messaging`, once it is added to the Meta app. Lets the price go out as a private message. Accounts must be connected again after setting it |
| `META_OAUTH_REDIRECT_URI` | | Optional; follows `APP_BASE_URL` |
| `META_WEBHOOK_URL` | | For your records; the code does not read it |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` | | Service account |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | | Lets Vercel in without a key. See [FIREBASE_ACCESS.md](FIREBASE_ACCESS.md). |
| `FIREBASE_USE_ADC` | | `true` only on a server that runs on Google Cloud |
| `FIREBASE_PRIVATE_KEY` | Yes | Service account key. Not needed when either of the two above is set. |
| `NEXT_PUBLIC_FIREBASE_*` | | Public web configuration |
| `AI_PROVIDER` | | `vercel-gateway` (no key on Vercel; uses the team's AI Gateway credits), `anthropic` or `openai-compatible`. Empty means off. |
| `AI_API_KEY` | Yes | Provider key. Not needed for `vercel-gateway`. |
| `AI_MODEL` | | `claude-haiku-5-5` |
| `AI_MAX_INPUT_TOKENS`, `AI_MAX_OUTPUT_TOKENS` | | Size limits |
| `AI_PRICE_INPUT_USD_PER_MTOK`, `AI_PRICE_OUTPUT_USD_PER_MTOK` | | Prices used for the cost limits |
| `AI_BASE_URL` | | Only for `openai-compatible` |
| `ENCRYPTION_KEY_REFERENCE` | | Says which variable holds the key: `env:TOKEN_ENCRYPTION_KEY` |
| `TOKEN_ENCRYPTION_KEY` | Yes | 32 random bytes in base64 |
| `TOKEN_ENCRYPTION_KEY_PREVIOUS` | Yes | Only while changing the key |
| `AUTO_REPLY_URL` | | Function: the app's address |
| `AUTO_REPLY_WORKER_SECRET` | Yes | Function: the same as `WORKER_SECRET` |

The names `FIREBASE_ADMIN_*`, used by the website, also work. To make a random value on Windows:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Keep a safe copy of `TOKEN_ENCRYPTION_KEY`. If it is lost, every account must be connected again.
