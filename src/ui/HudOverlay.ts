import Phaser from 'phaser';
import { formatCoins, formatDistance } from '../data/economy';
import { getUiLayout } from './layout';
import { Theme } from './theme';

/** Right-hand DOM control column. Pedals must ignore this box. */
export const HUD_COLUMN_W = 120;
export const HUD_COLUMN_H = 200;

export class HudOverlay {
  private statusBg: Phaser.GameObjects.Graphics;
  private distText: Phaser.GameObjects.Text;
  private coinText: Phaser.GameObjects.Text;
  private fuelBarBg: Phaser.GameObjects.Graphics;
  private fuelBar: Phaser.GameObjects.Rectangle;
  private pauseBtn: Phaser.GameObjects.Container;
  private quitBtn: Phaser.GameObjects.Container;
  private soundBtn: Phaser.GameObjects.Text;
  private soundRoot: Phaser.GameObjects.Container;
  private tipText: Phaser.GameObjects.Text;
  private fuelBarWidth: number;
  private fuelX: number;
  private fuelY: number;
  onPause: (() => void) | null = null;
  onQuit: (() => void) | null = null;
  onMute: (() => void) | null = null;

  constructor(private scene: Phaser.Scene) {
    const ui = getUiLayout(scene);
    const { font, compact, pad } = ui;
    const top = ui.topSafe + 6;
    const left = Math.max(ui.leftSafe, pad);
    const right = ui.width - Math.max(ui.rightSafe, pad);

    const chipH = compact ? 30 : 34;
    const chipW = compact ? 196 : 220;
    this.statusBg = scene.add.graphics().setScrollFactor(0).setDepth(100);
    this.statusBg.fillStyle(0x000000, 0.55);
    this.statusBg.fillRoundedRect(left, top, chipW, chipH, 14);

    const midY = top + chipH / 2;
    this.distText = scene.add
      .text(left + 12, midY, '0 m', {
        fontFamily: Theme.fontUi,
        fontSize: `${font(compact ? 15 : 18)}px`,
        color: '#ffffff',
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(101);
    this.coinText = scene.add
      .text(left + chipW - 12, midY, '0', {
        fontFamily: Theme.fontUi,
        fontSize: `${font(compact ? 14 : 16)}px`,
        color: Theme.goldCss,
      })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(101);

    // Pause / quit / mute are DOM buttons (see raceChrome). Keep dummy
    // objects so destroy() stays safe if a caller still holds them.
    this.pauseBtn = scene.add.container(0, 0).setScrollFactor(0);
    this.quitBtn = scene.add.container(0, 0).setScrollFactor(0);
    this.soundBtn = scene.add.text(0, 0, '').setVisible(false);
    this.soundRoot = scene.add.container(0, 0).setScrollFactor(0);
    void right;

    const colLeft = right - HUD_COLUMN_W;
    const fuelLeft = left + chipW + 16;
    const fuelRight = colLeft - 12;
    this.fuelBarWidth = Math.max(72, Math.min(compact ? 140 : 180, fuelRight - fuelLeft));
    this.fuelX = fuelLeft + this.fuelBarWidth / 2;
    this.fuelY = midY;
    this.fuelBarBg = scene.add.graphics().setScrollFactor(0).setDepth(100);
    this.paintFuelTrack();
    this.fuelBar = scene.add
      .rectangle(
        this.fuelX - this.fuelBarWidth / 2 + 3,
        this.fuelY,
        this.fuelBarWidth - 6,
        12,
        Theme.grass,
      )
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(101);

    this.tipText = scene.add
      .text(left + 8, top + chipH + 6, '', {
        fontFamily: Theme.fontBody,
        fontSize: `${font(13)}px`,
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 3,
        wordWrap: { width: chipW + 40 },
      })
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(100);
  }

  private paintFuelTrack(): void {
    const w = this.fuelBarWidth;
    const h = 16;
    this.fuelBarBg.clear();
    this.fuelBarBg.fillStyle(0x000000, 0.55);
    this.fuelBarBg.fillRoundedRect(
      this.fuelX - w / 2,
      this.fuelY - h / 2,
      w,
      h,
      8,
    );
    this.fuelBarBg.lineStyle(2, 0xffffff, 0.3);
    this.fuelBarBg.strokeRoundedRect(
      this.fuelX - w / 2,
      this.fuelY - h / 2,
      w,
      h,
      8,
    );
  }

  setSoundLabel(muted: boolean): void {
    this.soundBtn.setText(muted ? '✕' : '♪');
  }

  setTip(text: string): void {
    this.tipText.setText(text);
  }

  update(distance: number, coins: number, fuel: number, fuelMax: number): void {
    this.distText.setText(formatDistance(distance));
    this.coinText.setText(formatCoins(coins));
    const pct = Phaser.Math.Clamp(fuel / fuelMax, 0, 1);
    this.fuelBar.width = (this.fuelBarWidth - 6) * pct;
    this.fuelBar.setFillStyle(
      pct > 0.25 ? Theme.grass : pct > 0.1 ? Theme.gold : Theme.danger,
    );
  }

  destroy(): void {
    this.statusBg.destroy();
    this.distText.destroy();
    this.coinText.destroy();
    this.fuelBarBg.destroy();
    this.fuelBar.destroy();
    this.pauseBtn.destroy(true);
    this.quitBtn.destroy(true);
    this.soundRoot.destroy(true);
    this.tipText.destroy();
  }
}
