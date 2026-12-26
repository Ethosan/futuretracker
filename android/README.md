# Floe for Android

A small Android app that opens Floe (https://floe.ethantam.dev) in Chrome, full screen, and adds three home screen widgets in the Arctic look:

- **Accounts** (4 × 2): the accounts near a rule first, with the app's rings (outer green drawdown room, middle blue target or payout threshold, inner orange payout).
- **Today** (2 × 2): today's P&L, when New York opens or closes in your own time, and the daily loss room on your tightest account.
- **Next payout** (2 × 2): how much, from which account, and what comes after it.

Previews: https://floe.ethantam.dev/widgets

## How the widgets get their numbers

The app is a Trusted Web Activity: the page runs in your own Chrome, with the same sign-ins and the same data as the site. Once Chrome has checked that the app belongs to the site, it opens a message port between the page and the app. The page (`src/app/widgets.js`) sends a small summary after every change, the app keeps the latest one and redraws the widgets. Nothing goes to a server.

- The widgets show what the page last sent, so they're current whenever you've opened Floe since your last trade.
- Today's P&L goes back to $0 by itself when the trading day ends (6 PM New York, or midnight if you use your phone's calendar day).
- The New York time is shown in your own time and never goes stale.

Chrome only opens the port when the app's signing key matches `public/.well-known/assetlinks.json` (fingerprint CA:8E:4E:…:66:C6, key made 26 Dec 2026). A build signed with another key still opens Floe, with a thin address bar, but the widgets stay on "Open Floe once to fill this in".

## Building

GitLab CI builds `floe.apk` in the `android` job whenever `android/` changes. It's under the pipeline's artifacts ("Floe Android app").

Signing: set two CI variables in GitLab (Settings > CI/CD > Variables), both masked and protected:

- `FLOE_KEYSTORE_B64`: the release keystore (`.jks`), base64 encoded. Alias `floe` (or set `FLOE_KEY_ALIAS`).
- `FLOE_KEY_PASS`: its password (used for the store and the key).

The job prints the key's SHA-256 fingerprint. Put it in `public/.well-known/assetlinks.json` (package `dev.ethantam.floe`) and Chrome links the app to the site. Never commit the keystore.

Locally: Android Studio, or `./gradlew assembleRelease` with the Android SDK installed. `-PfloeUrl=https://...` points the app at another copy of Floe.

## Installing

Download `floe.apk` on your phone, open it and allow installs from your browser when Android asks. Then long-press the home screen, pick Widgets and find Floe. Open Floe once so the widgets get their first summary.

Fonts: Inter, under the SIL Open Font License (`app/src/main/assets/fonts/OFL.txt`).
