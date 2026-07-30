import Phaser from 'phaser';
import { createGameConfig } from './game/config';
import { loadSave } from './systems/SaveSystem';
import { audioBus } from './audio/AudioBus';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { Capacitor } from '@capacitor/core';
import { initBanner, startInterstitialLoop } from './ads/AdManager';

async function bootstrap(): Promise<void> {
  const save = await loadSave();
  audioBus.setMuted(save.muted, save.musicMuted);

  if (Capacitor.isNativePlatform()) {
    try {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.hide();
      await SplashScreen.hide();
    } catch {
      /* web / unsupported */
    }
  }

  const game = new Phaser.Game(createGameConfig());
  (window as unknown as { __hillsGame: Phaser.Game }).__hillsGame = game;

  // Ads — never block game boot if ads fail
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

  // Only on native Android — avoid breaking desktop/browser clicks
  if (Capacitor.isNativePlatform()) {
    const blockTouch = (e: Event) => {
      e.preventDefault();
    };
    const canvas = game.canvas;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('touchstart', blockTouch, { passive: false });
    canvas.addEventListener('touchmove', blockTouch, { passive: false });
  }

  // Unlock audio on first interaction
  const unlock = () => {
    audioBus.resume();
    audioBus.startMusic();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

void bootstrap();
