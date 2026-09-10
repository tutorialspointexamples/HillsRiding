/**
 * AdManager — stable AdMob banner + timed full-screen overlay.
 *
 * Hang-safety rules:
 * 1. Never await native AdMob before showing the closeable overlay.
 * 2. Never leave Phaser paused without a guaranteed resume path.
 * 3. Serialize all native banner ops (no overlapping hide/show).
 * 4. Back off on load failures (no retry storms).
 * 5. Auto-dismiss full-screen ads after a max lifetime.
 */

import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  InterstitialAdPluginEvents,
} from '@capacitor-community/admob';
import {
  BANNER_CLEARANCE_PX,
  getSystemInsetsScreen,
  setNativeBannerHeight,
} from '../ui/layout';
import { ADMOB_APP_ID as APP_INFO_ADMOB_ID } from '../data/appInfo';

export const ADMOB_APP_ID = APP_INFO_ADMOB_ID;

export const AD_UNITS = [
  'ca-app-pub-5172543149836113/6422019215',
  'ca-app-pub-5172543149836113/9323514724',
  'ca-app-pub-5172543149836113/6809032026',
  'ca-app-pub-5172543149836113/2689823615',
  'ca-app-pub-5172543149836113/1376741943',
  'ca-app-pub-5172543149836113/5495950355',
  'ca-app-pub-5172543149836113/9131943036',
  'ca-app-pub-5172543149836113/5192698021',
  'ca-app-pub-5172543149836113/4717221158',
  'ca-app-pub-5172543149836113/1253453016',
] as const;

const INTERSTITIAL_INTERVAL_MS = 2 * 60 * 1000;
/** Soft refresh — avoid hammering AdMob while idle. */
const BANNER_ROTATE_MS = 3 * 60 * 1000;
const FORCED_VIEW_SEC = 10;
/** Hard cap so an ad can never trap the player. */
const FULLSCREEN_MAX_SEC = FORCED_VIEW_SEC + 25;
const BANNER_FAIL_BACKOFF_MS = 20_000;
const ADMOB_OP_TIMEOUT_MS = 4_000;

const isNative = Capacitor.isNativePlatform();

