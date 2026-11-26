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
    this.makeNitroPickup();
    this.makeMagnetPickup();
    this.makeShieldPickup();
    this.makeCrates();
    this.makeBoostPad();
    this.makeRamp();
    this.makeBestFlag();
    this.makePhase3Props();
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

  private makeNitroPickup(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    // Glowing cyan/orange NOS bottle
    g.fillStyle(0x00e5ff, 0.28);
    g.fillCircle(18, 20, 17);
    g.fillStyle(0x0288d1, 1);
    g.fillRoundedRect(10, 9, 16, 24, 6);
    g.fillStyle(0x00e5ff, 1);
    g.fillRoundedRect(12, 12, 6, 18, 3);
    g.fillStyle(0xff9800, 1);
    g.fillRect(10, 18, 16, 6);
    g.fillStyle(0xeceff1, 1);
    g.fillRoundedRect(14, 3, 8, 7, 2);
    g.fillStyle(0xff5722, 1);
    g.fillRect(15, 1, 6, 3);
    g.generateTexture('nitro', 36, 38);
    g.destroy();
  }

  private makeMagnetPickup(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xff4081, 0.25);
    g.fillCircle(18, 18, 17);
    // Horseshoe magnet
    g.lineStyle(6, 0xe53935, 1);
    g.beginPath();
    g.arc(18, 18, 9, Math.PI, 0, false);
    g.strokePath();
    g.fillStyle(0xe53935, 1);
    g.fillRect(6, 18, 6, 9);
    g.fillRect(24, 18, 6, 9);
    g.fillStyle(0xeceff1, 1);
    g.fillRect(6, 25, 6, 5);
    g.fillRect(24, 25, 6, 5);
    g.generateTexture('magnet', 36, 36);
    g.destroy();
  }

  private makeShieldPickup(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    const pts = [
      new Phaser.Math.Vector2(18, 4),
      new Phaser.Math.Vector2(30, 9),
      new Phaser.Math.Vector2(28, 22),
      new Phaser.Math.Vector2(18, 32),
      new Phaser.Math.Vector2(8, 22),
      new Phaser.Math.Vector2(6, 9),
    ];
    g.fillStyle(0x4fc3f7, 0.26);
    g.fillCircle(18, 18, 17);
    g.fillStyle(0x1e88e5, 1);
    g.fillPoints(pts, true);
    g.lineStyle(2.5, 0xb3e5fc, 1);
    g.strokePoints(pts, true);
    g.fillStyle(0xffffff, 0.7);
    g.fillTriangle(18, 9, 24, 12, 18, 25);
    g.generateTexture('shield', 36, 36);
    g.destroy();
  }

  private makeCrates(): void {
    // Wooden crate
    const w = this.make.graphics({ x: 0, y: 0 });
    w.fillStyle(0x8d5524, 1);
    w.fillRoundedRect(2, 2, 32, 32, 4);
    w.lineStyle(3, 0x5d3614, 1);
    w.strokeRoundedRect(2, 2, 32, 32, 4);
    w.lineStyle(3, 0xb67b42, 1);
    w.strokeRect(7, 7, 22, 22);
    w.lineStyle(3, 0x6d421a, 1);
    w.lineBetween(7, 7, 29, 29);
    w.lineBetween(29, 7, 7, 29);
    w.generateTexture('crate_wood', 36, 36);
    w.destroy();

    // Gold bonus crate
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xffb300, 1);
    g.fillRoundedRect(2, 2, 34, 34, 5);
    g.lineStyle(3, 0x7a4f01, 1);
    g.strokeRoundedRect(2, 2, 34, 34, 5);
    g.fillStyle(0xffe082, 0.9);
    g.fillRect(8, 8, 22, 22);
    g.lineStyle(3, 0xc49000, 1);
    g.lineBetween(8, 8, 30, 30);
    g.lineBetween(30, 8, 8, 30);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(19, 19, 4);
    g.generateTexture('crate_gold', 38, 38);
    g.destroy();
  }

  private makeBoostPad(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x1a237e, 0.92);
    g.fillRoundedRect(0, 6, 92, 16, 5);
    g.lineStyle(2, 0x00e5ff, 0.95);
    g.strokeRoundedRect(1, 7, 90, 14, 5);
    // 3 glowing chevrons
    for (let i = 0; i < 3; i++) {
      const ox = 16 + i * 26;
      g.fillStyle(i === 2 ? 0xffeb3b : 0x00e5ff, 1);
      g.fillPoints(
        [
          new Phaser.Math.Vector2(ox, 9),
          new Phaser.Math.Vector2(ox + 10, 9),
          new Phaser.Math.Vector2(ox + 18, 14),
          new Phaser.Math.Vector2(ox + 10, 19),
          new Phaser.Math.Vector2(ox, 19),
          new Phaser.Math.Vector2(ox + 8, 14),
        ],
        true,
      );
    }
    g.generateTexture('boost_pad', 92, 24);
    g.destroy();
  }

  private makeRamp(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x5d4037, 1);
    g.fillTriangle(0, 44, 96, 44, 96, 6);
    g.lineStyle(4, 0xff9800, 1);
    g.lineBetween(2, 42, 95, 7);
    g.lineStyle(2, 0x3e2723, 1);
    g.lineBetween(32, 44, 32, 31);
    g.lineBetween(64, 44, 64, 19);
    g.fillStyle(0xffeb3b, 1);
    g.fillTriangle(72, 22, 86, 16, 86, 26);
    g.generateTexture('ramp', 98, 46);
    g.destroy();
  }

  private makeBestFlag(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    // Pole
    g.fillStyle(0xeceff1, 1);
    g.fillRect(6, 4, 5, 76);
    g.fillStyle(0xffd54f, 1);
    g.fillCircle(8.5, 4, 4);
    // Checkered pennant
    g.fillStyle(0x111111, 1);
    g.fillRect(11, 6, 34, 24);
    g.fillStyle(0xffffff, 1);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        if ((r + c) % 2 === 0) {
          g.fillRect(11 + c * 8.5, 6 + r * 8, 8.5, 8);
        }
      }
    }
    g.lineStyle(2, 0xffd54f, 1);
    g.strokeRect(11, 6, 34, 24);
    g.generateTexture('best_flag', 48, 82);
    g.destroy();
  }

  private makePhase3Props(): void {
    // Aerial Stunt Ring
    const ring = this.make.graphics({ x: 0, y: 0 });
    ring.lineStyle(7, 0xffd54f, 0.95);
    ring.strokeEllipse(32, 46, 36, 76);
    ring.lineStyle(3, 0x00e5ff, 0.9);
    ring.strokeEllipse(32, 46, 26, 64);
    ring.generateTexture('stunt_ring', 64, 92);
    ring.destroy();

    // Mud pit
    const mud = this.make.graphics({ x: 0, y: 0 });
    mud.fillStyle(0x4e342e, 0.95);
    mud.fillRoundedRect(2, 6, 92, 16, 8);
    mud.fillStyle(0x3e2723, 1);
    mud.fillEllipse(24, 14, 24, 8);
    mud.fillEllipse(66, 13, 28, 9);
    mud.generateTexture('hazard_mud', 96, 24);
    mud.destroy();

    // Ice slick
    const ice = this.make.graphics({ x: 0, y: 0 });
    ice.fillStyle(0x80deea, 0.85);
    ice.fillRoundedRect(2, 6, 92, 14, 7);
    ice.lineStyle(2, 0xffffff, 0.9);
    ice.lineBetween(16, 11, 38, 11);
    ice.lineBetween(52, 14, 80, 14);
    ice.generateTexture('hazard_ice', 96, 22);
    ice.destroy();

    // Lava geyser
    const lava = this.make.graphics({ x: 0, y: 0 });
    lava.fillStyle(0x3e2723, 1);
    lava.fillRoundedRect(10, 26, 44, 16, 6);
    lava.fillStyle(0xff3d00, 0.9);
    lava.fillTriangle(16, 28, 32, 2, 48, 28);
    lava.fillStyle(0xffd54f, 0.95);
    lava.fillTriangle(23, 28, 32, 10, 41, 28);
    lava.generateTexture('hazard_lava', 64, 44);
    lava.destroy();

    // Breakable Boulder
    const rock = this.make.graphics({ x: 0, y: 0 });
    rock.fillStyle(0x607d8b, 1);
    rock.fillCircle(22, 22, 19);
    rock.fillStyle(0x78909c, 1);
    rock.fillCircle(17, 16, 10);
    rock.lineStyle(2.5, 0x37474f, 1);
    rock.strokeCircle(22, 22, 18);
    rock.lineBetween(14, 12, 26, 24);
    rock.lineBetween(26, 16, 16, 30);
    rock.generateTexture('hazard_boulder', 44, 44);
    rock.destroy();

    // Cup Finish Gantry
    const fin = this.make.graphics({ x: 0, y: 0 });
    fin.fillStyle(0xeceff1, 1);
    fin.fillRect(4, 14, 8, 126);
    fin.fillRect(60, 14, 8, 126);
    fin.fillStyle(0x111111, 1);
    fin.fillRect(0, 0, 72, 24);
    fin.fillStyle(0xffffff, 1);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 6; c++) {
        if ((r + c) % 2 === 0) fin.fillRect(c * 12, r * 12, 12, 12);
      }
    }
    fin.lineStyle(2, 0xffd54f, 1);
    fin.strokeRect(0, 0, 72, 24);
    fin.generateTexture('finish_gantry', 72, 140);
    fin.destroy();
  }
}
