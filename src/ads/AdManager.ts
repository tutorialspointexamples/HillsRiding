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

/** Dedicated AdMob Interstitial ad units (used randomly for full-screen & rewarded ads). */
export const INTERSTITIAL_AD_UNITS = [
  'ca-app-pub-5172543149836113/4375622916',
  'ca-app-pub-5172543149836113/2264464891',
  'ca-app-pub-5172543149836113/2072893204',
  'ca-app-pub-5172543149836113/5081492080',
  'ca-app-pub-5172543149836113/9128101199',
  'ca-app-pub-5172543149836113/4854135063',
  'ca-app-pub-5172543149836113/3002831494',
] as const;

/** Soft refresh — avoid hammering AdMob while idle. */
const BANNER_ROTATE_MS = 3 * 60 * 1000;
const FORCED_VIEW_SEC = 10;
/** Hard cap so an ad can never trap the player. */
const FULLSCREEN_MAX_SEC = FORCED_VIEW_SEC + 25;
const BANNER_FAIL_BACKOFF_MS = 20_000;
/** Short timeout for show/remove (UI-thread resolve). */
const ADMOB_OP_TIMEOUT_MS = 8_000;
/** Interstitial loads often need longer than a few seconds. */
const ADMOB_PREPARE_TIMEOUT_MS = 45_000;
const ADMOB_SHOW_INTERSTITIAL_TIMEOUT_MS = 12_000;
const REWARDED_PREPARE_TIMEOUT_MS = 10_000;

const isNative = Capacitor.isNativePlatform();

function pickUnit(exclude?: string): string {
  const pool = AD_UNITS.filter((u) => u !== exclude);
  return pool[Math.floor(Math.random() * pool.length)];
}

let lastInterstitialUnit: string | null = null;

