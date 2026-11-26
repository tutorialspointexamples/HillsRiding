# Google Play Store — Hills Riding

Listing for **Hills Riding** (`com.w3stech.HillsRiding`) · AdMob publisher **`pub-5172543149836113`**.

Public legal site: https://tutorialspointexamples.github.io/HillsRiding/

| Play Console field | Value |
|--------------------|--------|
| Privacy policy | https://tutorialspointexamples.github.io/HillsRiding/privacy-policy.html |
| Data deletion | https://tutorialspointexamples.github.io/HillsRiding/data-deletion.html |
| Developer website | https://tutorialspointexamples.github.io/HillsRiding/ |
| Support email | tutorialspointexamples@gmail.com |

---

## Play Console declarations (complete these)

Use these answers so they match the app binary and privacy policy.

### App content

| Question | Answer |
|----------|--------|
| **Privacy policy** | URL above |
| **Ads** — Does your app contain ads? | **Yes** |
| **Advertising ID** — Does your app use advertising ID? | **Yes** (AdMob; manifest has `AD_ID`) |
| **News apps** | No |
| **COVID-19 contact tracing / status apps** | No |
| **Data safety** | Fill using the table below |
| **Data deletion** | Provide the data-deletion URL; users can Reset Save / uninstall |
| **Government apps** | No |
| **Financial features** | No |
| **Health** | No |
| **Health Connect** | No |
| **Foreground services** | None that require Play declaration |
| **Photo and video permissions** | **No** — app does not use photos/videos |
| **User-generated content** | No |
| **Content ratings** | Complete IARC questionnaire |
| **Target audience** | **18 and over** (or 13+ **without** selecting children). Do **not** choose “Primarily children” or mixed-with-children while using standard AdMob |
| **Families policy** | Do **not** enroll / do **not** claim Families compliance |
| **Store listing contact** | Email + developer website URL above |

### Advertising ID (Android 13+)

Answer **Yes**. The app and AdMob declare `com.google.android.gms.permission.AD_ID`. Choosing No will block releases.

### Data safety form

- **Does your app collect or share user data?** Yes (via Google AdMob; game saves stay on device)
- **Encrypted in transit:** Yes (HTTPS for ads / Play)
- **Users can request that data be deleted:** Yes — local game data via uninstall/clear/reset; ads via Google tools + support email
- **Committed to Play Families Policy:** **No** (do not check)

| Data type | Collected? | Shared? | Optional? | Purposes |
|-----------|------------|---------|-----------|----------|
| Name, email, phone | No | — | — | — |
| Precise location | No | — | — | — |
| Approximate location | Yes (AdMob / IP) | Yes, ad partners | Yes (ads) | Advertising |
| App interactions / ads | Yes (AdMob) | Yes | Yes | Advertising |
| Device or other IDs (Advertising ID) | Yes (AdMob) | Yes | Yes | Advertising |
| Photos / videos | No | — | — | — |
| Game progress (on device) | Collected on device only — if the form asks “collected by you,” treat as **not sent to your servers**. If you must declare local storage, purpose = App functionality, not shared |

### Content rating (IARC)

- No user-generated chat
- No real-money gambling
- Mild cartoon vehicle crashes only
- **Contains ads:** Yes

### Category

Game → **Racing** (or Arcade)

---

## AdMob / ads.txt

Publisher: `pub-5172543149836113`  
App ID: `ca-app-pub-5172543149836113~7272066455`

1. In **AdMob → Privacy & messaging**, create GDPR / IDFA / U.S. state messages as required.
2. Publish **app-ads.txt** at the **root of the domain** you list as Developer website:

```
google.com, pub-5172543149836113, DIRECT, f08c47fec0942fa0
```

A copy lives in `docs/app-ads.txt`. GitHub **project** Pages hosts it at  
`https://tutorialspointexamples.github.io/HillsRiding/app-ads.txt`  
AdMob crawls **`https://<hostname>/app-ads.txt`** only. For `tutorialspointexamples.github.io`, put the same file at the **user site root** (repo `tutorialspointexamples.github.io`) **or** use a custom domain as Developer website and host `app-ads.txt` there.

3. Play Console → Store settings → **Developer website** = your legal site URL.

---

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

---

## Technical compliance (already in this project)

- **Target API 36** (Android 16) — required for new Play uploads from 31 Aug 2026
- **AD_ID** permission declared
- HTTPS-only (`usesCleartextTraffic=false`)
- No camera / mic / photos / precise location
- Landscape game; 16 KB–friendly packaging flags

Current version: **1.0.9** (`versionCode` 10)

---

## Play technical quality (Aug 2026 / enforcement 2027)

Source: [Elevating app quality](https://android-developers.googleblog.com/2026/08/app-quality-memory-optimization-secure-onboarding.html) and [Play Console technical quality requirements](https://support.google.com/googleplay/android-developer/answer/17492799).

| Requirement | When | Hills Riding |
|-------------|------|----------------|
| Edge-to-edge (targetSdk 35+) | Android 15+ | `EdgeToEdge.enable(this)` in `MainActivity`. No `FLAG_FULLSCREEN` / `FLAG_LAYOUT_NO_LIMITS`. No theme `statusBarColor` / `navigationBarColor`. Insets go to the WebView → JS (`__hillsApplyInsets`). Immersive bars use `WindowInsetsControllerCompat.hide()`. |
| Memory vitals (P90 Anon RSS+Swap) | Feb 2027 | **Game** category (`appCategory="game"`). Pause Phaser + engine audio + AdMob views on background / `onTrimMemory`. `largeHeap=false`. Lower GPU/physics on devices with ≤4 GB `deviceMemory`. |
| Bitmap memory (background > 200 MB is bad) | Feb 2027 | WebView `onPause` / `pauseTimers` / `clearCache(false)` when UI is hidden. Do not keep banners while backgrounded. |
| DEX shrink + optimize + obfuscate ≥ 25% | Feb 2027 | **Games only if DEX > 50 MB.** This Capacitor game is typically well under that. Release still uses R8: `minifyEnabled` + `shrinkResources` + `proguard-android-optimize.txt` + `android.enableR8.fullMode=true`. Confirm percentages in Play Console → App bundle explorer after upload. |
| Zero-Tap Sign-In (Restore Credentials) | Apr 2027 | **Does not apply.** Games are currently out of scope, and this app has **no user accounts**. Local progress uses Android Auto Backup / device transfer of SharedPreferences (`backup_rules.xml` + `data_extraction_rules.xml`). If you add Google/Play Games sign-in later, implement Restore Credentials then. |

---

## Graphics

| Asset | Size |
|-------|------|
| App icon | 512 × 512 PNG |
| Feature graphic | 1024 × 500 |
| Phone screenshots | ≥ 2 landscape |
| Files in repo | `store-listing/` |

---

## Release build

```bash
npm run android:sync
cd android && gradlew.bat assembleRelease bundleRelease
```

Upload **`.aab`**: `HillsRiding-release.aab` or `android/app/build/outputs/bundle/release/app-release.aab`
