# Releasing

* Pushes to `main` build a **debug-signed** APK and publish it as a pre-release. Fine for personal use and testing.
* For an official, upgradeable release create a keystore and add repository secrets:
  `RIDEPILOT_KEYSTORE_FILE` (path on the runner; decode a base64 secret to a file in a step first), `RIDEPILOT_KEYSTORE_PASSWORD`, `RIDEPILOT_KEY_ALIAS`, `RIDEPILOT_KEY_PASSWORD`.
  Locally use `android/keystore.properties` (git-ignored) with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`.
* Tag `vX.Y.Z` to publish a GitHub Release.
