# Ride Fare Filter — Android source project

A starter Android app for testing fare notifications. It uses Android Accessibility Service to read visible text from likely ride-driver apps and notifies when a detected rupee amount is at least the configured minimum. It **does not click, accept, reject, or book rides**.

## What is included

- Minimum fare setting (default ₹200)
- Accessibility-service opt-in screen
- Notification test button
- Basic fare text detection for ₹ / INR / Rs amounts
- Basic duplicate-alert throttling

## Requirements

- Windows 10/11
- Android Studio (stable release)
- Android SDK Platform 35 installed through SDK Manager
- JDK 17 (Android Studio's bundled JBR is usually suitable)
- Android phone and USB cable for optional USB debugging

## Build the APK

1. Extract this ZIP to a simple folder, for example `C:\Projects\RideFareFilter`.
2. Install Android Studio from https://developer.android.com/studio.
3. Open Android Studio → **Open** → select the extracted `RideFareFilter` folder (the folder containing `settings.gradle`).
4. If prompted, install the Android SDK Platform 35 and accept the Gradle sync prompts. Let Gradle download its plugins on first sync.
5. Wait for **Gradle Sync** to finish. If Android Studio reports a JDK issue, open Settings → Build, Execution, Deployment → Build Tools → Gradle and select the bundled JDK (JBR 17).
6. To build: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
7. When complete, click **Locate** in the build notification. The debug APK is normally at:
   `app\build\outputs\apk\debug\app-debug.apk`

This is a source ZIP, not a precompiled APK. Gradle needs internet access on the first build.

## Install on your phone

### Option A — Android Studio
1. Enable Developer options on the phone: Settings → About phone → tap **Build number** seven times (wording varies by manufacturer).
2. In Developer options, enable **USB debugging**.
3. Connect the phone by USB and approve the debugging prompt.
4. Select your phone in Android Studio's device list and press **Run**.

### Option B — copy the APK
1. Copy `app-debug.apk` to your phone.
2. Open it and allow installation from that source if Android asks.
3. Install and launch **Ride Fare Filter**.

## Test it

1. Open the app and set a minimum fare (for example `200`); tap **Save minimum fare**.
2. Tap **Send test notification**. If no notification appears, check Android Settings → Apps → Ride Fare Filter → Notifications.
3. Tap **Enable Accessibility Service**, find **Ride Fare Filter**, and enable it. Read the system disclosure carefully; the service can inspect visible text in windows while enabled.
4. Open a supported driver app while safely parked. Wait for an incoming offer whose fare is visible as readable text.
5. If the detected fare is at least your minimum, the app should send a notification. It may miss offers if the app draws the fare as an image, hides text from accessibility, uses a different currency format, or the package name isn't matched.
6. Disable the accessibility service when you finish testing.

## Troubleshooting

- **Gradle sync fails:** use a stable internet connection and the bundled JDK 17 in Android Studio.
- **SDK 35 missing:** Android Studio → Tools → SDK Manager → SDK Platforms → install Android 15 / API 35.
- **No fare alerts:** check the service is enabled, notifications are allowed, and your driver app package name includes `uber`, `ola`, or `rapido`. Fare detection is intentionally basic; collect a sample screen's visible text and adapt the parser for that layout.
- **Build error about Gradle version:** Android Studio may prompt you to upgrade the Gradle wrapper/plugin. Accept a compatible suggested upgrade. This ZIP omits the wrapper JAR; Android Studio can open the project and use its installed Gradle tooling.

## Important limitations and safety

- This is an early test project and has not been validated against live Uber, Ola, or Rapido screens.
- Accessibility event text varies by app, OS version, language, and UI version. It can produce false positives or miss offers.
- Use only with your informed consent and while stationary. Never interact with the phone while driving.
- Check each platform's driver terms and local rules before using third-party accessibility tools. This project does not automate accepting rides.
