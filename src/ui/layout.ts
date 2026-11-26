import type Phaser from 'phaser';

/**
 * Screen-pixel height reserved for the footer ad (AdMob adaptive / web banner).
 * Game UI converts this into canvas units so buttons sit fully above the ad.
 */
export const BANNER_CLEARANCE_PX = 100;

/** Design reference (16:9). */
export const DESIGN_WIDTH = 1280;
export const DESIGN_HEIGHT = 720;

export interface UiLayout {
  width: number;
  height: number;
  /** Scale vs 720p design (fonts / paddings). */
  s: number;
  /** Compact phone landscape (short height). */
  compact: boolean;
  /** Large tablet-ish canvas. */
  tablet: boolean;
  pad: number;
  /** Game-pixel insets. Interactive UI must stay inside these. */
  bottomSafe: number;
  topSafe: number;
  leftSafe: number;
  rightSafe: number;
  contentLeft: number;
  contentTop: number;
  contentRight: number;
  contentBottom: number;
  contentWidth: number;
  contentHeight: number;
  /** Min comfortable touch target in game pixels. */
  touchMin: number;
  font: (designPx: number) => number;
}

function cssPx(name: string): number {
  if (typeof getComputedStyle === 'undefined' || typeof document === 'undefined') {
    return 0;
  }
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : 0;
}

export function getSystemInsetsScreen(): {
  top: number;
  right: number;
  bottom: number;
  left: number;
} {
  const top = Math.max(cssPx('--sys-top'), cssPx('--safe-top'), cssPx('--sat'));
  const right = Math.max(cssPx('--sys-right'), cssPx('--safe-right'), cssPx('--sar'));
  const bottom = Math.max(cssPx('--sys-bottom'), cssPx('--safe-bottom'), cssPx('--sab'));
  const left = Math.max(cssPx('--sys-left'), cssPx('--safe-left'), cssPx('--sal'));

  // Only real safe-area / native insets. Fake padding letterboxed the canvas
  // and pushed taps off the HUD buttons.
  return {
    top: Math.max(0, top),
    right: Math.max(0, right),
    bottom: Math.max(0, bottom),
    left: Math.max(0, left),
  };
}

/** Real AdMob banner height in CSS px, reported by the plugin. */
let nativeBannerPx = 0;

/** AdMob reports its adaptive height; reserving a guess wasted playfield. */
export function setNativeBannerHeight(px: number): void {
  const next = Number.isFinite(px) ? Math.round(Math.min(160, Math.max(0, px))) : 0;
  if (next === nativeBannerPx) return;
  nativeBannerPx = next;
  applyPlayfieldChrome();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('resize'));
  }
}

export function getBannerHeightScreen(): number {
  if (typeof document !== 'undefined') {
    const el = document.getElementById('hr-web-banner');
    if (el && getComputedStyle(el).display !== 'none') {
      const h = el.getBoundingClientRect().height;
      if (h > 20) return Math.min(160, h);
    }
  }
  // Only reserve space when a real native AdMob banner has reported a height.
  // Never reserve a static placeholder strip when no ad is loaded.
  return nativeBannerPx > 0 ? nativeBannerPx : 0;
}

/** Playfield box in CSS pixels: full window minus only the footer ad strip. */
export function measurePlayfield(): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: DESIGN_WIDTH, height: DESIGN_HEIGHT };
  }
  const banner = getBannerHeightScreen();
  const w = Math.floor(window.innerWidth || DESIGN_WIDTH);
  const h = Math.floor((window.innerHeight || DESIGN_HEIGHT) - banner);
  return {
    width: Math.max(480, w),
    height: Math.max(270, h),
  };
}

export function resolveGameSize(): { width: number; height: number } {
  return measurePlayfield();
}

export function getUiLayout(scene: Phaser.Scene): UiLayout {
  const width = scene.scale.width;
  const height = scene.scale.height;
  const s = height / DESIGN_HEIGHT;
  const compact = height < 680 || width / height > 1.9;
  const tablet = width >= 1200 && height >= 800;
  const pad = Math.max(12, Math.round(width * (compact ? 0.016 : 0.02)));

  // The canvas is full-bleed to the top and side edges, so interactive UI has to
  // dodge the cutout / gesture areas itself instead of the canvas shrinking.
  const play = measurePlayfield();
  const sys = getSystemInsetsScreen();
  const sx = width / Math.max(1, play.width);
  const sy = height / Math.max(1, play.height);
  const leftSafe = Math.max(pad, Math.round(sys.left * sx) + pad * 0.5);
  const rightSafe = Math.max(pad, Math.round(sys.right * sx) + pad * 0.5);
  const topSafe = Math.max(10, pad, Math.round(sys.top * sy) + pad * 0.5);
  const bottomSafe = Math.max(16, pad);

  const contentLeft = leftSafe;
  const contentTop = topSafe;
  const contentRight = width - rightSafe;
  const contentBottom = height - bottomSafe;
  const touchMin = compact ? 48 : tablet ? 68 : 58;

  return {
    width,
    height,
    s,
    compact,
    tablet,
    pad,
    bottomSafe,
    topSafe,
    leftSafe,
    rightSafe,
    contentLeft,
    contentTop,
    contentRight,
    contentBottom,
    contentWidth: Math.max(120, contentRight - contentLeft),
    contentHeight: Math.max(80, contentBottom - contentTop),
    touchMin,
    font: (designPx: number) =>
      Math.round(Math.max(11, designPx * Math.min(1.1, Math.max(0.72, s)))),
  };
}

