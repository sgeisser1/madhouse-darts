# Madhouse — Darts Scorer

Android app (Capacitor wrapper around the plain web app in `www/`). Scoring for X01, Cricket, Shanghai, Around the Clock and Elimination, plus training drills, and a second app for logging table football (Kicker) matches with the same players. Optional cloud profiles on Supabase.

- Project notes and change log: `Summary.md` (German); short release notes per build: `RELEASE_NOTES.md`
- Database: run `supabase/schema.sql` once in the Supabase SQL editor; `test/db.sh` tests it on a throwaway local Postgres, `test/account.e2e.sh` the account screens with it
- New accounts need an invite code: `tools/invite.mjs`; which account manages which profile: `tools/accounts.mjs`
- Backups: `tools/backup.yml`, to be placed in a private repository
- Your own copy: use your own Supabase project, set `url` and `key` in `www/js/config.js` (and `REPO` for the update banner)
- Public pages (privacy policy, account deletion): `docs/`, served by GitHub Pages

## Build

```
npm install
npm test
npm run apk    # android/app/build/outputs/apk/release/app-release.apk
npm run aab    # android/app/build/outputs/bundle/release/app-release.aab (Play Store)
```

Signing needs two files that are **not** in this repository: `android/madhouse.keystore` and `android/keystore.properties` (`storePassword=…`, `keyPassword=…`). Keep a backup: without them no update can be published.

For the Play Store set `CHANNEL = 'play'` in `www/js/config.js` before `npm run aab` (the release workflow does it by itself): that build has no update banner.

For every release raise `BUILD` in `www/js/config.js`; the Android version follows from it.

## Automation

Every push to `main` runs `.github/workflows/release.yml`: tests, signed build, a GitHub release with `Madhouse.apk` and `Madhouse.aab`, and an upload to the Play internal test track. `.github/workflows/database.yml` applies `supabase/schema.sql` when it changes. Steps without their secret are skipped.

Repository secrets: `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_PASSWORD`, `PLAY_SERVICE_ACCOUNT_JSON`, `SUPABASE_DB_URL`.
