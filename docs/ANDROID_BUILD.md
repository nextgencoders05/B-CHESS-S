# B Chess Android app

The website stays as it is and does not load anything from this setup. `npm run build:www` copies the
website into `www/`, swaps the four CDN files for pinned local copies, leaves out the service worker and
install prompt, and adds `native/app.js`. Capacitor packs `www/` into the APK. The app uses the same
Supabase project and accounts as the website.

## Build

Needs Node 24+, JDK 21 and the Android SDK (platform 37), with `ANDROID_HOME` set.

```
npm ci
npm run apk:debug      # android/app/build/outputs/apk/debug/app-debug.apk
```

After changing the website, run the same command again to put the change in the app. For every APK given
to users, raise `versionCode` in `android/app/build.gradle`.

## Google sign-in (once)

Supabase Dashboard → Authentication → URL Configuration → Redirect URLs → add, keeping the existing ones:

```
io.github.nextgencoders05.bchess://login
```

Without it, sign-in finishes on the website instead of returning to the app.

## Friend links

Set `SITE_URL` in `native/app.js` to the public website address. Until then the app does not create links.

## Release signing

Create a key once, and keep a backup outside the project. Losing it means the app cannot be updated.

```
keytool -genkeypair -v -keystore android/bchess.jks -alias bchess -keyalg RSA -keysize 4096 -validity 10000
```

Put these in `android/keystore.properties`. Both files are ignored by Git.

```
storeFile=bchess.jks
storePassword=...
keyAlias=bchess
keyPassword=...
```

Then run `npm run apk:release`, or `npm run aab:release` for the Play Store. Release builds are unsigned
until the file exists.

## Not in the app yet

- Push notifications (needs a Firebase project)
- Voice chat checked on real phones

## Licences

Stockfish 18 is GPLv3 (`engine/LICENSE`, included in the APK). The source is at
https://github.com/nmrugg/stockfish.js. jQuery, chessboard.js, supabase-js and Capacitor are MIT; chess.js is BSD-2-Clause.
