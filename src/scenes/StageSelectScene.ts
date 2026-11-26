import Phaser from 'phaser';
import { STAGES, type StageDef } from '../data/stages';
import { getSaveSync, saveGame } from '../systems/SaveSystem';
import { formatCoins, formatDistance } from '../data/economy';
import { audioBus } from '../audio/AudioBus';
import { getUiLayout } from '../ui/layout';
import { Theme } from '../ui/theme';
import { addChip, addPill } from '../ui/widgets';

/** Distances that award a medal star on a stage. */
const MEDAL_GOALS = [250, 500, 1000];

interface Grid {
  cols: number;
  rows: number;
  cardW: number;
  cardH: number;
  gapX: number;
  gapY: number;
}

export class StageSelectScene extends Phaser.Scene {
  private launching = false;

  constructor() {
    super('StageSelect');
  }

  create(): void {
    this.launching = false;
    const ui = getUiLayout(this);
    const { width, height, compact, font } = ui;
    const save = getSaveSync();

    const allIds = STAGES.map((s) => s.id);
    if (
      allIds.some((id) => !save.ownedStages.includes(id)) ||
      save.ownedStages.length !== allIds.length
    ) {
      save.ownedStages = allIds;
      void saveGame(save);
    }

    this.add.rectangle(0, 0, width, height, Theme.ink).setOrigin(0);

    const headerH = compact ? 46 : 56;
    const headerY = ui.contentTop + headerH / 2;
    this.add.rectangle(0, ui.contentTop, width, headerH, Theme.panel).setOrigin(0);
    this.add
      .text(ui.contentLeft, headerY, 'SELECT STAGE', {
        fontFamily: Theme.fontDisplay,
        fontSize: `${font(compact ? 24 : 32)}px`,
        color: Theme.creamCss,
      })
      .setOrigin(0, 0.5);

    const earned = STAGES.reduce(
      (sum, s) =>
        sum + MEDAL_GOALS.filter((g) => (save.bestDistance[s.id] ?? 0) >= g).length,
      0,
    );
    const coinChip = addChip(this, ui.contentRight, headerY, formatCoins(save.coins), {
      fontSize: font(15),
      originX: 1,
    });
    this.add
      .text(
        ui.contentRight - coinChip.width - 12,
        headerY,
        `★ ${earned}/${STAGES.length * MEDAL_GOALS.length}`,
        {
          fontFamily: Theme.fontUi,
          fontSize: `${font(14)}px`,
          color: Theme.goldCss,
        },
      )
      .setOrigin(1, 0.5);

    const footerH = Math.max(48, ui.touchMin * 0.8);
    const footerY = ui.contentBottom - footerH / 2;
    const areaTop = ui.contentTop + headerH + (compact ? 10 : 16);
    const areaBottom = footerY - footerH / 2 - (compact ? 6 : 10);
    const grid = this.resolveGrid(ui.contentWidth, areaBottom - areaTop, compact);

    // Centre the grid inside the free area so short screens don't clip cards.
    const gridW = grid.cols * grid.cardW + (grid.cols - 1) * grid.gapX;
    const gridH = grid.rows * grid.cardH + (grid.rows - 1) * grid.gapY;
    const originX = ui.contentLeft + (ui.contentWidth - gridW) / 2 + grid.cardW / 2;
    const originY = areaTop + (areaBottom - areaTop - gridH) / 2 + grid.cardH / 2;

    STAGES.forEach((stage, i) => {
      const col = i % grid.cols;
      const row = Math.floor(i / grid.cols);
      this.renderStageCard(
        stage,
        originX + col * (grid.cardW + grid.gapX),
        originY + row * (grid.cardH + grid.gapY),
        grid.cardW,
        grid.cardH,
        ui,
      );
    });

    addPill(this, ui.contentLeft + 62, footerY, 'GARAGE', {
      tone: 'secondary',
      fontSize: font(14),
      onClick: () => {
        audioBus.playClick();
        this.scene.start('Garage');
      },
    });
    addPill(this, ui.contentRight - 56, footerY, 'BACK', {
      tone: 'secondary',
      fontSize: font(14),
      onClick: () => {
        audioBus.playClick();
        this.scene.start('Title');
      },
    });
  }

