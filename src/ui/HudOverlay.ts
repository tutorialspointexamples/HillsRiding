import Phaser from 'phaser';
import { formatCoins, formatDistance } from '../data/economy';
import { getUiLayout } from './layout';
import { Theme } from './theme';

/** Right-hand DOM control bar (horizontal SOUND / PAUSE / QUIT). Pedals ignore this box. */
export const HUD_COLUMN_W = 216;
export const HUD_COLUMN_H = 62;

export interface RivalProgressSample {
  name: string;
  color: number;
  x: number;
  progress: number;
}

export class HudOverlay {
  private statusBg: Phaser.GameObjects.Graphics;
  private distText: Phaser.GameObjects.Text;
  private coinText: Phaser.GameObjects.Text;
  private fuelBarBg: Phaser.GameObjects.Graphics;
  private fuelBar: Phaser.GameObjects.Rectangle;
  private nitroBarBg: Phaser.GameObjects.Graphics;
  private nitroBar: Phaser.GameObjects.Rectangle;
  private buffText: Phaser.GameObjects.Text;
  private comboText: Phaser.GameObjects.Text;
  private cupPosBg: Phaser.GameObjects.Graphics;
  private cupPosText: Phaser.GameObjects.Text;
  private raceTrackGfx: Phaser.GameObjects.Graphics;
  private rivalEdgeTags: Phaser.GameObjects.Text[] = [];
  private milestoneText: Phaser.GameObjects.Text;
  private pauseBtn: Phaser.GameObjects.Container;
  private quitBtn: Phaser.GameObjects.Container;
  private soundBtn: Phaser.GameObjects.Text;
  private soundRoot: Phaser.GameObjects.Container;
  private tipText: Phaser.GameObjects.Text;

  private fuelBarWidth: number;
  private fuelX: number;
  private fuelY: number;
  private nitroY: number;
  private raceZoneLeft: number;
  private raceZoneWidth: number;
  private raceZoneTop: number;
  private edgeTopY: number;
  private leftSafeX: number;
  private rightSafeX: number;
  private lastComboShown = 1;
  private lastPopupAt = 0;
  private popupSlot = 0;

  onPause: (() => void) | null = null;
  onQuit: (() => void) | null = null;
  onMute: (() => void) | null = null;

