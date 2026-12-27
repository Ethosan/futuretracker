# Floe for Android

Floe runs on Android 8 and later. Home, Accounts, Trades, Money and Insights use Android views. Accounts, manual trade results, payouts and expenses are stored in a private SQLite database on the device. The Android journal starts empty. Website journals and cloud accounts are separate.

The Accounts, Today and Next payout widgets read summaries calculated by the Kotlin rule engine. Accounts support a starting balance, stage, optional profit target, end-of-day trailing drawdown, daily loss limit and minimum payout.

## Build and install

From the android directory, run `gradlew.bat --no-daemon :core:test assembleDebug` on Windows, or `./gradlew --no-daemon :core:test assembleDebug` on Linux. Install the resulting APK with `adb install -r app/build/outputs/apk/debug/app-debug.apk` on a device with USB debugging enabled.

GitLab CI produces floe.apk in the Android job. Release signing uses FLOE_KEYSTORE_B64 and FLOE_KEY_PASS, with an optional FLOE_KEY_ALIAS. Android requires the same signing certificate to update an existing installation.

Inter is distributed under the SIL Open Font License in app/src/main/assets/fonts/OFL.txt.