  /**
   * Four stages fit either as one row or a 2×2 block. Pick whichever gives the
   * card shape closest to a poster, so wide phones and tall tablets both work.
   */
  private resolveGrid(areaW: number, areaH: number, compact: boolean): Grid {
    const gapX = compact ? 10 : 16;
    const gapY = compact ? 8 : 14;
    const target = 0.85;
    const options = [
      { cols: 3, rows: Math.ceil(STAGES.length / 3) },
      { cols: 2, rows: Math.ceil(STAGES.length / 2) },
      { cols: STAGES.length, rows: 1 },
    ];

    let best: Grid | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const { cols, rows } of options) {
      const cardW = (areaW - gapX * (cols - 1)) / cols;
      const cardH = (areaH - gapY * (rows - 1)) / rows;
      if (cardW < 110 || cardH < 96) continue;
      const score = Math.abs(cardW / cardH - target);
      if (score < bestScore) {
        bestScore = score;
        best = { cols, rows, cardW, cardH, gapX, gapY };
      }
    }
    if (!best) {
      const cols = 3;
      const rows = Math.ceil(STAGES.length / 3);
      best = {
        cols,
        rows,
        cardW: (areaW - gapX * (cols - 1)) / cols,
        cardH: (areaH - gapY * (rows - 1)) / rows,
        gapX,
        gapY,
      };
    }