function pickInterstitialUnit(exclude?: string): string {
  const pool = INTERSTITIAL_AD_UNITS.filter((u) => u !== exclude);
  const chosen = pool[Math.floor(Math.random() * pool.length)] ?? INTERSTITIAL_AD_UNITS[0];
  lastInterstitialUnit = chosen;
  return chosen;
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
/** True after a successful showBanner until we tear it down. */
let bannerPresent = false;
let fullscreenOpen = false;
/** Pause native banners/interstitials while the app is backgrounded (bitmap vitals). */
let adsBackgrounded = false;
let bannerBusy = false;
let bannerFailUntil = 0;
let bannerChain: Promise<void> = Promise.resolve();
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
  void AdMob.addListener(BannerAdPluginEvents.Loaded, () => {
    bannerPresent = true;
  });
  void AdMob.addListener(BannerAdPluginEvents.SizeChanged, (size) => {
    const h = Number(size?.height ?? 0);
    // Mid-swap zero reports would resize the playfield twice — ignore only then.
    if (h <= 0) {
      if (!bannerBusy) setNativeBannerHeight(0);
      return;
    }
    // SizeChanged height is already CSS/dp — do not add system inset px.
    setNativeBannerHeight(h);
    bannerPresent = true;
  });
  void AdMob.addListener(BannerAdPluginEvents.FailedToLoad, (err) => {
    console.warn('[AdMob] banner failed', err);
    // Plugin destroys the AdView on failure — keep JS state in sync.
    bannerPresent = false;
    currentBannerUnit = null;
    setNativeBannerHeight(0);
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

/**
 * Tear down the native banner.
 *
 * Do NOT call hideBanner() before removeBanner(): the plugin posts both to the
 * UI thread, and hideBanner can NPE on mAdView.pause() if remove already ran
 * (Play crash: BannerExecutor.lambda$hideBanner$1). removeBanner alone is enough.
 */
async function clearNativeBanner(): Promise<void> {
  if (!isNative) {
    bannerPresent = false;
    currentBannerUnit = null;
    setNativeBannerHeight(0);
    return;
  }
  if (!admobReady && !bannerPresent) {
    bannerPresent = false;
    currentBannerUnit = null;
    setNativeBannerHeight(0);
    return;
  }
  try {
    await withTimeout(AdMob.removeBanner(), ADMOB_OP_TIMEOUT_MS, 'removeBanner');
  } catch {
    /* ignore — banner may already be gone */
  }
  bannerPresent = false;
  currentBannerUnit = null;
  setNativeBannerHeight(0);
}

async function showBottomBanner(forceNew = false): Promise<void> {
  if (!isNative || fullscreenOpen || admobInitFailed || adsBackgrounded) return;
  if (Date.now() < bannerFailUntil) return;

  return enqueueBannerOp(async () => {
    if (fullscreenOpen || adsBackgrounded || bannerBusy) return;
    if (Date.now() < bannerFailUntil) return;
    bannerBusy = true;
    try {
      if (!(await ensureAdMob())) return;
      const adId = forceNew
        ? pickUnit(currentBannerUnit ?? undefined)
        : (currentBannerUnit ?? pickUnit());
      currentBannerUnit = adId;
      await clearNativeBanner();
      if (fullscreenOpen || adsBackgrounded) return;
      // margin 0 under immersive/edge-to-edge — do not pass inset px as AdMob dp.
      await withTimeout(
        AdMob.showBanner({
          adId,
          adSize: BannerAdSize.ADAPTIVE_BANNER,
          position: BannerAdPosition.BOTTOM_CENTER,
          margin: 0,
          isTesting: false,
        }),
        ADMOB_OP_TIMEOUT_MS,
        'showBanner',
      );
      bannerPresent = true;
    } catch (e) {
      bannerPresent = false;
      setNativeBannerHeight(0);
      console.warn('[AdMob] showBanner failed', e);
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

function isLocalWebHost(): boolean {
  if (typeof location === 'undefined') return true;
  const host = location.hostname;
  return (
    location.protocol === 'file:' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host.startsWith('192.168.') ||
    host.startsWith('10.') ||
    host.endsWith('.local')
  );
}

function removeWebBanner(): void {
  if (webBannerEl) {
    webBannerEl.remove();
    webBannerEl = null;
  }
  document.getElementById('hr-web-banner')?.remove();
  window.dispatchEvent(new Event('resize'));
}

function webShowBanner(): void {
  // AdSense must never run inside the native WebView: its anchor/auto frames
  // attach themselves to the top of the viewport and cover the game.
  if (isNative) return;
  // AdSense cannot serve real ads on localhost / private LAN hosts — never draw
  // a blank white placeholder box during local browser testing.
  if (isLocalWebHost()) {
    removeWebBanner();
    return;
  }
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
      // Stay hidden until AdSense confirms a real filled ad (never show white box).
      display: 'none',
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

    const revealIfFilled = () => {
      if (!webBannerEl) return;
      const status = ins.getAttribute('data-ad-status');
      if (status === 'filled') {
        webBannerEl.style.display = 'flex';
        clampWebAdsInBanner(webBannerEl);
        window.dispatchEvent(new Event('resize'));
      } else if (status === 'unfilled') {
        removeWebBanner();
      }
    };

    // Re-clamp if AdSense injects oversized nodes, and reveal only if filled
    const mo = new MutationObserver(() => {
      if (webBannerEl) clampWebAdsInBanner(webBannerEl);
      revealIfFilled();
    });
    mo.observe(webBannerEl, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-ad-status'],
    });
    window.setTimeout(() => {
      mo.disconnect();
      if (ins.getAttribute('data-ad-status') !== 'filled') {
        removeWebBanner();
      }
    }, 6000);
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
let foregroundRecoveryTimer: ReturnType<typeof setTimeout> | null = null;
let finishFullscreenCb: (() => void) | null = null;
let interstitialDismissHandle: { remove: () => Promise<void> } | null = null;
let interstitialFailHandle: { remove: () => Promise<void> } | null = null;
let interstitialReady = false;
let interstitialPreparing = false;

/** Max wait for an un-preloaded ad at run end (popup still shows if it misses). */
const GAME_END_PREPARE_TIMEOUT_MS = 6_000;
/** Minimum gap between automatic end-of-game full-screen ads (rewarded ads bypass it). */
const AD_COOLDOWN_MS = 30_000;
let lastInterstitialShownAt = 0;
const PRELOAD_RETRY_MS = 15_000;
const PRELOAD_MAX_RETRIES = 3;
let preloadRetryTimer: ReturnType<typeof setTimeout> | null = null;
let preloadRetries = 0;

function clearFullscreenTimers(): void {
  if (fullscreenTick) {
    clearInterval(fullscreenTick);
    fullscreenTick = null;
  }
  if (fullscreenSafety) {
    clearTimeout(fullscreenSafety);
    fullscreenSafety = null;
  }
  if (foregroundRecoveryTimer) {
    clearTimeout(foregroundRecoveryTimer);
    foregroundRecoveryTimer = null;
  }
}

function clearInterstitialListeners(): void {
  if (interstitialDismissHandle) {
    void interstitialDismissHandle.remove();
    interstitialDismissHandle = null;
  }
  if (interstitialFailHandle) {
    void interstitialFailHandle.remove();
    interstitialFailHandle = null;
  }
}

/**
 * Preload a native interstitial in the background using a random interstitial
 * unit so it can appear immediately on run end or reward clicks.
 */
export function preloadInterstitial(): void {
  if (!isNative || adsBackgrounded || admobInitFailed) return;
  if (interstitialReady || interstitialPreparing) return;

  interstitialPreparing = true;
  void (async () => {
    try {
      if (!(await ensureAdMob())) return;
      const adId = pickInterstitialUnit(lastInterstitialUnit ?? undefined);
      await withTimeout(
        AdMob.prepareInterstitial({ adId, isTesting: false }),
        ADMOB_PREPARE_TIMEOUT_MS,
        'prepareInterstitial',
      );
      interstitialReady = true;
      preloadRetries = 0;
    } catch (e) {
      interstitialReady = false;
      console.warn('[AdMob] preload interstitial failed', e);
      schedulePreloadRetry();
    } finally {
      interstitialPreparing = false;
    }
  })();
}

/** Try again a few times after a failed preload so an ad is usually ready at run end. */
function schedulePreloadRetry(): void {
  if (preloadRetryTimer || preloadRetries >= PRELOAD_MAX_RETRIES) return;
  preloadRetries += 1;
  preloadRetryTimer = setTimeout(() => {
    preloadRetryTimer = null;
    preloadInterstitial();
  }, PRELOAD_RETRY_MS);
}

/**
 * Show a native full-screen interstitial and resolve once dismissed (or on
 * failure/timeout so the player is never trapped).
 */
function presentInterstitial(prepareTimeoutMs: number, force = false): Promise<void> {
  if (fullscreenOpen || adsBackgrounded || !isNative) {
    return Promise.resolve();
  }
  // Automatic ads respect the cooldown; player-requested ads (force) always play.
  if (!force && Date.now() - lastInterstitialShownAt < AD_COOLDOWN_MS) {
    return Promise.resolve();
  }
  purgeTopOverlays();

  fullscreenOpen = true;
  clearFullscreenTimers();

  const pausedKeys = pauseGameSafely();

  return new Promise<void>((resolve) => {
    let closed = false;
    const finish = () => {
      if (closed) return;
      closed = true;
      finishFullscreenCb = null;
      clearFullscreenTimers();
      clearInterstitialListeners();
      fullscreenOpen = false;
      resumeGameSafely(pausedKeys);
      purgeTopOverlays();
      void enqueueBannerOp(async () => {
        bannerBusy = false;
        await clearNativeBanner();
      }).then(() => {
        // showBottomBanner enqueues its own op — never nest inside the clear op
        void showBottomBanner(true);
      });
      preloadInterstitial();
      resolve();
    };
    finishFullscreenCb = finish;

    fullscreenSafety = setTimeout(finish, FULLSCREEN_MAX_SEC * 1000);

    void (async () => {
      try {
        if (!(await ensureAdMob())) {
          finish();
          return;
        }
        if (!interstitialReady) {
          interstitialPreparing = true;
          try {
            const firstUnit = pickInterstitialUnit(lastInterstitialUnit ?? undefined);
            try {
              await withTimeout(
                AdMob.prepareInterstitial({ adId: firstUnit, isTesting: false }),
                prepareTimeoutMs,
                'prepareInterstitial',
              );
              interstitialReady = true;
            } catch {
              // Retry once with a different random interstitial unit before giving up
              const fallbackUnit = pickInterstitialUnit(firstUnit);
              await withTimeout(
                AdMob.prepareInterstitial({ adId: fallbackUnit, isTesting: false }),
                Math.min(prepareTimeoutMs, 6_000),
                'prepareInterstitial:fallback',
              );
              interstitialReady = true;
            }
          } finally {
            interstitialPreparing = false;
          }
        }
        interstitialDismissHandle = await AdMob.addListener(
          InterstitialAdPluginEvents.Dismissed,
          () => {
            finish();
          },
        );
        interstitialFailHandle = await AdMob.addListener(
          InterstitialAdPluginEvents.FailedToShow,
          () => {
            finish();
          },
        );
        interstitialReady = false;
        await withTimeout(
          AdMob.showInterstitial(),
          ADMOB_SHOW_INTERSTITIAL_TIMEOUT_MS,
          'showInterstitial',
        );
        lastInterstitialShownAt = Date.now();
      } catch {
        interstitialReady = false;
        finish();
      }
    })();
  });
}

/**
 * Show a full-screen interstitial right when a run ends, before Results.
 * Uses a short prepare cap if not already preloaded so Results never hangs.
 */
export async function showGameEndAd(force = false): Promise<void> {
  await presentInterstitial(GAME_END_PREPARE_TIMEOUT_MS, force);
}

/* ─── Public API ───────────────────────────────────────────────────────── */

export async function initBanner(): Promise<void> {
  try {
    bindTopOverlayGuard();
    if (isNative) {
      await ensureAdMob();
      void showBottomBanner(true);
      preloadInterstitial();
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

/**
 * Timed mid-game interstitials are intentionally disabled.
 * Full-screen ads are shown only after game end (`showGameEndAd`) or when
 * the user explicitly requests a rewarded ad (`showRewardedAd`).
 */
export function startInterstitialLoop(): void {
  // No-op: never interrupt active gameplay with timed full-screen ads.
}

export function stopInterstitialLoop(): void {
  if (bannerRotateTimer) {
    clearInterval(bannerRotateTimer);
    bannerRotateTimer = null;
  }
  if (bannerRetryTimer) {
    clearTimeout(bannerRetryTimer);
    bannerRetryTimer = null;
  }
  // Never kill fullscreenSafety while an interstitial is open (AdActivity triggers onPause!)
  if (!fullscreenOpen) {
    clearFullscreenTimers();
  }
}

export function rotateBanner(): void {
  if (fullscreenOpen || bannerBusy || adsBackgrounded) return;
  if (isNative) void showBottomBanner(true);
  else webShowBanner();
}

/**
 * Show a rewarded-style full-screen ad for Revive or 2x Coins using a random
 * interstitial ad unit. On web/localhost or if unavailable, resolves cleanly
 * so the player is never blocked.
 */
export async function showRewardedAd(): Promise<boolean> {
  if (!isNative) return true;
  try {
    // Player asked for this ad (Revive / 2X Coins): always show it with a random unit.
    await presentInterstitial(REWARDED_PREPARE_TIMEOUT_MS, true);
    return true;
  } catch {
    return true;
  }
}

/** Drop AdMob views when the app is not visible so bitmap memory can fall. */
export async function setAdsForeground(active: boolean): Promise<void> {
  adsBackgrounded = !active;
  purgeTopOverlays();
  if (!active) {
    stopInterstitialLoop();
    if (isNative) {
      // Must go through the same queue as show/clear — concurrent remove vs
      // hide/show is what triggers BannerExecutor hideBanner NPEs.
      await enqueueBannerOp(async () => {
        await clearNativeBanner();
      });
    } else {
      document.getElementById('hr-web-banner')?.remove();
      webBannerEl = null;
    }
    return;
  }
  if (isNative) {
    // If we just returned to foreground and fullscreenOpen is still set,
    // arm a short recovery watchdog so a missed Dismissed event can never freeze the game.
    if (fullscreenOpen && finishFullscreenCb) {
      if (foregroundRecoveryTimer) clearTimeout(foregroundRecoveryTimer);
      foregroundRecoveryTimer = setTimeout(() => {
        foregroundRecoveryTimer = null;
        if (fullscreenOpen && finishFullscreenCb) {
          finishFullscreenCb();
        }
      }, 1500);
    }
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
}
