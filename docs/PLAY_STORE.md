# Google Play Store — Hills Riding

Use this checklist when creating your Play Console listing for **Hills Riding** (`com.hillsriding.game`).

## Before you upload

1. Host **Privacy Policy** and **Terms** on a public HTTPS URL (required by Google Play).
   - **Live Privacy Policy (GitHub Pages):** https://tutorialspointexamples.github.io/HillsRiding/privacy-policy.html
   - **Terms:** https://tutorialspointexamples.github.io/HillsRiding/terms-of-service.html
   - Source files: `docs/privacy-policy.html`, `docs/terms-of-service.html` (also mirrored in `public/legal/`).
   - Paste the Privacy Policy URL into Play Console → App content → Privacy policy.
2. Replace `hillsriding.game@gmail.com` in legal pages / `src/data/appInfo.ts` with your real support email.
3. Create a **release keystore** (once) and keep it safe — losing it means you cannot update the app.
4. Build a signed **Android App Bundle (`.aab`)**, not only a debug APK.

## Store listing text

### Short description (≤ 80 characters)

```
Hill climb racing fun — drive, jump, upgrade cars, beat the hills!
```

### Full description

```
Hills Riding is a physics-based hill climb racing game. Floor the gas, feather the brake, jump the ridges, and see how far you can go before you flip or run out of fuel.

FEATURES
• Smooth landscape driving with gas, brake, and jump
• Auto-drive mode for easy mobile play
• Multiple vehicles and stages
• Garage upgrades: engine, tires, suspension, 4WD
• Difficulty modes from Easy to Expert
• Fuel cans and coins progression
• Local save — play offline (ads need network)

Controls: on-screen GAS / BRAKE / JUMP (or swipe up to jump). Hold left to brake when auto-drive is on.

Hills Riding is an original game inspired by classic hill-climb racing. Not affiliated with Fingersoft or Hill Climb Racing.
```

### Category

- **Application category:** Game → Racing (or Arcade)

### Tags (examples)

`racing`, `cars`, `physics`, `casual`, `hill climb`

## Content rating

Complete the IARC questionnaire in Play Console. Expected answers for this game:

- No user-generated content chat
- No real gambling
- Mild cartoon violence only (vehicle crashes) — typically **Everyone** / low age rating
- Contains **ads**

## Ads declaration

- **Contains ads:** Yes
- Ad format: banner + interstitial / full-screen
- Mediation: Google AdMob (`ca-app-pub-5172543149836113~7272066455`)

## Data safety form (suggested answers)

Declare accurately; adjust if you add analytics later.

| Data type | Collected? | Shared? | Purpose |
|-----------|------------|---------|---------|
| Personal info (name, email) | No | — | — |
| Location (precise) | No | — | — |
| Location (approx via ads/IP) | Yes (by AdMob) | Yes (ad partners) | Advertising |
| App activity / ad interactions | Yes (by AdMob) | Yes | Advertising |
| Device / advertising ID | Yes (by AdMob) | Yes | Advertising |
| Game progress | Yes (on device only) | No | App functionality |

- **Data encrypted in transit:** Yes (HTTPS for ads / Play)
- **Users can request deletion:** Local data cleared by uninstall / clear storage; contact support for questions
- **Committed to Play Families Policy:** Only if you enroll; otherwise target **general audience** (recommended while showing standard AdMob ads)

## Target audience

Recommended: **18+** or **general / mixed** with ads — avoid “Primarily children” while using standard AdMob units unless you configure child-directed treatment / Families ads.

## App access / permissions

Permissions used:

- `INTERNET` — ads and Google Play services
- `ACCESS_NETWORK_STATE` — connectivity for ads
- `AD_ID` — advertising ID (Android 13+)

No camera, contacts, microphone, or precise location.

## Graphics (you must supply)

| Asset | Size |
|-------|------|
| App icon | 512 × 512 PNG (32-bit) |
| Feature graphic | 1024 × 500 |
| Phone screenshots | ≥ 2 (landscape 16:9 recommended) |
| 7" / 10" tablet screenshots | optional but recommended |

Capture screenshots from a release or debug build in landscape.

## Release build commands

```bash
# 1) Create keystore once (example)
keytool -genkeypair -v -storetype JKS -keystore android/hills-riding-release.jks -alias hillsriding -keyalg RSA -keysize 2048 -validity 10000

# 2) Copy android/keystore.properties.example → android/keystore.properties and fill passwords

# 3) Sync web + native
npm run android:sync

# 4) Build Play Bundle
npm run android:bundle
```

Output (typical):

`android/app/build/outputs/bundle/release/app-release.aab`

Upload that AAB in Play Console → Production / Testing track.

## Support

- Email: see `SUPPORT_EMAIL` in `src/data/appInfo.ts`
- Privacy / Terms: host `public/legal/*.html` publicly and link them in Play Console and on the store listing
