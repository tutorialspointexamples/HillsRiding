import Phaser from 'phaser';
import { BOSS_DUELS, CUPS } from '../data/cups';
import { getStage } from '../data/stages';
import { getSaveSync } from '../systems/SaveSystem';
import { formatCoins, formatDistance } from '../data/economy';
import { audioBus } from '../audio/AudioBus';
import { getUiLayout } from '../ui/layout';
import { Theme } from '../ui/theme';
import { addChip, addPill } from '../ui/widgets';

export class CupSelectScene extends Phaser.Scene {
  private launching = false;

  constructor() {
    super('CupSelect');
  }

  create(): void {
    this.launching = false;
    const ui = getUiLayout(this);
    const { width, height, compact, font } = ui;
    const save = getSaveSync();

    this.add.rectangle(0, 0, width, height, Theme.ink).setOrigin(0);

    const headerH = compact ? 46 : 56;
    const headerY = ui.contentTop + headerH / 2;
    this.add.rectangle(0, ui.contentTop, width, headerH, Theme.panel).setOrigin(0);
    this.add
      .text(ui.contentLeft, headerY, 'AI RIVAL CUPS', {
        fontFamily: Theme.fontDisplay,
        fontSize: `${font(compact ? 22 : 30)}px`,
        color: Theme.goldCss,
      })
      .setOrigin(0, 0.5);

    addChip(this, ui.contentRight, headerY, formatCoins(save.coins), {
      fontSize: font(15),
      originX: 1,
    });

    const footerH = Math.max(48, ui.touchMin * 0.8);
    const footerY = ui.contentBottom - footerH / 2;
    const areaTop = ui.contentTop + headerH + 12;
    const areaBottom = footerY - footerH / 2 - 10;
    const areaH = areaBottom - areaTop;

    const cols = ui.contentWidth >= 680 ? 4 : 2;
    const rows = Math.ceil(CUPS.length / cols);
    const gapX = compact ? 10 : 14;
    const gapY = compact ? 8 : 12;
    const bossStripH = compact ? 88 : 104;
    const cupAreaH = Math.max(130, areaH - bossStripH - 12);
    const cardW = (ui.contentWidth - gapX * (cols - 1)) / cols;
    const cardH = Math.min(210, (cupAreaH - gapY * (rows - 1)) / rows);
    const gridW = cols * cardW + (cols - 1) * gapX;
    const originX = ui.contentLeft + (ui.contentWidth - gridW) / 2 + cardW / 2;
    const originY = areaTop + cardH / 2;

    CUPS.forEach((cup, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = originX + col * (cardW + gapX);
      const cy = originY + row * (cardH + gapY);
      const left = cx - cardW / 2;
      const top = cy - cardH / 2;

      const g = this.add.graphics();
      g.fillStyle(0x162b20, 1);
      g.fillRoundedRect(left, top, cardW, cardH, 16);
      g.lineStyle(2.5, cup.tierColor, 0.85);
      g.strokeRoundedRect(left, top, cardW, cardH, 16);
      g.fillStyle(cup.tierColor, 0.2);
      g.fillRoundedRect(left + 4, top + 4, cardW - 8, 34, 12);

      const bestPos = save.cupTrophies?.[cup.id];
      const badge = bestPos === 1 ? ' [1ST]' : bestPos === 2 ? ' [2ND]' : bestPos === 3 ? ' [3RD]' : '';

      this.add
        .text(cx, top + 21, `${cup.name}${badge}`, {
          fontFamily: Theme.fontDisplay,
          fontSize: `${font(compact ? 15 : 17)}px`,
          color: '#ffffff',
        })
        .setOrigin(0.5);

      const stageNames = cup.stages.map((id) => getStage(id).name).join(' · ');
      this.add
        .text(cx, top + 48, `3 Races (${formatDistance(cup.finishMeters)} each)`, {
          fontFamily: Theme.fontUi,
          fontSize: `${font(12)}px`,
          color: '#80deea',
        })
        .setOrigin(0.5, 0);

      this.add
        .text(cx, top + 70, stageNames, {
          fontFamily: Theme.fontBody,
          fontSize: `${font(11)}px`,
          color: Theme.mutedCss,
          wordWrap: { width: cardW - 22 },
          align: 'center',
        })
        .setOrigin(0.5, 0);

      this.add
        .text(cx, top + cardH - 66, `Prize: +${formatCoins(cup.prizeCoins)} coins`, {
          fontFamily: Theme.fontUi,
          fontSize: `${font(13)}px`,
          color: Theme.goldCss,
        })
        .setOrigin(0.5);

      addPill(this, cx, top + cardH - 28, 'RACE CUP', {
        tone: 'primary',
        fontSize: font(13),
        minWidth: Math.min(136, cardW - 24),
        onClick: () => {
          if (this.launching) return;
          this.launching = true;
          audioBus.playClick();
          this.scene.start('Race', {
            vehicleId: save.selectedVehicleId,
            stageId: cup.stages[0],
            mode: 'cup',
            cupId: cup.id,
            raceIndex: 0,
            cupPoints: 0,
          });
        },
      });
    });

    // 1v1 Boss Duels strip along bottom of area
    const bossTop = areaBottom - bossStripH;
    const bGap = compact ? 8 : 14;
    const bW = (ui.contentWidth - bGap * (BOSS_DUELS.length - 1)) / BOSS_DUELS.length;
    const defeated = new Set(save.bossesDefeated ?? []);
    BOSS_DUELS.forEach((boss, i) => {
      const bx = ui.contentLeft + i * (bW + bGap);
      const bCx = bx + bW / 2;
      const isDone = defeated.has(boss.id);
      const bg = this.add.graphics();
      bg.fillStyle(isDone ? 0x1d3326 : 0x2b1518, 1);
      bg.fillRoundedRect(bx, bossTop, bW, bossStripH, 12);
      bg.lineStyle(2, isDone ? 0x69f0ae : 0xff5252, 0.85);
      bg.strokeRoundedRect(bx, bossTop, bW, bossStripH, 12);

      this.add
        .text(bCx, bossTop + 10, `BOSS: ${boss.name}${isDone ? ' ✓' : ''}`, {
          fontFamily: Theme.fontDisplay,
          fontSize: `${font(compact ? 12 : 14)}px`,
          color: isDone ? '#69f0ae' : '#ffab91',
        })
        .setOrigin(0.5, 0);
      this.add
        .text(
          bCx,
          bossTop + (compact ? 28 : 32),
          `${getStage(boss.stageId).name} · +${formatCoins(boss.bountyCoins)}`,
          {
            fontFamily: Theme.fontBody,
            fontSize: `${font(11)}px`,
            color: Theme.goldCss,
          },
        )
        .setOrigin(0.5, 0);

      addPill(this, bCx, bossTop + bossStripH - 22, isDone ? 'REMATCH' : 'DUEL 1v1', {
        tone: isDone ? 'secondary' : 'primary',
        fontSize: font(11),
        minWidth: Math.min(116, bW - 18),
        onClick: () => {
          if (this.launching) return;
          this.launching = true;
          audioBus.playClick();
          this.scene.start('Race', {
            vehicleId: save.selectedVehicleId,
            stageId: boss.stageId,
            mode: 'boss',
            bossId: boss.id,
          });
        },
      });
    });

    addPill(this, ui.contentLeft + 64, footerY, 'GARAGE', {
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
}
