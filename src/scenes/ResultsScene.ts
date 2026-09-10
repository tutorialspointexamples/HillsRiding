import Phaser from 'phaser';
import { formatCoins, formatDistance } from '../data/economy';
import { getStage } from '../data/stages';
import { getVehicle } from '../data/vehicles';
import { audioBus } from '../audio/AudioBus';
import { getUiLayout } from '../ui/layout';
import { Theme } from '../ui/theme';
import { addPill } from '../ui/widgets';

export interface ResultsData {
  distance: number;
  coins: number;
  reason: string;
  isRecord: boolean;
  vehicleId: string;
  stageId: string;
  flips: number;
  distanceBonus?: number;
  airBonus?: number;
}

export class ResultsScene extends Phaser.Scene {
  private results!: ResultsData;

  constructor() {
    super('Results');
  }

  init(data: ResultsData): void {
    this.results = data;
  }

  create(): void {
    const ui = getUiLayout(this);
    const { width, height, compact, font } = ui;
    const left = ui.contentLeft;
    const right = ui.contentRight;
    const top = ui.contentTop;
    const bottom = ui.contentBottom;
    const cx = (left + right) / 2;
    const stage = getStage(this.results.stageId);
    const vehicle = getVehicle(this.results.vehicleId);
    const distBonus = this.results.distanceBonus ?? 0;
    const airBonus = this.results.airBonus ?? 0;

    this.add.rectangle(0, 0, width, height, Theme.ink).setOrigin(0);

    const cardW = Math.min(560, ui.contentWidth - 24);
    const cardH = Math.min(compact ? 340 : 400, bottom - top - 16);
    const cardY = (top + bottom) / 2;
    const cardX = cx;
    const radius = 22;

    const panel = this.add.graphics();
    panel.fillStyle(0x000000, 0.28);
    panel.fillRoundedRect(cardX - cardW / 2 + 4, cardY - cardH / 2 + 6, cardW, cardH, radius);
    panel.fillStyle(0x1c3326, 1);
    panel.fillRoundedRect(cardX - cardW / 2, cardY - cardH / 2, cardW, cardH, radius);
    panel.lineStyle(2, 0xf4ead0, 0.16);
    panel.strokeRoundedRect(cardX - cardW / 2, cardY - cardH / 2, cardW, cardH, radius);

    let y = cardY - cardH / 2 + (compact ? 28 : 36);

    this.add
      .text(cx, y, 'RUN OVER', {
        fontFamily: Theme.fontDisplay,
        fontSize: `${font(compact ? 28 : 36)}px`,
        color: Theme.creamCss,
      })
      .setOrigin(0.5, 0);
    y += compact ? 36 : 44;

    this.add
      .text(cx, y, this.results.reason, {
        fontFamily: Theme.fontUi,
        fontSize: `${font(14)}px`,
        color: Theme.dangerCss,
        backgroundColor: '#00000066',
        padding: { x: 12, y: 4 },
      })
      .setOrigin(0.5, 0);
    y += compact ? 32 : 38;

    this.add
      .text(cx, y, formatDistance(this.results.distance), {
        fontFamily: Theme.fontDisplay,
        fontSize: `${font(compact ? 42 : 56)}px`,
        color: Theme.goldCss,
      })
      .setOrigin(0.5, 0);
    y += compact ? 52 : 64;

    if (this.results.isRecord) {
      const record = this.add
        .text(cx, y, 'NEW RECORD', {
          fontFamily: Theme.fontUi,
          fontSize: `${font(16)}px`,
          color: Theme.inkCss,
          backgroundColor: Theme.goldCss,
          padding: { x: 14, y: 5 },
        })
        .setOrigin(0.5, 0);
      this.tweens.add({
        targets: record,
        scale: 1.04,
        duration: 520,
        yoyo: true,
        repeat: -1,
      });
      y += compact ? 34 : 40;
    }

    this.add
      .text(cx, y, `${formatCoins(this.results.coins)} coins    ·    ${this.results.flips} flips`, {
        fontFamily: Theme.fontUi,
        fontSize: `${font(15)}px`,
        color: Theme.creamCss,
      })
      .setOrigin(0.5, 0);
    y += 24;

    this.add
      .text(
        cx,
        y,
        `Distance +${formatCoins(distBonus)}     Air & flips +${formatCoins(airBonus)}`,
        {
          fontFamily: Theme.fontBody,
          fontSize: `${font(14)}px`,
          color: Theme.mutedCss,
        },
      )
      .setOrigin(0.5, 0);
    y += 22;

    this.add
      .text(cx, y, `${vehicle.name}   ·   ${stage.name}`, {
        fontFamily: Theme.fontBody,
        fontSize: `${font(14)}px`,
        color: Theme.mutedCss,
      })
      .setOrigin(0.5, 0);

    const btnY = cardY + cardH / 2 - (compact ? 36 : 42);
    addPill(this, cx, btnY, 'RETRY', {
      tone: 'primary',
      fontSize: font(16),
      minWidth: 148,
      depth: 60,
      onClick: () => {
        audioBus.playClick();
        this.scene.start('Race', {
          vehicleId: this.results.vehicleId,
          stageId: this.results.stageId,
        });
      },
    });
    addPill(this, cx - 150, btnY, 'GARAGE', {
      tone: 'secondary',
      fontSize: font(14),
      minWidth: 110,
      depth: 60,
      onClick: () => {
        audioBus.playClick();
        this.scene.start('Garage');
      },
    });
    addPill(this, cx + 150, btnY, 'STAGES', {
      tone: 'secondary',
      fontSize: font(14),
      minWidth: 110,
      depth: 60,
      onClick: () => {
        audioBus.playClick();
        this.scene.start('StageSelect');
      },
    });
  }
}
