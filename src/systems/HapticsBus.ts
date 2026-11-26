import { audioBus } from '../audio/AudioBus';

/** Safe vibration helper (web Vibration API + Capacitor WebView). */
function pulse(pattern: number | number[]): void {
  if (audioBus.isMuted()) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    /* ignore unsupported environments */
  }
}

export const hapticsBus = {
  tap(): void {
    pulse(14);
  },
  medium(): void {
    pulse(28);
  },
  heavy(): void {
    pulse([35, 25, 45]);
  },
  success(): void {
    pulse([18, 30, 26]);
  },
};