    // Very tall cards look like empty columns; cap and let the grid centre.
    best.cardH = Math.min(best.cardH, best.cardW * 1.35);
    return best;
  }

  private renderStageCard(
    stage: StageDef,
    x: number,
    y: number,
    w: number,
    h: number,
    ui: ReturnType<typeof getUiLayout>,
  ): void {
    const { compact, font } = ui;
    const save = getSaveSync();
    const best = save.bestDistance[stage.id] ?? 0;
    const cardLeft = x - w / 2;
    const cardTop = y - h / 2;
    const radius = compact ? 14 : 18;
    const inset = Math.max(10, Math.round(w * 0.055));
    const artH = Math.round(h * 0.46);

    const start = () => {
      if (this.launching) return;
      this.launching = true;
      save.selectedStageId = stage.id;
      void saveGame(save);
      audioBus.playClick();
      let vehicleId = save.selectedVehicleId;
      if (!save.vehicles[vehicleId]?.owned) {
        const owned = Object.entries(save.vehicles).find(([, p]) => p.owned);
        if (!owned) {
          this.scene.start('Garage');
          return;
        }
        vehicleId = owned[0];
        save.selectedVehicleId = vehicleId;
        void saveGame(save);
      }
      this.scene.start('Race', { vehicleId, stageId: stage.id });
    };

    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(cardLeft + 3, cardTop + 5, w, h, radius);
    g.fillStyle(Theme.panel, 1);
    g.fillRoundedRect(cardLeft, cardTop, w, h, radius);

    this.paintStageArt(g, stage, cardLeft, cardTop, w, artH, radius);

    // Scrim under the name so light skies stay readable.
    const scrimH = Math.max(30, Math.round(artH * 0.42));
    g.fillStyle(0x0b1610, 0.62);
    g.fillRect(cardLeft, cardTop + artH - scrimH, w, scrimH);
    g.fillStyle(stage.accent, 0.9);
    g.fillRect(cardLeft, cardTop + artH - 3, w, 3);
    g.lineStyle(2, stage.accent, 0.75);
    g.strokeRoundedRect(cardLeft, cardTop, w, h, radius);

    const nameSize = font(compact ? 17 : 22);
    this.add
      .text(cardLeft + inset, cardTop + artH - scrimH / 2, stage.name.toUpperCase(), {
        fontFamily: Theme.fontUi,
        fontSize: `${nameSize}px`,
        color: Theme.creamCss,
      })
      .setOrigin(0, 0.5);

    this.drawMedals(cardLeft + w - inset, cardTop + inset + font(9), best, font(compact ? 14 : 17));

    const pillFont = font(compact ? 13 : 15);
    const pillY = cardTop + h - inset - 22;
    addPill(this, x, pillY, 'PLAY', {
      tone: 'primary',
      fontSize: pillFont,
      minWidth: Math.min(w - inset * 2, Math.max(96, w * 0.52)),
      depth: 60,
      onClick: start,
    });

    const bestSize = font(13);
    const bestY = pillY - 24 - bestSize * 0.9;
    this.add
      .text(x, bestY, `BEST  ${formatDistance(best)}`, {
        fontFamily: Theme.fontUi,
        fontSize: `${bestSize}px`,
        color: best > 0 ? Theme.goldCss : Theme.mutedCss,
      })
      .setOrigin(0.5);

    // Only show flavour text when it fits above the stat row.
    const descTop = cardTop + artH + Math.max(8, inset * 0.6);
    const descRoom = bestY - bestSize - descTop;
    const descSize = font(compact ? 12 : 14);
    if (descRoom >= descSize * 1.2) {
      const desc = this.add
        .text(x, descTop, stage.description, {
          fontFamily: Theme.fontBody,
          fontSize: `${descSize}px`,
          color: Theme.mutedCss,
          align: 'center',
          wordWrap: { width: w - inset * 2 },
        })
        .setOrigin(0.5, 0);
      if (desc.height > descRoom) desc.destroy();
    }

    this.add
      .rectangle(x, y, w, h, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', start);
  }

  /** Miniature of the stage: its own sky, then ridges from its terrain shape. */
  private paintStageArt(
    g: Phaser.GameObjects.Graphics,
    stage: StageDef,
    left: number,
    top: number,
    w: number,
    artH: number,
    radius: number,
  ): void {
    g.fillStyle(stage.skyTop, 1);
    g.fillRoundedRect(left, top, w, artH, radius);
    g.fillRect(left, top + radius, w, artH - radius);
    g.fillStyle(stage.skyBottom, 1);
    g.fillRect(left, top + artH * 0.4, w, artH * 0.6);

    g.fillStyle(stage.accent, 0.75);
    g.fillCircle(left + w * 0.78, top + artH * 0.26, Math.max(7, artH * 0.11));

    // Two ridges give depth; frequency/amplitude come from the stage itself.
    const cycles = Phaser.Math.Clamp(stage.frequency * 900, 0.7, 2.6);
    const amp = Phaser.Math.Clamp((stage.amplitude / 140) * artH * 0.2, 4, artH * 0.2);
    this.fillRidge(g, left, w, top + artH * 0.72, amp, cycles, 0.6, stage.groundDeep, 0.85);
    this.fillRidge(g, left, w, top + artH * 0.86, amp * 0.8, cycles, 0, stage.groundTop, 1);
  }

  private fillRidge(
    g: Phaser.GameObjects.Graphics,
    left: number,
    w: number,
    baseY: number,
    amp: number,
    cycles: number,
    phase: number,
    color: number,
    alpha: number,
  ): void {
    const step = Math.max(3, Math.round(w / 40));
    g.fillStyle(color, alpha);
    g.beginPath();
    g.moveTo(left, baseY + amp * 4);
    for (let px = 0; px <= w; px += step) {
      const t = px / w;
      const wave = Math.sin((t * cycles + phase) * Math.PI * 2);
      g.lineTo(left + px, baseY - wave * amp);
    }
    g.lineTo(left + w, baseY + amp * 4);
    g.closePath();
    g.fillPath();
  }

  private drawMedals(
    rightX: number,
    y: number,
    best: number,
    size: number,
  ): void {
    for (let i = MEDAL_GOALS.length - 1; i >= 0; i--) {
      const won = best >= MEDAL_GOALS[i];
      this.add
        .text(rightX - (MEDAL_GOALS.length - 1 - i) * size * 1.05, y, won ? '★' : '☆', {
          fontFamily: Theme.fontUi,
          fontSize: `${size}px`,
          color: won ? Theme.goldCss : '#8fa08a',
        })
        .setOrigin(1, 0.5);
    }
  }
}
