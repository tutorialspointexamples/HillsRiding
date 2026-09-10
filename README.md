# Hills Riding

Physics-based 2D hill climbing game inspired by Hill Climb Racing. Built with **Phaser 4**, **Matter.js**, and **Capacitor** for Android.

## Features

- Gas / Brake driving with HCR-style air control (gas = nose down, brake = nose up)
- Fuel scarcity, coins, flips, crash / flip fail states
- Multiple vehicles and stages with upgrades
- Garage: Engine, Tires, Suspension, 4WD; fuel cans on stage select
- Difficulty modes and auto-drive
- Local save (Capacitor Preferences + localStorage fallback)
- Landscape Android app; AdMob banners / full-screen ads
- In-app **Legal & Privacy** (title screen)

## Play in browser

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

**Controls:** on-screen pedals, or `A`/`←` brake and `D`/`→` gas. `Esc` / `P` pause.

## Build web assets

```bash
npm run build
```

## Android (APK / AAB)

Requirements: [Android Studio](https://developer.android.com/studio), JDK 21+, Android SDK.

```bash
npm run android:sync
npm run android:open
```

In Android Studio: sync Gradle, pick a device, run **app** (debug).

### Release / Play Store (signed AAB)

1. Create a keystore once (keep backups — you cannot update the app without it):

```bash
cd android
keytool -genkey -v -keystore hills-riding-release.jks -alias hillsriding -keyalg RSA -keysize 2048 -validity 10000
```

2. Copy `android/keystore.properties.example` → `android/keystore.properties` and fill passwords / paths. Do **not** commit these files (already gitignored).

3. Build the App Bundle:

```bash
npm run android:bundle
```

Output: `android/app/build/outputs/bundle/release/app-release.aab`

4. Upload the `.aab` in [Google Play Console](https://play.google.com/console).

App id: `com.w3stech.HillsRiding`

Full listing copy, Data safety answers, and asset sizes: **[docs/PLAY_STORE.md](docs/PLAY_STORE.md)**.

## Privacy & Play Store requirements

| Item | Location |
|------|----------|
| Privacy Policy (HTML) | `public/legal/privacy-policy.html` / GitHub Pages |
| Data deletion | `docs/data-deletion.html` |
| Support email | `src/data/appInfo.ts` → `SUPPORT_EMAIL` |
| AdMob publisher | `pub-5172543149836113` |
| Play Console checklist | `docs/PLAY_STORE.md` |

**Before publishing:** host the Privacy Policy on a public **HTTPS** URL and paste that URL into Play Console → App content → Privacy policy. Set Developer website to the same GitHub Pages site. Update `SUPPORT_EMAIL` to an inbox you monitor. Complete **Advertising ID = Yes**, **Contains ads = Yes**, and Data safety using `docs/PLAY_STORE.md`.

## Project layout

See `src/` for scenes, physics, data, ads, and save system. Native project lives in `android/`.

## Legal

Original game name, art, and audio. Inspired by Hill Climb Racing mechanics only — not affiliated with Fingersoft.
