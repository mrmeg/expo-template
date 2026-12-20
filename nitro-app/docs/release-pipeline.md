# NitroUI Release and Store Build Pipeline

This guide covers building, signing, symbol-uploading, and publishing production releases of `nitro-app` for iOS (TestFlight / App Store Connect), Android (Google Play Console AAB), Sentry source maps, and `nitro-updates` OTA bundles.

All release commands run from `nitro-app/` and are wrapped by `bun scripts/release.ts`. Pass `--dry-run` to any subcommand to preview the exact commands without starting a native build.

## 1. Prerequisites and Versioning

Before cutting a release:

1. Verify tests and TypeScript checks pass:
   ```sh
   bun test tests
   bun run typecheck
   ```
2. Update versions in both native projects:
   - iOS (`ios/NitroUI.xcodeproj/project.pbxproj`): `MARKETING_VERSION` (semver, e.g. `1.2.0`) and `CURRENT_PROJECT_VERSION` (monotonic build number).
   - Android (`android/app/build.gradle.kts`): `versionName` and monotonic integer `versionCode`.
3. Configure production `EXPO_PUBLIC_*` values in `.env.production` or the CI environment (remember that `EXPO_PUBLIC_*` values are inlined into the bundle, so never place secrets there).

## 2. Android Play Console AAB Pipeline

### Signing priority order

`android/app/build.gradle.kts` resolves release signing in this exact order:

1. Environment variables (recommended for CI):
   - `NITRO_UPLOAD_STORE_FILE`
   - `NITRO_UPLOAD_STORE_PASSWORD`
   - `NITRO_UPLOAD_KEY_ALIAS`
   - `NITRO_UPLOAD_KEY_PASSWORD`
2. Local gitignored `android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`).
3. Explicit local smoke-test opt-in: `NITRO_ALLOW_DEBUG_SIGNING=true` or Gradle flag `-PnitroAllowDebugSigning=true`. This signs with `debug.keystore` for personal devices only and must never be uploaded to Google Play.
4. Otherwise, any release task (`bundleRelease`, `assembleRelease`) fails closed with an actionable error before compiling. Debug builds (`assembleDebug`) are unaffected.

### Creating an upload keystore locally

```sh
bash scripts/generate-android-keystore.sh \
  --alias upload \
  --dname "CN=Your App, OU=Mobile, O=Your Org, L=Austin, ST=TX, C=US"
```

This creates `android/upload-keystore.jks` (mode `0600`) and `android/keystore.properties` (mode `0600`). Both are ignored by `nitro-app/.gitignore`. Back up the `.jks` file, alias, and passwords in your password manager immediately.

### Local builds

```sh
# Production Google Play App Bundle (.aab)
bun scripts/release.ts android-aab

# Direct-install Release APK (.apk)
bun scripts/release.ts android-apk

# Local smoke test on a personal phone without a release keystore
bun scripts/release.ts android-apk --allow-debug-signing
```

Outputs:
- AAB: `android/app/build/outputs/bundle/release/app-release.aab`
- APK: `android/app/build/outputs/apk/release/app-release.apk`
- Hermes source map: `.nitro/android/runtime-build/generated/nitroUI/sourcemaps/release/main.hbc.map`
- R8/ProGuard mapping: `android/app/build/outputs/mapping/release/mapping.txt`

### GitHub Actions (Android AAB)

Store `NITRO_UPLOAD_STORE_BASE64` (`base64 -i android/upload-keystore.jks | tr -d '\n'`), `NITRO_UPLOAD_STORE_PASSWORD`, `NITRO_UPLOAD_KEY_ALIAS`, and `NITRO_UPLOAD_KEY_PASSWORD` as repository secrets:

```yaml
jobs:
  android-release:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: nitro-app
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"
      - run: bun install --frozen-lockfile
      - name: Decode upload keystore
        env:
          NITRO_UPLOAD_STORE_BASE64: ${{ secrets.NITRO_UPLOAD_STORE_BASE64 }}
        run: |
          echo "$NITRO_UPLOAD_STORE_BASE64" | base64 --decode > "$RUNNER_TEMP/upload-keystore.jks"
          chmod 600 "$RUNNER_TEMP/upload-keystore.jks"
      - name: Build signed AAB
        env:
          NITRO_UPLOAD_STORE_FILE: ${{ runner.temp }}/upload-keystore.jks
          NITRO_UPLOAD_STORE_PASSWORD: ${{ secrets.NITRO_UPLOAD_STORE_PASSWORD }}
          NITRO_UPLOAD_KEY_ALIAS: ${{ secrets.NITRO_UPLOAD_KEY_ALIAS }}
          NITRO_UPLOAD_KEY_PASSWORD: ${{ secrets.NITRO_UPLOAD_KEY_PASSWORD }}
        run: bun scripts/release.ts android-aab
      - name: Remove decoded keystore
        if: always()
        run: rm -f "$RUNNER_TEMP/upload-keystore.jks"
```

