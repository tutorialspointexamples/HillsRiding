import Phaser from 'phaser';
import { Theme, toneFill, toneText, type PillTone } from './theme';

export interface PillButton {
  container: Phaser.GameObjects.Container;
  label: Phaser.GameObjects.Text;
  setLabel: (text: string) => void;
  setEnabled: (on: boolean) => void;
}

export function addPill(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  opts: {
    tone?: PillTone;
    fontSize?: number;
    minWidth?: number;
    onClick?: () => void;
    enabled?: boolean;
    depth?: number;
    scrollFactor?: number;
  } = {},
): PillButton {
  const tone = opts.tone ?? 'secondary';
  const fontSize = opts.fontSize ?? 16;
  const padX = Math.max(14, Math.round(fontSize * 0.85));
  const padY = Math.max(8, Math.round(fontSize * 0.42));
  const text = scene.add
    .text(0, 0, label, {
      fontFamily: Theme.fontUi,
      fontSize: `${fontSize}px`,
      color: toneText(tone),
    })
    .setOrigin(0.5);
  const w = Math.max(opts.minWidth ?? 0, text.width + padX * 2);
  const h = text.height + padY * 2;
  const bg = scene.add.graphics();
  const paint = (fill: number, alpha = 1) => {
    bg.clear();
    bg.fillStyle(0x000000, tone === 'ghost' ? 0.28 : 0.22);
    bg.fillRoundedRect(-w / 2 + 2, -h / 2 + 3, w, h, h / 2);
    bg.fillStyle(fill, alpha);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    bg.lineStyle(2, 0x122018, tone === 'ghost' ? 0.35 : 0.85);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  };
  paint(toneFill(tone), tone === 'ghost' ? 0.45 : 1);

  const hitH = Math.max(h, 48);
  const hitW = Math.max(w, 72);
  const hitRect = scene.add
    .rectangle(0, 0, hitW, hitH, 0xffffff, 0.001)
    .setInteractive({ useHandCursor: true });

  const container = scene.add.container(x, y, [bg, text, hitRect]);
  container.setSize(hitW, hitH);
  container.setDepth(opts.depth ?? 40);
  if (opts.scrollFactor === 0) {
    bg.setScrollFactor(0);
    text.setScrollFactor(0);
    hitRect.setScrollFactor(0);
    container.setScrollFactor(0);
  }

  let enabled = opts.enabled !== false;
  let lastClickAt = 0;
  const hit = (pointer: Phaser.Input.Pointer) => {
    if (!enabled) return;
    const now = Date.now();
    if (now - lastClickAt < 220) return;
    lastClickAt = now;
    pointer.event?.stopPropagation?.();
    // Non-blocking press pulse so a paused/interrupted tween can never lock the button.
    try {
      scene.tweens.killTweensOf(container);
      container.setScale(0.96);
      scene.tweens.add({
        targets: container,
        scale: 1,
        duration: 90,
      });
    } catch {
      /* ignore */
    }
    opts.onClick?.();
  };
  hitRect.on('pointerdown', hit);

  return {
    container,
    label: text,
    setLabel: (next: string) => {
      text.setText(next);
    },
    setEnabled: (on: boolean) => {
      enabled = on;
      container.setAlpha(on ? 1 : 0.45);
    },
  };
}

export function addChip(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  opts: { fontSize?: number; originX?: number; depth?: number; scrollFactor?: number } = {},
): Phaser.GameObjects.Container {
  const fontSize = opts.fontSize ?? 15;
  const text = scene.add
    .text(0, 0, label, {
      fontFamily: Theme.fontUi,
      fontSize: `${fontSize}px`,
      color: Theme.goldCss,
    })
    .setOrigin(0.5);
  const w = text.width + 22;
  const h = text.height + 12;
  const bg = scene.add.graphics();
  bg.fillStyle(0x000000, 0.45);
  bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  const c = scene.add.container(x, y, [bg, text]);
  c.setSize(w, h);
  c.setDepth(opts.depth ?? 20);
  if (opts.scrollFactor === 0) c.setScrollFactor(0);
  if (opts.originX === 1) c.setPosition(x - w / 2, y);
  return c;
}

export function addPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  fill = Theme.panel,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.28);
  g.fillRoundedRect(x - w / 2 + 4, y - h / 2 + 6, w, h, 18);
  g.fillStyle(fill, 0.92);
  g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 18);
  g.lineStyle(2, 0xf4ead0, 0.18);
  g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 18);
  return g;
}