  constructor(private scene: Phaser.Scene) {
    const ui = getUiLayout(scene);
    const { font, compact, pad } = ui;
    const top = Math.max(10, ui.topSafe + 6);
    const left = Math.max(12, ui.leftSafe, pad);
    const right = ui.width - Math.max(12, ui.rightSafe, pad);
    this.leftSafeX = left;
    this.rightSafeX = right;

    // Reserve strict top-right zone for DOM SOUND / PAUSE / QUIT bar
    const colLeft = Math.max(left + 320, right - HUD_COLUMN_W - 8);
    const avail = Math.max(280, colLeft - left);

    // Zone 1 (Left): Distance & Coins chip
    const chipH = compact ? 28 : 32;
    const chipW = compact
      ? Math.min(156, Math.round(avail * 0.31))
      : Math.min(194, Math.round(avail * 0.29));
    this.statusBg = scene.add.graphics().setScrollFactor(0).setDepth(100);
    this.statusBg.fillStyle(0x000000, 0.58);
    this.statusBg.fillRoundedRect(left, top, chipW, chipH, 13);

    const midY = top + chipH / 2;
    this.distText = scene.add
      .text(left + 10, midY, '0 m', {
        fontFamily: Theme.fontUi,
        fontSize: `${font(compact ? 14 : 17)}px`,
        color: '#ffffff',
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(101);
    this.coinText = scene.add
      .text(left + chipW - 10, midY, '0', {
        fontFamily: Theme.fontUi,
        fontSize: `${font(compact ? 13 : 15)}px`,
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

    // Zone 2 (Center-Left): Fuel + Nitro bars — strictly capped left of Zone 3
    const fuelLeft = left + chipW + 10;
    const remaining = Math.max(150, colLeft - fuelLeft);
    this.fuelBarWidth = Math.max(
      76,
      Math.min(compact ? 116 : 152, Math.round(remaining * 0.42)),
    );
    this.fuelX = fuelLeft + this.fuelBarWidth / 2;
    this.fuelY = midY - 4;
    this.nitroY = this.fuelY + 14;
    this.fuelBarBg = scene.add.graphics().setScrollFactor(0).setDepth(100);
    this.paintFuelTrack();
    this.fuelBar = scene.add
      .rectangle(
        this.fuelX - this.fuelBarWidth / 2 + 3,
        this.fuelY,
        this.fuelBarWidth - 6,
        9,
        Theme.grass,
      )
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(101);

    this.nitroBarBg = scene.add.graphics().setScrollFactor(0).setDepth(100);
    this.paintNitroTrack();
    this.nitroBar = scene.add
      .rectangle(
        this.fuelX - this.fuelBarWidth / 2 + 3,
        this.nitroY,
        (this.fuelBarWidth - 6) * 0.4,
        6,
        0x00e5ff,
      )
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(101);

    this.buffText = scene.add
      .text(this.fuelX - this.fuelBarWidth / 2, this.nitroY + 9, '', {
        fontFamily: Theme.fontUi,
        fontSize: `${font(10)}px`,
        color: '#80deea',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(102);

    // Zone 3 (Center-Right): Cup / Boss / Daily status pill + mini Race Progress Track Bar
    this.raceZoneLeft = fuelLeft + this.fuelBarWidth + 12;
    this.raceZoneWidth = Math.max(108, colLeft - this.raceZoneLeft);
    this.raceZoneTop = top;
    const raceCx = this.raceZoneLeft + this.raceZoneWidth / 2;

    this.cupPosBg = scene.add.graphics().setScrollFactor(0).setDepth(100);
    this.cupPosText = scene.add
      .text(raceCx, top + 3, '', {
        fontFamily: Theme.fontDisplay,
        fontSize: `${font(compact ? 12 : 14)}px`,
        color: '#80deea',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(105)
      .setVisible(false);

    this.raceTrackGfx = scene.add.graphics().setScrollFactor(0).setDepth(104);

    // Combo banner sits cleanly below top HUD bar
    this.comboText = scene.add
      .text(ui.width / 2, top + chipH + 16, '', {
        fontFamily: Theme.fontDisplay,
        fontSize: `${font(compact ? 17 : 21)}px`,
        color: '#ffd54f',
        stroke: '#000000',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(105)
      .setVisible(false);

    this.milestoneText = scene.add
      .text(ui.width / 2, ui.height * 0.28, '', {
        fontFamily: Theme.fontDisplay,
        fontSize: `${font(compact ? 22 : 28)}px`,
        color: '#fff176',
        stroke: '#000000',
        strokeThickness: 6,
        align: 'center',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(115)
      .setAlpha(0);

    this.tipText = scene.add
      .text(left + 6, top + chipH + 6, '', {
        fontFamily: Theme.fontBody,
        fontSize: `${font(12)}px`,
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 3,
        wordWrap: { width: chipW + 24 },
      })
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(100);

    this.edgeTopY = top + chipH + 34;

    // Pre-allocate up to 3 off-screen rival edge markers
    for (let i = 0; i < 3; i++) {
      const tag = scene.add
        .text(0, this.edgeTopY + i * 24, '', {
          fontFamily: Theme.fontUi,
          fontSize: `${font(11)}px`,
          color: '#ffffff',
          backgroundColor: '#122018cc',
          padding: { left: 6, right: 6, top: 2, bottom: 2 },
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setScrollFactor(0)
        .setDepth(106)
        .setVisible(false);
      this.rivalEdgeTags.push(tag);
    }
  }

  private paintFuelTrack(): void {
    const w = this.fuelBarWidth;
    const h = 13;
    this.fuelBarBg.clear();
    this.fuelBarBg.fillStyle(0x000000, 0.55);
    this.fuelBarBg.fillRoundedRect(
      this.fuelX - w / 2,
      this.fuelY - h / 2,
      w,
      h,
      6,
    );
    this.fuelBarBg.lineStyle(1.5, 0xffffff, 0.3);
    this.fuelBarBg.strokeRoundedRect(
      this.fuelX - w / 2,
      this.fuelY - h / 2,
      w,
      h,
      6,
    );
  }

  private paintNitroTrack(): void {
    const w = this.fuelBarWidth;
    const h = 10;
    this.nitroBarBg.clear();
    this.nitroBarBg.fillStyle(0x000000, 0.55);
    this.nitroBarBg.fillRoundedRect(
      this.fuelX - w / 2,
      this.nitroY - h / 2,
      w,
      h,
      5,
    );
    this.nitroBarBg.lineStyle(1.5, 0x00e5ff, 0.45);
    this.nitroBarBg.strokeRoundedRect(
      this.fuelX - w / 2,
      this.nitroY - h / 2,
      w,
      h,
      5,
    );
  }

  setSoundLabel(muted: boolean): void {
    this.soundBtn.setText(muted ? '✕' : '♪');
  }

  setTip(text: string): void {
    this.tipText.setText(text);
  }

  /**
   * World-space floating stunt/pickup popup with vertical stagger and safe-X clamp
   * so consecutive popups never stack on top of each other or cover the NITRO button.
   */
  spawnStuntPopup(
    worldX: number,
    worldY: number,
    text: string,
    color = '#ffd54f',
  ): void {
    const now = this.scene.time.now;
    if (now - this.lastPopupAt < 750) {
      this.popupSlot = (this.popupSlot + 1) % 3;
    } else {
      this.popupSlot = 0;
    }
    this.lastPopupAt = now;

    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    const invZ = 1 / Math.max(0.5, cam.zoom);
    const minWorldX = view.left + (this.leftSafeX + 145) * invZ;
    const maxWorldX = view.right - 130 * invZ;
    const clampedX = Phaser.Math.Clamp(worldX, minWorldX, Math.max(minWorldX, maxWorldX));
    const minWorldY = view.top + (this.edgeTopY + 18) * invZ;
    const startY = Math.max(minWorldY, worldY - 44 - this.popupSlot * 26);

    const popup = this.scene.add
      .text(clampedX, startY, text, {
        fontFamily: Theme.fontDisplay,
        fontSize: '18px',
        color,
        stroke: '#000000',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(90);
    this.scene.tweens.add({
      targets: popup,
      y: startY - 68,
      scale: 1.1,
      alpha: 0,
      duration: 980,
      ease: 'Cubic.easeOut',
      onComplete: () => popup.destroy(),
    });
  }

  showMilestoneBanner(text: string): void {
    this.scene.tweens.killTweensOf(this.milestoneText);
    this.milestoneText.setText(text).setScale(0.75).setAlpha(0);
    this.scene.tweens.add({
      targets: this.milestoneText,
      alpha: 1,
      scale: 1.06,
      duration: 240,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.scene.tweens.add({
          targets: this.milestoneText,
          alpha: 0,
          scale: 1.15,
          delay: 1350,
          duration: 400,
          ease: 'Quad.easeIn',
        });
      },
    });
  }

  update(
    distance: number,
    coins: number,
    fuel: number,
    fuelMax: number,
    nitro = 0,
    nitroActive = false,
    combo = 1,
    magnetSec = 0,
    shieldSec = 0,
    drafting = false,
  ): void {
    this.distText.setText(formatDistance(distance));
    this.coinText.setText(formatCoins(coins));
    const pct = Phaser.Math.Clamp(fuel / fuelMax, 0, 1);
    this.fuelBar.width = (this.fuelBarWidth - 6) * pct;
    this.fuelBar.setFillStyle(
      pct > 0.25 ? Theme.grass : pct > 0.1 ? Theme.gold : Theme.danger,
    );

    const nPct = Phaser.Math.Clamp(nitro / 100, 0, 1);
    this.nitroBar.width = (this.fuelBarWidth - 6) * nPct;
    this.nitroBar.setFillStyle(
      nitroActive ? 0xff9100 : nPct > 0.25 ? 0x00e5ff : 0x546e7a,
    );

    const pills: string[] = [];
    if (drafting) pills.push('DRAFTING +18%');
    if (magnetSec > 0) pills.push(`MAGNET ${magnetSec.toFixed(1)}s`);
    if (shieldSec > 0) pills.push(`SHIELD ${shieldSec.toFixed(1)}s`);
    this.buffText.setText(pills.join(' · '));

    if (combo > 1) {
      this.comboText.setVisible(true).setText(`COMBO x${combo}`);
      if (combo !== this.lastComboShown) {
        this.lastComboShown = combo;
        this.comboText.setScale(1.3);
        this.scene.tweens.add({
          targets: this.comboText,
          scale: 1,
          duration: 240,
          ease: 'Back.easeOut',
        });
      }
    } else {
      this.comboText.setVisible(false);
      this.lastComboShown = 1;
    }
  }

  setCupStatus(text: string | null): void {
    this.cupPosBg.clear();
    if (!text) {
      this.cupPosText.setVisible(false);
      return;
    }
    this.cupPosText.setVisible(true).setText(text);
    const boxW = Math.min(this.raceZoneWidth, Math.max(96, this.cupPosText.width + 16));
    const boxX = this.raceZoneLeft + (this.raceZoneWidth - boxW) / 2;
    this.cupPosBg.fillStyle(0x000000, 0.56);
    this.cupPosBg.fillRoundedRect(boxX, this.raceZoneTop, boxW, 22, 10);
    this.cupPosBg.lineStyle(1.5, 0x80deea, 0.45);
    this.cupPosBg.strokeRoundedRect(boxX, this.raceZoneTop, boxW, 22, 10);
  }

  /**
   * Live Cup / Boss mini race progress track bar + off-screen rival distance arrows.
   */
  updateRaceTracker(
    playerProgress: number,
    rivals: RivalProgressSample[],
    playerX: number,
    camScrollX: number,
    camWidth: number,
    showBar = true,
  ): void {
    this.raceTrackGfx.clear();

    if (rivals.length === 0) {
      this.rivalEdgeTags.forEach((t) => t.setVisible(false));
      return;
    }

    if (showBar) {
      // Mini track bar directly beneath the Cup status pill in Zone 3
      const trackW = Math.min(this.raceZoneWidth - 10, 176);
      const trackX = this.raceZoneLeft + (this.raceZoneWidth - trackW) / 2;
      const trackY = this.raceZoneTop + 30;

      this.raceTrackGfx.fillStyle(0x000000, 0.55);
      this.raceTrackGfx.fillRoundedRect(trackX - 4, trackY - 5, trackW + 8, 10, 5);
      this.raceTrackGfx.fillStyle(0xffffff, 0.25);
      this.raceTrackGfx.fillRect(trackX, trackY - 1, trackW, 2);

      // Checkered finish tick at right end
      this.raceTrackGfx.fillStyle(0xffffff, 1);
      this.raceTrackGfx.fillRect(trackX + trackW - 2, trackY - 5, 3, 5);
      this.raceTrackGfx.fillStyle(0x111111, 1);
      this.raceTrackGfx.fillRect(trackX + trackW - 2, trackY, 3, 5);

      // Rival dots
      for (const r of rivals) {
        const rx = trackX + Phaser.Math.Clamp(r.progress, 0, 1) * trackW;
        this.raceTrackGfx.fillStyle(r.color, 1);
        this.raceTrackGfx.fillCircle(rx, trackY, 4);
        this.raceTrackGfx.lineStyle(1, 0x000000, 0.8);
        this.raceTrackGfx.strokeCircle(rx, trackY, 4);
      }

      // Player dot (bright gold with white ring — always on top)
      const px = trackX + Phaser.Math.Clamp(playerProgress, 0, 1) * trackW;
      this.raceTrackGfx.fillStyle(0xffeb3b, 1);
      this.raceTrackGfx.fillCircle(px, trackY, 5);
      this.raceTrackGfx.lineStyle(1.5, 0xffffff, 1);
      this.raceTrackGfx.strokeCircle(px, trackY, 5);
    }

    // Edge-of-screen rival arrows when rival is off-camera
    const viewLeft = camScrollX + 32;
    const viewRight = camScrollX + camWidth - 32;
    let rightRow = 0;
    let leftRow = 0;

    this.rivalEdgeTags.forEach((tag, i) => {
      const r = rivals[i];
      if (!r) {
        tag.setVisible(false);
        return;
      }
      const gapM = Math.round((r.x - playerX) / 8);
      if (r.x > viewRight) {
        const hex = `#${r.color.toString(16).padStart(6, '0')}`;
        tag
          .setText(`${r.name} +${Math.max(1, gapM)}m ▶`)
          .setStyle({ backgroundColor: hex })
          .setOrigin(1, 0)
          .setPosition(this.rightSafeX, this.edgeTopY + rightRow * 24)
          .setVisible(true);
        rightRow++;
      } else if (r.x < viewLeft) {
        const hex = `#${r.color.toString(16).padStart(6, '0')}`;
        const leftBaseY = Math.max(this.raceZoneTop + 34, this.edgeTopY - 22);
        tag
          .setText(`◀ ${r.name} -${Math.max(1, Math.abs(gapM))}m`)
          .setStyle({ backgroundColor: hex })
          .setOrigin(0, 0)
          .setPosition(this.leftSafeX, leftBaseY + leftRow * 20)
          .setVisible(true);
        leftRow++;
      } else {
        tag.setVisible(false);
      }
    });
  }

  getUiObjects(): Phaser.GameObjects.GameObject[] {
    return [
      this.statusBg,
      this.distText,
      this.coinText,
      this.fuelBarBg,
      this.fuelBar,
      this.nitroBarBg,
      this.nitroBar,
      this.buffText,
      this.comboText,
      this.cupPosBg,
      this.cupPosText,
      this.raceTrackGfx,
      ...this.rivalEdgeTags,
      this.milestoneText,
      this.pauseBtn,
      this.quitBtn,
      this.soundRoot,
      this.tipText,
    ];
  }

  destroy(): void {
    this.statusBg.destroy();
    this.distText.destroy();
    this.coinText.destroy();
    this.fuelBarBg.destroy();
    this.fuelBar.destroy();
    this.nitroBarBg.destroy();
    this.nitroBar.destroy();
    this.buffText.destroy();
    this.comboText.destroy();
    this.cupPosBg.destroy();
    this.cupPosText.destroy();
    this.raceTrackGfx.destroy();
    this.rivalEdgeTags.forEach((t) => t.destroy());
    this.milestoneText.destroy();
    this.pauseBtn.destroy(true);
    this.quitBtn.destroy(true);
    this.soundRoot.destroy(true);
    this.tipText.destroy();
  }
}
