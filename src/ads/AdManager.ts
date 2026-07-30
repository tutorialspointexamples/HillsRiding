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
import { BANNER_CLEARANCE_PX } from '../ui/layout';

export const ADMOB_APP_ID = 'ca-app-pub-5172543149836113~7272066455';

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
  void AdMob.addListener(BannerAdPluginEvents.FailedToLoad, (err) => {
    console.warn('[AdMob] banner failed', err);
    bannerFailUntil = Date.now() + BANNER_FAIL_BACKOFF_MS;
    // Single delayed retry — never storm
    if (bannerRetryTimer) clearTimeout(bannerRetryTimer);
    bannerRetryTimer = setTimeout(() => {
      bannerRetryTimer = null;
      if (!fullscreenOpen && !bannerBusy) {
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
  if (!isNative || fullscreenOpen || admobInitFailed) return;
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

function makeIns(slot: string, height: number): HTMLElement {
  const ins = document.createElement('ins');
  ins.className = 'adsbygoogle';
  Object.assign(ins.style, {
    display: 'block',
    width: '100%',
    height: `${height}px`,
  });
  ins.setAttribute('data-ad-client', ADSENSE_CLIENT);
  ins.setAttribute('data-ad-slot', slot);
  ins.setAttribute('data-ad-format', 'auto');
  ins.setAttribute('data-full-width-responsive', 'true');
  return ins;
}

function webShowBanner(): void {
  try {
    loadAdsenseScript();
    if (webBannerEl) webBannerEl.remove();
    webBannerEl = document.createElement('div');
    Object.assign(webBannerEl.style, {
      position: 'fixed',
      bottom: '0',
      left: '0',
      width: '100%',
      height: `${BANNER_CLEARANCE_PX}px`,
      zIndex: '9000',
      background: '#000',
      overflow: 'hidden',
      touchAction: 'auto',
    });
    const slot = ADSENSE_SLOTS[Math.floor(Math.random() * ADSENSE_SLOTS.length)];
    webBannerEl.appendChild(makeIns(slot, BANNER_CLEARANCE_PX));
    document.body.appendChild(webBannerEl);
    pushAd();
  } catch (e) {
    console.warn('[Ads] web banner', e);
  }
}

async function showScreenAdNative(): Promise<void> {
  // Fire-and-forget: never block the overlay UI.
  void enqueueBannerOp(async () => {
    if (!fullscreenOpen) return;
    bannerBusy = true;
    try {
      if (!(await ensureAdMob())) return;

      // Prefer a real interstitial if the unit supports it
      const interstitialId = pickUnit();
      try {
        await withTimeout(
          AdMob.prepareInterstitial({ adId: interstitialId, isTesting: false }),
          ADMOB_OP_TIMEOUT_MS,
          'prepareInterstitial',
        );
        await withTimeout(
          AdMob.showInterstitial(),
          ADMOB_OP_TIMEOUT_MS,
          'showInterstitial',
        );
        return;
      } catch {
        /* unit may be banner-only — fall through */
      }

      // Visible large banner in the middle (close button stays at TOP in HTML)
      await clearNativeBanner();
      const adId = pickUnit(interstitialId);
      try {
        await withTimeout(
          AdMob.showBanner({
            adId,
            adSize: BannerAdSize.MEDIUM_RECTANGLE,
            position: BannerAdPosition.CENTER,
            margin: 0,
            isTesting: false,
          }),
          ADMOB_OP_TIMEOUT_MS,
          'screenBanner',
        );
      } catch {
        await withTimeout(
          AdMob.showBanner({
            adId: pickUnit(),
            adSize: BannerAdSize.LARGE_BANNER,
            position: BannerAdPosition.CENTER,
            margin: 0,
            isTesting: false,
          }),
          ADMOB_OP_TIMEOUT_MS,
          'screenBannerLarge',
        );
      }
    } finally {
      bannerBusy = false;
    }
  });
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
 * Full-screen ad every 2 minutes.
 * - Close / countdown fixed at TOP (never hidden by banner or bottom ads)
 * - Native interstitial or large center ad loads in the background
 */
function showFullscreenAd(): void {
  if (fullscreenOpen) return;
  document.getElementById('hr-fullscreen-ad')?.remove();

  fullscreenOpen = true;
  clearFullscreenTimers();

  const pausedKeys = pauseGameSafely();

  // Hide bottom web banner during break
  if (!isNative && webBannerEl) {
    webBannerEl.style.visibility = 'hidden';
  }

  const overlay = document.createElement('div');
  overlay.id = 'hr-fullscreen-ad';
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    background: 'rgba(0,0,0,0.88)',
    zIndex: '100000',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    touchAction: 'auto',
    pointerEvents: 'auto',
  });

  // ── TOP bar: countdown + close (always visible, above everything in HTML)
  const topBar = document.createElement('div');
  Object.assign(topBar.style, {
    flex: '0 0 auto',
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '14px 18px',
    paddingTop: 'max(14px, env(safe-area-inset-top))',
    background: 'rgba(0,0,0,0.92)',
    borderBottom: '1px solid #333',
    zIndex: '100002',
    pointerEvents: 'auto',
  });

  const label = document.createElement('div');
  Object.assign(label.style, {
    color: '#ffe066',
    fontFamily: 'Arial Black, Arial',
    fontSize: '16px',
    userSelect: 'none',
  });
  label.textContent = 'Advertisement';

  const countdown = document.createElement('div');
  Object.assign(countdown.style, {
    color: '#ffffff',
    fontFamily: 'Arial Black, Arial',
    fontSize: '16px',
    userSelect: 'none',
    minWidth: '120px',
    textAlign: 'right',
  });
  countdown.textContent = `Close in ${FORCED_VIEW_SEC}s`;

  topBar.appendChild(label);
  topBar.appendChild(countdown);
  overlay.appendChild(topBar);

  // ── Middle: transparent hole so native center ad can show through
  const middle = document.createElement('div');
  Object.assign(middle.style, {
    flex: '1 1 auto',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    // Allow taps through to native ad where needed; top bar keeps close
    pointerEvents: isNative ? 'none' : 'auto',
  });

  if (!isNative) {
    middle.style.pointerEvents = 'auto';
    try {
      loadAdsenseScript();
      const slot = ADSENSE_SLOTS[Math.floor(Math.random() * ADSENSE_SLOTS.length)];
      const wrap = document.createElement('div');
      Object.assign(wrap.style, {
        width: 'min(480px, 92vw)',
        background: '#111',
        borderRadius: '8px',
        overflow: 'hidden',
        pointerEvents: 'auto',
      });
      const ins = makeIns(slot, 280);
      ins.style.width = '100%';
      wrap.appendChild(ins);
      middle.appendChild(wrap);
      pushAd();
    } catch {
      middle.textContent = 'Ad';
      middle.style.color = '#888';
    }
  }
  overlay.appendChild(middle);

  // Bottom pad covers old bottom-banner zone
  const bottomPad = document.createElement('div');
  Object.assign(bottomPad.style, {
    flex: '0 0 auto',
    height: `${BANNER_CLEARANCE_PX}px`,
    background: 'rgba(0,0,0,0.92)',
    pointerEvents: 'none',
  });
  overlay.appendChild(bottomPad);

  document.body.appendChild(overlay);

  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    clearFullscreenTimers();
    if (interstitialDismissHandle) {
      void interstitialDismissHandle.remove();
      interstitialDismissHandle = null;
    }
    try {
      overlay.remove();
    } catch {
      /* ignore */
    }
    fullscreenOpen = false;
    resumeGameSafely(pausedKeys);
    if (isNative) {
      void enqueueBannerOp(async () => {
        await clearNativeBanner();
        bannerBusy = false;
        // showBottomBanner checks fullscreenOpen — already false
        void showBottomBanner(true);
      });
    } else if (webBannerEl) {
      webBannerEl.style.visibility = 'visible';
    }
  };

  const showCloseButton = () => {
    countdown.textContent = '';
    if (topBar.querySelector('button')) return;
    const btn = document.createElement('button');
    Object.assign(btn.style, {
      padding: '10px 22px',
      fontSize: '16px',
      fontFamily: 'Arial Black, Arial',
      background: '#f0e6c8',
      color: '#1a2a1a',
      border: 'none',
      borderRadius: '8px',
      cursor: 'pointer',
      touchAction: 'auto',
      pointerEvents: 'auto',
      boxShadow: '0 2px 10px rgba(0,0,0,0.45)',
    });
    btn.type = 'button';
    btn.textContent = '✕  CLOSE';
    const onClose = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      finish();
    };
    btn.addEventListener('click', onClose);
    btn.addEventListener('touchend', onClose, { passive: false });
    // Replace countdown with close on the right
    topBar.removeChild(countdown);
    topBar.appendChild(btn);
  };

  fullscreenSafety = setTimeout(finish, FULLSCREEN_MAX_SEC * 1000);

  let rem = FORCED_VIEW_SEC;
  fullscreenTick = setInterval(() => {
    rem -= 1;
    if (rem <= 0) {
      if (fullscreenTick) {
        clearInterval(fullscreenTick);
        fullscreenTick = null;
      }
      showCloseButton();
    } else {
      countdown.textContent = `Close in ${rem}s`;
    }
  }, 1000);

  // Load real native screen ad without blocking UI
  if (isNative) {
    void (async () => {
      try {
        if (await ensureAdMob()) {
          interstitialDismissHandle = await AdMob.addListener(
            InterstitialAdPluginEvents.Dismissed,
            () => {
              finish();
            },
          );
        }
      } catch {
        /* ignore */
      }
      showScreenAdNative();
    })();
  }
}

/* ─── Public API ───────────────────────────────────────────────────────── */

export async function initBanner(): Promise<void> {
  try {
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
  if (interstitialTimer) return;

  const schedule = () => {
    interstitialTimer = setTimeout(() => {
      try {
        // Never await here — showFullscreenAd is sync + self-contained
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
  if (fullscreenOpen || bannerBusy) return;
  if (isNative) void showBottomBanner(true);
  else webShowBanner();
}
