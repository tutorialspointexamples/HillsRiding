# Play Store upload pack

## Signed App Bundle (upload this)

`HillsRiding-release.aab` — release-signed with your upload keystore.

Source path also:
`android/app/build/outputs/bundle/release/app-release.aab`

## Store listing graphics

| File | Use in Play Console |
|------|---------------------|
| `icon-512.png` | App icon (512 × 512) |
| `feature-graphic-1024x500.png` | Feature graphic (1024 × 500) |
| `screenshot-1-gameplay.png` | Phone screenshot (1920 × 1080 landscape) |
| `screenshot-2-stages.png` | Phone screenshot (1920 × 1080 landscape) |

## Keystore (private — do not upload / commit)

- Keystore file: `android/hills-riding-release.jks` (gitignored)
- Passwords: `android/keystore.properties` and `android/RELEASE_KEYSTORE_BACKUP.local.txt` (gitignored)

**Back up the `.jks` + passwords offline.** Losing them means you cannot publish updates under the same signing key (unless you use Play App Signing and only lose the upload key — still painful).

## Privacy Policy URL

https://tutorialspointexamples.github.io/HillsRiding/privacy-policy.html
