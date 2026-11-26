/**
 * Re-apply local AdMob Android fixes after npm install / cap sync.
 * - BannerExecutor NPE guards
 * - AGP 9: proguard-android-optimize.txt (proguard-android.txt is disallowed)
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const admobAndroid = join(root, 'node_modules', '@capacitor-community', 'admob', 'android');
const src = join(root, 'patches', 'capacitor-community-admob', 'BannerExecutor.java');
const dest = join(
  admobAndroid,
  'src',
  'main',
  'java',
  'com',
  'getcapacitor',
  'community',
  'admob',
  'banner',
  'BannerExecutor.java',
);

if (!existsSync(admobAndroid)) {
  console.warn('[admob-patch] admob android not installed; skip');
  process.exit(0);
}

if (existsSync(src)) {
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
  console.log('[admob-patch] applied BannerExecutor NPE fix');
} else {
  console.warn('[admob-patch] missing', src);
}

const gradle = join(admobAndroid, 'build.gradle');
if (existsSync(gradle)) {
  const before = readFileSync(gradle, 'utf8');
  const after = before.replace(
    "getDefaultProguardFile('proguard-android.txt')",
    "getDefaultProguardFile('proguard-android-optimize.txt')",
  );
  if (after !== before) {
    writeFileSync(gradle, after);
    console.log('[admob-patch] switched admob to proguard-android-optimize.txt');
  }
}