/** Pedal geometry shared by visuals + hit-testing. */
export function getPedalLayout(scene: Phaser.Scene): {
  pad: number;
  bottom: number;
  btnR: number;
  jumpR: number;
  nitroR: number;
  brakeX: number;
  brakeY: number;
  gasX: number;
  gasY: number;
  jumpX: number;
  jumpY: number;
  nitroX: number;
  nitroY: number;
  hintY: number;
} {
  const ui = getUiLayout(scene);
  const { height: h, compact, tablet } = ui;
  const maxR = Math.min(
    tablet ? 92 : compact ? 64 : 80,
    (ui.contentHeight - 48) * 0.34,
    ui.contentWidth * 0.12,
  );
  const btnR = Math.max(48, maxR);
  const jumpR = Math.max(40, Math.min(btnR * 0.78, h * 0.12));
  const nitroR = Math.max(36, Math.min(btnR * 0.72, h * 0.11));
  const bottom = ui.bottomSafe;
  const side = Math.max(ui.leftSafe, ui.pad);
  const sideR = Math.max(ui.rightSafe, ui.pad);
  const brakeX = side + btnR;
  const brakeY = h - bottom - btnR;
  return {
    pad: side,
    bottom,
    btnR,
    jumpR,
    nitroR,
    brakeX,
    brakeY,
    gasX: ui.width - sideR - btnR,
    gasY: h - bottom - btnR,
    // Keep JUMP clear of the GAS circle (was 2.35 — gas hit stole most taps).
    jumpX: ui.width - sideR - btnR * 3.15,
    jumpY: h - bottom - jumpR - Math.max(14, btnR * 0.35),
    // Compact NITRO button above BRAKE on the left — clamped inside viewport.
    nitroX: brakeX,
    nitroY: Math.max(ui.topSafe + 90, brakeY - btnR - nitroR - 12),
    hintY: h - bottom - 4,
  };
}

/** Push safe-area CSS variables for layout math + HTML overlays. */
export function applySafeAreaCss(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;' +
    'padding-top:env(safe-area-inset-top);' +
    'padding-bottom:env(safe-area-inset-bottom);' +
    'padding-left:env(safe-area-inset-left);' +
    'padding-right:env(safe-area-inset-right);';
  document.body.appendChild(probe);
  const ps = getComputedStyle(probe);
  root.style.setProperty('--sat', ps.paddingTop || '0px');
  root.style.setProperty('--sab', ps.paddingBottom || '0px');
  root.style.setProperty('--sal', ps.paddingLeft || '0px');
  root.style.setProperty('--sar', ps.paddingRight || '0px');
  if (!cssPx('--safe-top')) root.style.setProperty('--safe-top', ps.paddingTop || '0px');
  if (!cssPx('--safe-bottom')) root.style.setProperty('--safe-bottom', ps.paddingBottom || '0px');
  if (!cssPx('--safe-left')) root.style.setProperty('--safe-left', ps.paddingLeft || '0px');
  if (!cssPx('--safe-right')) root.style.setProperty('--safe-right', ps.paddingRight || '0px');
  probe.remove();
  applyPlayfieldChrome();
}

/**
 * Pin the game surface to the very top of the window and reserve nothing but
 * the footer ad strip. Any other reserved space shows up as a bar over the game.
 */
export function applyPlayfieldChrome(): void {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('game-container');
  if (!el) return;
  const banner = getBannerHeightScreen();
  const root = document.documentElement;
  root.style.setProperty('--banner-h', `${banner}px`);
  const w = Math.floor(window.innerWidth);
  const h = Math.max(240, Math.floor(window.innerHeight - banner));
  el.style.position = 'fixed';
  el.style.top = '0px';
  el.style.left = '0px';
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  el.style.margin = '0';
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;
}

/** Native (or JS) window insets in CSS pixels. */
export function applyNativeInsets(
  left: number,
  top: number,
  right: number,
  bottom: number,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--sys-left', `${Math.max(0, left)}px`);
  root.style.setProperty('--sys-top', `${Math.max(0, top)}px`);
  root.style.setProperty('--sys-right', `${Math.max(0, right)}px`);
  root.style.setProperty('--sys-bottom', `${Math.max(0, bottom)}px`);
  applyPlayfieldChrome();
}

/** Show / hide “rotate to landscape” for portrait phones (web). */
export function syncOrientationOverlay(): void {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('orient-overlay');
  const portrait = window.innerHeight > window.innerWidth * 1.05;
  if (!portrait) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.id = 'orient-overlay';
    el.innerHTML =
      '<div class="orient-card"><div class="orient-icon">↻</div>' +
      '<p>Rotate your device</p><span>Hills Riding plays in landscape</span></div>';
    document.body.appendChild(el);
  }
}
