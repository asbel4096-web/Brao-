# Phone app (Android and iPhone)

One Flutter app in `mobile/`. Every screen is drawn by Flutter itself: there is no WebView and no page of the website inside it. It is separate from the Bratsho Car app. The design plan and the server addresses are in [NATIVE_APP_PLAN.md](NATIVE_APP_PLAN.md).

- Identifier on both systems: `com.bratsho.autoreply`. Name: «رد براتشو».
- It uses the dashboard's own addresses, database and permissions. The server decides what each person may do; the app only hides what would be refused.
- The sign-in is kept in the Keychain on iPhone and the Keystore on Android. The password goes to Google's sign-in service only and is not kept.
- The app holds no secrets. What it needs before sign-in comes from `GET /api/app/config`, which has public values only.

## Where things are

| Folder | Content |
| --- | --- |
| `lib/core` | Server calls, sign-in, language, colours, notifications |
| `lib/ui` | Shared pieces: buttons, fields, cards, charts, comment card, the "try a comment" box |
| `lib/screens` | One file for each part of the dashboard |
| `lib/core/labels.dart`, `lib/core/legal.dart` | Made from the website by `node tool/labels.mjs` and `node tool/legal.mjs`. Run them after changing the originals |

## Trying it

    cd auto-reply/mobile
    flutter analyze lib test
    flutter test

`test/screens_test.dart` opens every screen in both languages, light and dark, with normal and large text. `test/flows_test.dart` checks what is sent to the server. `test/live_test.dart` runs the app against `npm run dev:local`; the command is at the top of the file.

## Building

`--dart-define=API_BASE=https://…` chooses the server. Without it the trial address is used.

In Codemagic three workflows start only by hand:

| Workflow | Result |
| --- | --- |
| `auto-reply-flutter-android` | An APK for trying on a phone, signed with a test key |
| `auto-reply-flutter-play` | The bundle for Google Play. Needs the owner's key, see below |
| `auto-reply-flutter-ios` | Uploads to TestFlight. Same identifier as the Swift app, so it replaces it there |

### The Google Play key

Create it once and keep a copy in a safe place. Never put it in git.

    keytool -genkeypair -v -keystore bratsho-auto-reply.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload

Upload it in Codemagic under Code signing identities > Android keystores with the reference name `bratsho_auto_reply_upload`, then remove the two `#` signs in the workflow. To build on a computer instead, write `android/key.properties` with `storeFile`, `storePassword`, `keyAlias` and `keyPassword`; git ignores that file.

## Notifications

The code is ready on both sides and stays off until these are done:

1. Register an Android app and an iPhone app with the identifier above in the Firebase project.
2. Upload an Apple push key (APNs) to Firebase, and turn on Push Notifications for the identifier at Apple. Then add the `aps-environment` entitlement to the iPhone project. Before that, signing fails.
3. Give the server's service account the role `roles/firebasecloudmessaging.admin`.
4. Set the `MOBILE_FIREBASE_…` values listed in `.env.example`.

## Limits today

- The trial server is behind Vercel's own sign-in, which stops the app. It then says that the server is protected.
- Connecting an account opens Meta's official sign-in window over the app. Meta allows no other way.
