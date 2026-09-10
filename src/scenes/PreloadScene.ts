import Phaser from 'phaser';
import { Theme } from '../ui/theme';

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload(): void {
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, Theme.ink).setOrigin(0);
    this.add
      .text(width / 2, height / 2 - 50, 'HILLS RIDING', {
        fontFamily: Theme.fontDisplay,
        fontSize: '42px',
        color: Theme.creamCss,
      })
      .setOrigin(0.5);
    const track = this.add.graphics();
    track.fillStyle(0x000000, 0.45);
    track.fillRoundedRect(width / 2 - 160, height / 2 - 12, 320, 24, 12);
    const bar = this.add
      .rectangle(width / 2 - 156, height / 2, 4, 16, Theme.grass)
      .setOrigin(0, 0.5);
    this.load.on('progress', (v: number) => {
      bar.width = Math.max(4, 308 * v);
    });

    this.makePixel();
    this.makeCoin();
    this.makeFuel();
  }

  create(): void {
    this.scene.start('Title');
  }

  private makePixel(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 0, 4, 4);
    g.generateTexture('pixel', 4, 4);
    g.destroy();
  }

  private makeCoin(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x000000, 0.25);
    g.fillCircle(17, 18, 14);
    g.fillStyle(0xffd24a, 1);
    g.fillCircle(16, 16, 14);
    g.fillStyle(0xfff1a0, 1);
    g.fillCircle(13, 13, 5);
    g.lineStyle(3, 0xc49212, 1);
    g.strokeCircle(16, 16, 12);
    g.lineStyle(2, 0xc49212, 1);
    g.strokeCircle(16, 16, 6);
    g.generateTexture('coin', 34, 34);
    g.destroy();
  }

  private makeFuel(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x000000, 0.2);
    g.fillRoundedRect(6, 6, 24, 30, 4);
    g.fillStyle(0xe53935, 1);
    g.fillRoundedRect(4, 4, 24, 30, 4);
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(8, 8, 16, 8, 2);
    g.fillStyle(0xb71c1c, 1);
    g.fillRect(20, 1, 6, 8);
    g.fillStyle(0x90caf9, 1);
    g.fillRect(22, 0, 8, 3);
    g.generateTexture('fuel', 34, 36);
    g.destroy();
  }
}
