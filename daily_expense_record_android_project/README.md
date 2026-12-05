# Daily Expense Record — Android APK Project

This ready-to-build Android project wraps **Daily Expense Record** into a 100% offline Android APK (`com.dailyexpenserecord.app`).

## Features Wired for Android
- **100% Offline & Zero Network Permissions**: Runs locally from `app/src/main/assets/` (`index.html`, `app.css`, `app.js`) via `WebViewAssetLoader` (`https://appassets.androidplatform.net/assets/index.html`) with build-generated SHA-384 Subresource Integrity checks, strict Content Security Policy, `network_security_config.xml` (`cleartextTrafficPermitted="false"`), and `setAllowFileAccess(false)` / `setAllowContentAccess(false)`.
- **Offline Insights Mode**: Automatically detects the offline Android WebView environment so spending pattern analysis runs 100% on-device with zero network requests.
- **Background File Export & Native Import**: Injects the export bridge at document start (`DOCUMENT_START_SCRIPT`) with a `DownloadListener` fallback, writes files off the UI thread (with 8 KB chunked streaming and preserved MIME types on Android 7–9), and forwards `<input accept="...">` filters to Android's file picker.
- **Native Monthly PDF Report**: Bridges `window.print()` with the monthly report `document.title` directly to Android's Print / Save as PDF manager and fires `afterprint` cleanly.
- **Adaptive & Density-Sized Icons**: Includes vector adaptive icons (`mipmap-anydpi-v26`) for Android 8+ plus properly sized legacy launcher PNGs (`48px` mdpi through `192px` xxxhdpi) for Android 7.0–7.1.
- **Web Source Included**: The downloadable project ZIP includes `web-src/` (outside `app/src/main/assets/`, so it is not bundled into the APK) for full source transparency and auditing.

## Important Privacy & Backup Notice
`android:allowBackup="false"` is intentionally enabled so local financial records are never uploaded to Google Drive or restored after clearing app data. **Because Android Auto Backup is disabled, moving to a new phone or reinstalling the app will lose all local data unless you export an encrypted backup from the app first.**

## Toolchain Requirements
- **Android Gradle Plugin (AGP):** `8.6.1` (`compileSdk 35`)
- **Gradle Wrapper:** `8.7` (bundled: `gradlew`, `gradlew.bat`, `gradle/wrapper/gradle-wrapper.jar`, `gradle/wrapper/gradle-wrapper.properties`)
- **JDK:** `17`
- **Android Studio:** **Ladybug (2024.2.1) or newer** (or Koala with JDK 17)

## Option 1 — Build APK in the Cloud (No Android Studio Needed)
1. Upload the contents of this folder to a new GitHub repository, preserving exact filename capitalization (`MainActivity.java`, `AndroidManifest.xml`, `README.md`) and `.github/workflows/build-apk.yml`.
2. Open the **Actions** tab and run **Build Android APK** (or let it trigger automatically on push).
3. The workflow runs unit tests (`./gradlew testDebugUnitTest`) and builds **`daily-expense-record-debug-apk`**. If production signing secrets are configured below, it also builds and uploads a signed **`daily-expense-record-release-apk`**.

## Production Release Signing (Required for Google Play)
Release builds are **never** signed with the debug key.

### Local Signing (`keystore.properties`, ignored by Git)
1. Generate a production keystore:
   ```bash
   keytool -genkey -v -keystore release-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias daily-expense-key
   ```
2. Create `keystore.properties` in the project root (never commit this file):
   ```properties
   storeFile=../release-keystore.jks
   storePassword=YOUR_STORE_PASSWORD
   keyAlias=daily-expense-key
   keyPassword=YOUR_KEY_PASSWORD
   ```
3. Run `./gradlew assembleRelease` (macOS/Linux) or `gradlew.bat assembleRelease` (Windows).

### GitHub Actions Signing
Add these four repository secrets in **Settings → Secrets and variables → Actions**:
- `ANDROID_KEYSTORE_BASE64` — base64-encoded `.jks` keystore (`base64 -w 0 release-keystore.jks`)
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

## Option 2 — Build & Test Locally
1. Open this folder in Android Studio with **JDK 17**, or run from a terminal:
   - macOS / Linux (run `chmod +x ./gradlew` first if your unzip tool did not preserve execute permissions):
     ```bash
     chmod +x ./gradlew
     ./gradlew testDebugUnitTest assembleDebug
     ```
   - Windows:
     ```bat
     gradlew.bat testDebugUnitTest assembleDebug
     ```
2. Before publishing a release APK, smoke-test CSV/backup file import, file export, and PDF printing on a physical Android device with the R8-minified release build.

## Updating the Web Assets Later
Replace `app/src/main/assets/app.css` and/or `app/src/main/assets/app.js` (or download a fresh Android project ZIP from the web app) and run Gradle — the `updateAssetIntegrity` Gradle task automatically recalculates and updates the SHA-384 `integrity` attributes in `app/src/main/assets/index.html` during `preBuild`.
