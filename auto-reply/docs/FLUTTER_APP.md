# Flutter app

One app in `mobile/` for Android and iPhone. It is separate from the Bratsho Car app. Like the Swift app in `ios/`, it opens the web app, so every screen is always the same as on the web. It holds no keys and no publishing logic.

- Identifier on both systems: `com.bratsho.autoreply`. Name: «رد براتشو».
- Address: `webHost` in `mobile/lib/hosts.dart`, now the trial version. `--dart-define=WEB_HOST=…` changes it for one build.
- Only the web app, Meta's pages and Vercel's sign-in stay inside. Other links open in the browser.
- The phone's back button goes back inside the app. Without internet there is a retry screen.

## Building

    cd auto-reply/mobile
    flutter test
    flutter build apk --release --target-platform android-arm64

In Codemagic, two workflows in `codemagic.yaml` start only by hand: `auto-reply-flutter-android` makes an APK, and `auto-reply-flutter-ios` uploads to TestFlight.

The iPhone build has the same identifier as the Swift app, so in TestFlight it **replaces** it. Keep using `auto-reply-ios` for the Swift one.

## Limits

- The APK is signed with a test key. Google Play needs the owner's own signing key.
- The iPhone version has not been built yet; it needs Codemagic.
- The limits in [the iPhone document](IOS_APP.md) also apply: the Vercel sign-in, no notifications, and Apple's rule about apps that only show a website.
