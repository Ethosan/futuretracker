# Floe for Android

Floe runs on Android 8 and later. Home, Accounts, Trades, Money and Insights use Android views. Accounts, manual trade results, payouts and expenses are stored in a private SQLite database on the device. The Android journal starts empty. Website journals and cloud accounts are separate.

The Accounts, Today and Next payout widgets read summaries calculated by the Kotlin rule engine. Accounts support a starting balance, stage, optional profit target, end-of-day trailing drawdown, daily loss limit and minimum payout.

## Build and install

From the android directory, run `gradlew.bat --no-daemon :core:test assembleDebug` on Windows, or `./gradlew --no-daemon :core:test assembleDebug` on Linux. Install the resulting APK with `adb install -r app/build/outputs/apk/debug/app-debug.apk` on a device with USB debugging enabled.

GitLab CI produces floe.apk in the Android job. Release signing uses FLOE_KEYSTORE_B64 and FLOE_KEY_PASS, with an optional FLOE_KEY_ALIAS. Android requires the same signing certificate to update an existing installation.

Inter is distributed under the SIL Open Font License in app/src/main/assets/fonts/OFL.txt.

## Google Play releases

Floe uses the package dev.ethantam.floe. The first Play Console upload uses the signed floe.aab from the default branch Android job. For people upgrading from the website APK, enroll in Play App Signing with the existing distribution signing key and test that a saved journal survives the update.

After the package is registered, give the Play service account access to Floe and configure PLAY_JSON_KEY as a protected GitLab file variable. Protect android-v* tags. The existing FLOE_KEYSTORE_B64 and FLOE_KEY_PASS variables sign the bundle. A protected tag matching the package version, such as android-v0.13.5, uploads to internal testing. Use a fresh version code after the initial upload.

Run `bundle exec fastlane listing` from the android directory to upload the English listing and graphics using PLAY_JSON_KEY. Production rollout and the initial Play Console declarations are separate from the internal testing lane.
