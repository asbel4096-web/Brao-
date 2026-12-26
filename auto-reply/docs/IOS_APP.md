# iPhone app

A small Swift app in `ios/` that opens the web app, so both always show the same screens. It holds no keys and no publishing logic.

- Bundle ID: `com.bratsho.autoreply`. It is separate from Bratsho Car (`com.bratshocar.app`).
- The address is `WEB_HOST` in `ios/project.yml`, now the trial version.
- Only the web app, Meta's pages and Vercel's sign-in stay inside. Other links open in Safari.
- XcodeGen writes the Xcode project during the build. `codemagic.yaml` at the repository root builds it.

## Owner's one-time steps

1. Apple Developer: register the identifier `com.bratsho.autoreply`.
2. App Store Connect: create the app with that identifier.
3. Codemagic: create an App Store profile for it with the existing distribution certificate, and fetch it in Code signing identities.
4. Codemagic: add this repository, choose the branch `feat/bratsho-auto-reply` and start `auto-reply-ios`.
5. App Store Connect: add yourself as an internal tester. Install from the TestFlight app.

## Limits

- The trial version asks for a Vercel sign-in first. Use the email code; Google does not allow its sign-in inside apps.
- Connect Facebook from a computer. The connection inside the app has not been tested.
- There are no notifications.
- Apple may refuse an App Store release that only shows a website (guideline 4.2). TestFlight for internal testers has no such review.
- Not compiled yet: this PC has no Xcode, so the first Codemagic build is the first real check.
