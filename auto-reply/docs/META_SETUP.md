# Setting up the Meta app

Do this in the existing app `bratsho`. Replace `https://reply.example.com` with the real address. Never send a secret in chat or email.

1. Open the app at developers.facebook.com and sign in.
2. Add the use case for managing **Pages**. Request the five `pages_*` permissions listed in [the audit](META_INTEGRATION_AUDIT.md).
3. Add the use case for managing **Instagram**. Add `instagram_basic` and `instagram_manage_comments`. For Instagram accounts without a Page, also set up Instagram login with the two `instagram_business_*` permissions.
4. Enter these addresses:

   | Setting | Address |
   | --- | --- |
   | Valid OAuth redirect (Facebook and Instagram) | `https://reply.example.com/api/meta/oauth/callback` |
   | Webhook callback (Page and Instagram) | `https://reply.example.com/api/meta/webhooks` |
   | Deauthorize callback | `https://reply.example.com/api/meta/deauthorize` |
   | Data deletion callback | `https://reply.example.com/api/meta/data-deletion` |
   | Privacy policy | `https://reply.example.com/privacy` |
   | Terms | `https://reply.example.com/terms` |

5. Choose a long random verify token and put it in `META_WEBHOOK_VERIFY_TOKEN` on the server, then deploy. Nothing is typed in Meta: a platform administrator opens "Customers and plans" and presses "Register address". The server registers Page `feed` and Instagram `comments`, and leaves an address that belongs to something else alone. A token longer than 64 characters, the most Meta accepts, is sent as its SHA-256.
6. Subscribe to `feed` for Page and `comments` for Instagram.
7. Put the App ID and secret in the hosting settings. Instagram login has its own ID and secret.
8. Connect one of your own Pages from the dashboard while `PUBLISHING_ENABLED` is `false`. Write a comment and check that it arrives.

The webhook needs the app to be deployed first, because Meta calls it to confirm the token.
