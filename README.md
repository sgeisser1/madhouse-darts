# Madhouse — Darts Scorer

Android app (Capacitor wrapper around the plain web app in `www/`). Scoring for X01, Cricket, Shanghai, Around the Clock and Elimination, plus training drills. Optional cloud profiles on Supabase.

- Project notes and change log: `Summary.md` (German)
- Database: run `supabase/schema.sql` once in the Supabase SQL editor
- Public pages (privacy policy, account deletion): `docs/`, served by GitHub Pages

## Build

```
npm install
npm test
npm run apk    # android/app/build/outputs/apk/release/app-release.apk
npm run aab    # android/app/build/outputs/bundle/release/app-release.aab (Play Store)
```

Signing needs two files that are **not** in this repository: `android/madhouse.keystore` and `android/keystore.properties` (`storePassword=…`, `keyPassword=…`). Keep a backup: without them no update can be published.

For every release raise `versionCode` / `versionName` in `android/app/build.gradle` and `BUILD` in `www/js/config.js`.
