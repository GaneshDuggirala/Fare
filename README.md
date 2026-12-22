# RidePilot

<img src="docs/logo.png" width="96" alt="RidePilot logo" />

Fare intelligence for **Rapido, Uber and Ola** drivers. RidePilot reads incoming ride offers on your phone, scores them against rules you set (fare, ₹/km, ₹/hour, pickup distance, net profit) and tells you **Go / Review / Skip** with reasons. It tracks earnings, history and targets. Everything is local: no account, no server, and the release build has no internet permission.

## Download

Every push to `main` is built by GitHub Actions. Get the APK from **Releases** (or the workflow run's artifacts) and install it.
Android 13+ may grey out Notification access for sideloaded apps: open *App info → ⋮ → Allow restricted settings*.

## Auto-accept (optional, off by default)

Per platform, you can let RidePilot tap the driver app's own **Accept** button, but only for offers whose verdict is **Go** (every rule you set passes). It needs the Accessibility permission, acts once per offer, notifies you each time and can be switched off any time. Platforms' terms may restrict automation; use is at your own risk.

## How detection works

`NotificationListenerService` (primary) and an opt-in `AccessibilityService` scoped by Android to `com.rapido.rider`, `com.ubercab.driver` and `com.olacabs.oladriver` feed one Kotlin pipeline: parse, de-duplicate, evaluate, alert, store. See `docs/`.

**Honest limits:** detection was built from public information and tested with synthetic offers; it has not been validated against live driver accounts. Use *Detection Lab* and the simulator to verify on your phone with your app versions.

## Develop

```
npm ci
npm run typecheck && npm run lint && npm test
cd android && ./gradlew :app:testDebugUnitTest
cd android && ./gradlew :app:assembleRelease
```

Needs JDK 21, Android SDK 37 (build-tools 37.0.0), NDK 28.2.13676358. Release signing: see `docs/RELEASING.md`.

MIT licensed. Not affiliated with Rapido, Uber or Ola.
