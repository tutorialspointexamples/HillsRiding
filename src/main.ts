import Phaser from 'phaser';
import { createGameConfig } from './game/config';
import { loadSave } from './systems/SaveSystem';
import { audioBus } from './audio/AudioBus';
import { SplashScreen } from '@capacitor/splash-screen';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import {
  initBanner,
  purgeTopOverlays,
  setAdsForeground,
  startInterstitialLoop,
} from './ads/AdManager';
import {
  applyNativeInsets,
  applyPlayfieldChrome,
  applySafeAreaCss,
  measurePlayfield,
  syncOrientationOverlay,
} from './ui/layout';

function hideHostTitleBar(): void {
  document.title = '';
  document.querySelector('title')?.remove();
  document.documentElement.style.background = '#1a3a2a';
  document.body.style.background = '#1a3a2a';
  document.body.style.marginTop = '0';
  document.body.style.paddingTop = '0';
}

async function hideBrowserChrome(): Promise<void> {
  hideHostTitleBar();
  const root = document.documentElement;
  if (document.fullscreenElement || !root.requestFullscreen) return;
  try {
    await root.requestFullscreen();
  } catch {
    /* needs a tap in some browsers */
  }
}

async function bootstrap(): Promise<void> {
  hideHostTitleBar();
  applySafeAreaCss();
  syncOrientationOverlay();
  purgeTopOverlays();

  const save = await loadSave();
  audioBus.setMuted(save.muted, save.musicMuted);

  if (Capacitor.isNativePlatform()) {
    try {
      // System bars are handled in MainActivity (EdgeToEdge + immersive).
      await SplashScreen.hide();
    } catch {
      /* web / unsupported */
    }
  }

  const game = new Phaser.Game(createGameConfig());
  (window as unknown as { __hillsGame: Phaser.Game }).__hillsGame = game;

  const applyMemoryHint = (level: string) => {
    try {
      if (level === 'background' || level === 'hidden' || level === 'critical') {
        game.pause();
        audioBus.stopEngine();
        audioBus.stopMusic();
        void setAdsForeground(false);
      } else if (level === 'foreground') {
        game.resume();
        void setAdsForeground(true);
      }
    } catch (e) {
      console.warn('[Memory]', e);
    }
  };
  (window as unknown as { __hillsTrimMemory?: (level: string) => void }).__hillsTrimMemory =
    applyMemoryHint;

  document.addEventListener('visibilitychange', () => {
    applyMemoryHint(document.hidden ? 'hidden' : 'foreground');
  });

  if (Capacitor.isNativePlatform()) {
    void App.addListener('appStateChange', ({ isActive }) => {
      applyMemoryHint(isActive ? 'foreground' : 'background');
    });
  }

  // Single viewport sync path. Resize, orientation and native inset callbacks all
  // funnel through here so they cannot fight over the canvas size.
  let syncQueued = false;
  const syncViewport = () => {
    syncQueued = false;
    applySafeAreaCss();
    applyPlayfieldChrome();
    syncOrientationOverlay();
    purgeTopOverlays();
    const size = measurePlayfield();
    const changed =
      Math.abs(game.scale.width - size.width) > 8 ||
      Math.abs(game.scale.height - size.height) > 8;
    if (changed) {
      game.scale.setGameSize(size.width, size.height);
      if (!game.scene.isActive('Race')) {
        for (const s of game.scene.getScenes(true)) {
          s.scene.restart();
        }
      }
    } else {
      game.scale.refresh();
    }
    const canvas = game.canvas;
    if (canvas) {
      canvas.style.maxWidth = 'none';
      canvas.style.maxHeight = 'none';
    }
  };
  const requestViewportSync = () => {
    if (syncQueued) return;
    syncQueued = true;
    window.requestAnimationFrame(syncViewport);
  };
  requestViewportSync();
  window.addEventListener('resize', requestViewportSync);
  window.addEventListener('orientationchange', () => {
    window.setTimeout(requestViewportSync, 180);
  });
  window.visualViewport?.addEventListener('resize', requestViewportSync);

  let lastInsets = '';
  const hillsWindow = window as unknown as {
    __hillsApplyInsets?: (l: number, t: number, r: number, b: number) => void;
  };
  hillsWindow.__hillsApplyInsets = (l, t, r, b) => {
    const key = `${l},${t},${r},${b}`;
    if (key === lastInsets) return;
    lastInsets = key;
    applyNativeInsets(l, t, r, b);
    requestViewportSync();
  };

  try {
    void initBanner()
      .catch((e) => console.warn('[Ads] init', e))
      .finally(() => {
        try {
          startInterstitialLoop();
        } catch (e) {
          console.warn('[Ads] loop', e);
        }
      });
  } catch (e) {
    console.warn('[Ads] bootstrap', e);
  }

  if (Capacitor.isNativePlatform()) {
    const blockTouch = (e: Event) => {
      e.preventDefault();
    };
    const canvas = game.canvas;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('touchstart', blockTouch, { passive: false });
    canvas.addEventListener('touchmove', blockTouch, { passive: false });
  }

  const unlock = () => {
    audioBus.resume();
    void hideBrowserChrome();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

void bootstrap();