function pickUnit(exclude?: string): string {
  const pool = AD_UNITS.filter((u) => u !== exclude);
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Reject if a native AdMob call takes too long (prevents forever-awaits). */
function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`[AdMob] timeout: ${label}`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/* ─── Serialized native banner queue ───────────────────────────────────── */

let admobReady = false;
let admobInitFailed = false;
let currentBannerUnit: string | null = null;
let fullscreenOpen = false;
/** Pause native banners/interstitials while the app is backgrounded (bitmap vitals). */
let adsBackgrounded = false;
let bannerBusy = false;
let bannerFailUntil = 0;
let bannerChain: Promise<void> = Promise.resolve();
let interstitialTimer: ReturnType<typeof setTimeout> | null = null;
let bannerRotateTimer: ReturnType<typeof setInterval> | null = null;
let listenersBound = false;
let bannerRetryTimer: ReturnType<typeof setTimeout> | null = null;

function enqueueBannerOp(op: () => Promise<void>): Promise<void> {
  bannerChain = bannerChain
    .then(() => op())
    .catch((e) => {
      console.warn('[AdMob] op failed', e);
    });
  return bannerChain;
}

async function ensureAdMob(): Promise<boolean> {
  if (!isNative || admobInitFailed) return false;
  if (admobReady) return true;
  try {
    await withTimeout(
      AdMob.initialize({
        initializeForTesting: false,
      }),
      ADMOB_OP_TIMEOUT_MS,
      'initialize',
    );
    bindListeners();
    admobReady = true;
    return true;
  } catch (e) {
    console.warn('[AdMob] initialize failed', e);
    admobInitFailed = true;
    return false;
  }
}

function bindListeners(): void {
  if (listenersBound) return;
  listenersBound = true;
  void AdMob.addListener(BannerAdPluginEvents.SizeChanged, (size) => {
    // Ignore the zero report emitted while a banner is being swapped, otherwise
    // the playfield resizes twice on every rotation.
    const h = Number(size?.height ?? 0);
    if (h <= 0) return;
    setNativeBannerHeight(h + getSystemInsetsScreen().bottom);
  });
  void AdMob.addListener(BannerAdPluginEvents.FailedToLoad, (err) => {
    console.warn('[AdMob] banner failed', err);
    bannerFailUntil = Date.now() + BANNER_FAIL_BACKOFF_MS;
    // Single delayed retry — never storm
    if (bannerRetryTimer) clearTimeout(bannerRetryTimer);
    bannerRetryTimer = setTimeout(() => {
      bannerRetryTimer = null;
      if (!fullscreenOpen && !bannerBusy && !adsBackgrounded) {
        void showBottomBanner(true);
      }
    }, BANNER_FAIL_BACKOFF_MS);
  });
}

async function clearNativeBanner(): Promise<void> {
  if (!isNative || !admobReady) return;
  try {
    await withTimeout(AdMob.hideBanner(), ADMOB_OP_TIMEOUT_MS, 'hideBanner');
  } catch {
    /* ignore */
  }
  try {
    await withTimeout(AdMob.removeBanner(), ADMOB_OP_TIMEOUT_MS, 'removeBanner');
  } catch {
    /* ignore */
  }
}

async function showBottomBanner(forceNew = false): Promise<void> {
  if (!isNative || fullscreenOpen || admobInitFailed || adsBackgrounded) return;
  if (Date.now() < bannerFailUntil) return;

  return enqueueBannerOp(async () => {
    if (fullscreenOpen || bannerBusy) return;
    bannerBusy = true;
    try {
      if (!(await ensureAdMob())) return;
      const adId = forceNew
        ? pickUnit(currentBannerUnit ?? undefined)
        : (currentBannerUnit ?? pickUnit());
      currentBannerUnit = adId;
      await clearNativeBanner();
      const sys = getSystemInsetsScreen();
      await withTimeout(
        AdMob.showBanner({
          adId,
          adSize: BannerAdSize.ADAPTIVE_BANNER,
          position: BannerAdPosition.BOTTOM_CENTER,
          margin: Math.round(sys.bottom),
          isTesting: false,
        }),
        ADMOB_OP_TIMEOUT_MS,
        'showBanner',
      );
    } finally {
      bannerBusy = false;
    }
  });
}

/* ─── Phaser pause helpers (safe) ──────────────────────────────────────── */

type HillsGame = {
  scene?: {
    pause?: (key?: string) => void;
    resume?: (key?: string) => void;
    isPaused?: (key?: string) => boolean;
    isActive?: (key?: string) => boolean;
    getScenes?: (activeOnly?: boolean) => { scene: { key: string } }[];
  };
};

function getGame(): HillsGame | undefined {
  return (window as unknown as { __hillsGame?: HillsGame }).__hillsGame;
}

function pauseGameSafely(): string[] {
  const game = getGame();
  const pausedKeys: string[] = [];
  try {
    const scenes = game?.scene?.getScenes?.(true) ?? [];
    for (const s of scenes) {
      const key = s?.scene?.key;
      if (!key) continue;
      // Don't pause Boot/Preload leftovers
      if (key === 'Boot' || key === 'Preload') continue;
      try {
        if (game?.scene && !game.scene.isPaused?.(key)) {
          game.scene.pause?.(key);
          pausedKeys.push(key);
        }
      } catch {
        /* ignore one scene */
      }
    }
  } catch {
    /* ignore */
  }
  return pausedKeys;
}

function resumeGameSafely(pausedKeys: string[]): void {
  const game = getGame();
  try {
    for (const key of pausedKeys) {
      try {
        game?.scene?.resume?.(key);
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
}

/* ─── Web banner (browser only) ────────────────────────────────────────── */

const ADSENSE_CLIENT = 'ca-pub-5172543149836113';
const ADSENSE_SLOTS = AD_UNITS.map((u) => u.split('/')[1]);

let adsenseLoaded = false;
let webBannerEl: HTMLElement | null = null;

function loadAdsenseScript(): void {
  if (adsenseLoaded) return;
  adsenseLoaded = true;
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
  document.head.appendChild(s);
}

function pushAd(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push({});
  } catch {
    /* ignore */
  }
}

/**
 * Fixed-size horizontal banner only.
 * Do NOT use data-ad-format=auto / full-width-responsive — that expands into
 * a huge black block covering the game in desktop browsers.
 */
function makeFixedBannerIns(slot: string, w: number, h: number): HTMLElement {
  const ins = document.createElement('ins');
  ins.className = 'adsbygoogle';
  Object.assign(ins.style, {
    display: 'inline-block',
    width: `${w}px`,
    height: `${h}px`,
    maxWidth: '100%',
    maxHeight: `${h}px`,
    overflow: 'hidden',
    verticalAlign: 'middle',
  });
  ins.setAttribute('data-ad-client', ADSENSE_CLIENT);
  ins.setAttribute('data-ad-slot', slot);
  // Explicit size — no "auto" / full-width-responsive
  return ins;
}

function clampWebAdsInBanner(root: HTMLElement): void {
  // Keep any injected iframes inside the fixed banner strip
  const lock = (el: HTMLElement) => {
    el.style.maxHeight = `${BANNER_CLEARANCE_PX}px`;
    el.style.maxWidth = '100%';
    el.style.overflow = 'hidden';
  };
  lock(root);
  root.querySelectorAll('iframe, ins, div').forEach((n) => {
    lock(n as HTMLElement);
  });
}

function webShowBanner(): void {
  // AdSense must never run inside the native WebView: its anchor/auto frames
  // attach themselves to the top of the viewport and cover the game.
  if (isNative) return;
  try {
    purgeTopOverlays();
    fullscreenOpen = false;

    loadAdsenseScript();
    if (webBannerEl) webBannerEl.remove();
    webBannerEl = document.createElement('div');
    webBannerEl.id = 'hr-web-banner';
    const sys = getSystemInsetsScreen();
    Object.assign(webBannerEl.style, {
      position: 'fixed',
      bottom: `${sys.bottom}px`,
      left: `${sys.left}px`,
      right: `${sys.right}px`,
      width: 'auto',
      height: `${BANNER_CLEARANCE_PX}px`,
      maxHeight: `${BANNER_CLEARANCE_PX}px`,
      zIndex: '9000',
      background: '#0d1a12',
      overflow: 'hidden',
      contain: 'strict',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      touchAction: 'auto',
      pointerEvents: 'auto',
      boxSizing: 'border-box',
      borderTop: '1px solid #1f3328',
    });

    // Pick a standard banner size that fits the strip (never taller than clearance)
    const slot = ADSENSE_SLOTS[Math.floor(Math.random() * ADSENSE_SLOTS.length)];
    const adH = Math.min(90, BANNER_CLEARANCE_PX - 2);
    const adW = Math.min(728, Math.max(320, window.innerWidth - 16));
    const ins = makeFixedBannerIns(slot, adW, adH);
    webBannerEl.appendChild(ins);
    document.body.appendChild(webBannerEl);
    pushAd();
    clampWebAdsInBanner(webBannerEl);

    // Re-clamp if AdSense injects oversized nodes
    const mo = new MutationObserver(() => {
      if (webBannerEl) clampWebAdsInBanner(webBannerEl);
    });
    mo.observe(webBannerEl, { childList: true, subtree: true });
    window.setTimeout(() => mo.disconnect(), 8000);
    window.dispatchEvent(new Event('resize'));
  } catch (e) {
    console.warn('[Ads] web banner', e);
  }
}

/**
 * Delete anything that is not ours and is glued to the top of the viewport.
 * AdSense anchor frames and stale overlays land there and cover the HUD.
 */
export function purgeTopOverlays(): void {
  if (typeof document === 'undefined') return;
  document.getElementById('hr-fullscreen-ad')?.remove();
  const keep = new Set(['hr-web-banner', 'game-container', 'orient-overlay']);
  for (const node of Array.from(document.body.children)) {
    const el = node as HTMLElement;
    if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
    if (keep.has(el.id)) continue;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
    const box = el.getBoundingClientRect();
    const wide = box.width > window.innerWidth * 0.5;
    const atTop = box.top <= 4 && box.bottom > 8;
    if (wide && atTop) el.remove();
  }
}

let topGuardBound = false;

function bindTopOverlayGuard(): void {
  if (topGuardBound || typeof document === 'undefined') return;
  topGuardBound = true;
  purgeTopOverlays();
  const observer = new MutationObserver(() => purgeTopOverlays());
  observer.observe(document.body, { childList: true });
  window.addEventListener('resize', purgeTopOverlays);
}

/* ─── Full-screen overlay ──────────────────────────────────────────────── */

let fullscreenTick: ReturnType<typeof setInterval> | null = null;
let fullscreenSafety: ReturnType<typeof setTimeout> | null = null;
let interstitialDismissHandle: { remove: () => Promise<void> } | null = null;

function clearFullscreenTimers(): void {
  if (fullscreenTick) {
    clearInterval(fullscreenTick);
    fullscreenTick = null;
  }
  if (fullscreenSafety) {
    clearTimeout(fullscreenSafety);
    fullscreenSafety = null;
  }
}

/**
 * Ad break every 2 minutes — native interstitial only.
 *
 * No HTML overlay is ever created: any DOM layer we own can survive a failed
 * ad load and end up covering the HUD. The interstitial is a native window, so
 * the game surface stays untouched underneath it.
 */
function showFullscreenAd(): void {
  if (fullscreenOpen || adsBackgrounded) return;
  purgeTopOverlays();
  if (!isNative) return;

  fullscreenOpen = true;
  clearFullscreenTimers();

  const pausedKeys = pauseGameSafely();

  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    clearFullscreenTimers();
    if (interstitialDismissHandle) {
      void interstitialDismissHandle.remove();
      interstitialDismissHandle = null;
    }
    fullscreenOpen = false;
    resumeGameSafely(pausedKeys);
    purgeTopOverlays();
    void enqueueBannerOp(async () => {
      await clearNativeBanner();
      bannerBusy = false;
      // showBottomBanner checks fullscreenOpen — already false
      void showBottomBanner(true);
    });
  };

  fullscreenSafety = setTimeout(finish, FULLSCREEN_MAX_SEC * 1000);

  void (async () => {
    try {
      if (!(await ensureAdMob())) {
        finish();
        return;
      }
      interstitialDismissHandle = await AdMob.addListener(
        InterstitialAdPluginEvents.Dismissed,
        () => {
          finish();
        },
      );
      await withTimeout(
        AdMob.prepareInterstitial({ adId: pickUnit(), isTesting: false }),
        ADMOB_OP_TIMEOUT_MS,
        'prepareInterstitial',
      );
      await withTimeout(AdMob.showInterstitial(), ADMOB_OP_TIMEOUT_MS, 'showInterstitial');
    } catch {
      finish();
    }
  })();
}

/* ─── Public API ───────────────────────────────────────────────────────── */

export async function initBanner(): Promise<void> {
  try {
    bindTopOverlayGuard();
    if (isNative) {
      await ensureAdMob();
      void showBottomBanner(true);
      if (!bannerRotateTimer) {
        bannerRotateTimer = setInterval(() => {
          if (!fullscreenOpen && !bannerBusy && Date.now() >= bannerFailUntil) {
            void showBottomBanner(true);
          }
        }, BANNER_ROTATE_MS);
      }
    } else {
      webShowBanner();
    }
  } catch (e) {
    console.warn('[Ads] initBanner', e);
  }
}

export function startInterstitialLoop(): void {
  // Full-screen ad breaks only on native (AdMob).
  // In browser they produce a giant black overlay + broken AdSense fills.
  if (!isNative) return;
  if (interstitialTimer) return;

  const schedule = () => {
    interstitialTimer = setTimeout(() => {
      try {
        showFullscreenAd();
      } catch (e) {
        console.warn('[Ads] fullscreen', e);
        fullscreenOpen = false;
        document.getElementById('hr-fullscreen-ad')?.remove();
      }
      interstitialTimer = null;
      schedule();
    }, INTERSTITIAL_INTERVAL_MS);
  };
  schedule();
}

export function stopInterstitialLoop(): void {
  if (interstitialTimer) {
    clearTimeout(interstitialTimer);
    interstitialTimer = null;
  }
  if (bannerRotateTimer) {
    clearInterval(bannerRotateTimer);
    bannerRotateTimer = null;
  }
  if (bannerRetryTimer) {
    clearTimeout(bannerRetryTimer);
    bannerRetryTimer = null;
  }
  clearFullscreenTimers();
}

export function rotateBanner(): void {
  if (fullscreenOpen || bannerBusy || adsBackgrounded) return;
  if (isNative) void showBottomBanner(true);
  else webShowBanner();
}

/** Drop AdMob views when the app is not visible so bitmap memory can fall. */
export async function setAdsForeground(active: boolean): Promise<void> {
  adsBackgrounded = !active;
  purgeTopOverlays();
  if (!active) {
    stopInterstitialLoop();
    if (isNative) await clearNativeBanner();
    else document.getElementById('hr-web-banner')?.remove();
    return;
  }
  if (isNative) {
    void showBottomBanner(false);
    if (!bannerRotateTimer) {
      bannerRotateTimer = setInterval(() => {
        if (!fullscreenOpen && !bannerBusy && !adsBackgrounded && Date.now() >= bannerFailUntil) {
          void showBottomBanner(true);
        }
      }, BANNER_ROTATE_MS);
    }
  } else {
    webShowBanner();
  }
  startInterstitialLoop();
}