Upload `app-release.aab` to Play Console (Internal testing track first, then Production) via `r0adkll/upload-google-play` or the Play Developer Publishing API.

## 3. iOS TestFlight and App Store Connect Pipeline

### Local archive and export

Create an `ExportOptions.plist` (kept outside git or parameterized per team) specifying `method` (`app-store-connect`), `teamID`, and `signingStyle` (`automatic` or `manual`), then run:

```sh
bun scripts/release.ts ios-archive \
  --team YOUR_TEAM_ID \
  --allow-provisioning \
  --export-options path/to/ExportOptions.plist
```

Upload the exported `.ipa` to TestFlight / App Store Connect using an App Store Connect API key:

```sh
xcrun altool --upload-app \
  --type ios \
  --file dist-release/ios/export/NitroUI.ipa \
  --apiKey "$ASC_KEY_ID" \
  --apiIssuer "$ASC_ISSUER_ID"
```

### GitHub Actions (iOS)

On a `macos-15` runner:

1. Import your Apple Distribution `.p12` certificate into a temporary keychain and install the provisioning profile (or use App Store Connect API key flags `-authenticationKeyPath`, `-authenticationKeyID`, `-authenticationKeyIssuerID` with `-allowProvisioningUpdates`).
2. Run `bun install --frozen-lockfile`.
3. Run `bun scripts/release.ts ios-archive --team "$APPLE_TEAM_ID" --export-options ExportOptions.plist`.
4. Upload the `.ipa` with `xcrun altool` (or `xcrun notarytool` / Transporter) and upload dSYMs and `main.hbc.map` to Sentry before the job ends.
5. Delete the temporary keychain in an `if: always()` step.

## 4. Sentry Source Maps and Native Symbols

Release builds compile framework code with Static Hermes into native binaries and compile application JS into `main.hbc` alongside `main.hbc.map`. Both maps include source content and stay outside packaged app assets.

Set `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT`, and use the same `release` string passed to `Sentry.init({ release })` (for example `com.mrmeg.template.nitro@1.0.0+1`).

### Upload Hermes JS source maps

```sh
# Android
npx sentry-cli sourcemaps upload \
  --org "$SENTRY_ORG" \
  --project "$SENTRY_PROJECT" \
  --release "$SENTRY_RELEASE" \
  --dist "$ANDROID_VERSION_CODE" \
  .nitro/android/runtime-build/generated/nitroUI/sourcemaps/release/main.hbc.map

# iOS (path printed by `bun scripts/release.ts ios-archive`)
npx sentry-cli sourcemaps upload \
  --org "$SENTRY_ORG" \
  --project "$SENTRY_PROJECT" \
  --release "$SENTRY_RELEASE" \
  --dist "$IOS_BUILD_NUMBER" \
  "$IOS_DERIVED_DATA_MAP_PATH"
```

### Upload native debug symbols

```sh
# iOS dSYMs from the archive
npx sentry-cli debug-files upload \
  --org "$SENTRY_ORG" \
  --project "$SENTRY_PROJECT" \
  dist-release/ios/NitroUI.xcarchive/dSYMs

# Android ProGuard/R8 mapping and native .so symbols
npx sentry-cli upload-proguard \
  --org "$SENTRY_ORG" \
  --project "$SENTRY_PROJECT" \
  android/app/build/outputs/mapping/release/mapping.txt
```

## 5. `nitro-updates` OTA Publishing

OTA updates replace the JavaScript Hermes bytecode bundle (`main.hbc`) and JS-referenced assets for installed binaries sharing the same native `runtimeVersion`. Any change to native code (`Modules/`, `ios/`, `android/`, or NitroUI SDK version) requires a new store binary and a new `runtimeVersion`.

### Building OTA artifacts

```sh
bun scripts/release.ts ota-bundle --platform all --runtime-version 1.0.0
```

This writes per-platform output under `dist-release/ota/<platform>/`:

- `payload/main.hbc` and platform assets (publish these to your OTA storage / CDN bucket).
- `manifest.json` with `runtimeVersion`, `platform`, `bundleFile`, `sha256`, `sizeBytes`, and `createdAt` (publish to your `nitro-updates` manifest endpoint).
- `symbols/main.hbc.map` (Android): upload to Sentry for that OTA release and never upload to the public OTA bucket.

### Publishing checklist

1. Verify the target `runtimeVersion` matches the currently shipped store binary.
2. Upload `symbols/main.hbc.map` to Sentry before rolling out the OTA manifest so early crash reports symbolicate immediately.
3. Upload `payload/` to immutable, content-addressed storage keyed by the manifest's `sha256`.
4. Point the channel manifest (staging first, then production) at the new `manifest.json`, keeping the previous manifest available for instant rollback.
