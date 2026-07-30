import Phaser from 'phaser';
import { formatCoins, formatDistance } from '../data/economy';

export class HudOverlay {
  private distText: Phaser.GameObjects.Text;
  private coinText: Phaser.GameObjects.Text;
  private fuelBarBg: Phaser.GameObjects.Rectangle;
  private fuelBar: Phaser.GameObjects.Rectangle;
  private fuelLabel: Phaser.GameObjects.Text;
  private pauseBtn: Phaser.GameObjects.Text;
  private tipText: Phaser.GameObjects.Text;
  onPause: (() => void) | null = null;

  constructor(scene: Phaser.Scene) {
    const style = {
      fontFamily: 'Arial Black, Arial',
      fontSize: '22px',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 4,
    };
    this.distText = scene.add
      .text(24, 18, '0 m', style)
      .setScrollFactor(0)
      .setDepth(100);
    this.coinText = scene.add
      .text(24, 48, 'Coins: 0', { ...style, fontSize: '18px', color: '#ffe066' })
      .setScrollFactor(0)
      .setDepth(100);

    this.fuelBarBg = scene.add
      .rectangle(scene.scale.width / 2, 28, 220, 18, 0x222222, 0.7)
      .setScrollFactor(0)
      .setDepth(100)
      .setStrokeStyle(2, 0xffffff, 0.5);
    this.fuelBar = scene.add
      .rectangle(scene.scale.width / 2 - 108, 28, 216, 14, 0x4caf60)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(101);
    this.fuelLabel = scene.add
      .text(scene.scale.width / 2, 28, 'FUEL', {
        fontFamily: 'Arial',
        fontSize: '12px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(102);

    this.pauseBtn = scene.add
      .text(scene.scale.width - 24, 18, 'II', {
        fontFamily: 'Arial Black',
        fontSize: '28px',
        color: '#ffffff',
        backgroundColor: '#00000088',
        padding: { x: 16, y: 8 },
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(130)
      .setInteractive({ useHandCursor: true });
    this.pauseBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.();
      this.onPause?.();
    });

    this.tipText = scene.add
      .text(scene.scale.width / 2, 70, '', {
        fontFamily: 'Arial',
        fontSize: '16px',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(100);
  }

  setTip(text: string): void {
    this.tipText.setText(text);
  }

  update(distance: number, coins: number, fuel: number, fuelMax: number): void {
    this.distText.setText(formatDistance(distance));
    this.coinText.setText(`Coins: ${formatCoins(coins)}`);
    const pct = Phaser.Math.Clamp(fuel / fuelMax, 0, 1);
    this.fuelBar.width = 216 * pct;
    this.fuelBar.setFillStyle(pct > 0.25 ? 0x4caf60 : pct > 0.1 ? 0xf0a000 : 0xe53935);
  }

  destroy(): void {
    this.distText.destroy();
    this.coinText.destroy();
    this.fuelBarBg.destroy();
    this.fuelBar.destroy();
    this.fuelLabel.destroy();
    this.pauseBtn.destroy();
    this.tipText.destroy();
  }
}
