import Phaser from 'phaser';
import { getSaveSync, saveGame } from '../systems/SaveSystem';
import { getDriverRank, TROPHIES } from '../systems/TrophySystem';
import { formatCoins } from '../data/economy';
import { audioBus } from '../audio/AudioBus';
import { getUiLayout } from '../ui/layout';
import { Theme } from '../ui/theme';
import { addChip, addPill } from '../ui/widgets';

export class TrophyScene extends Phaser.Scene {
  constructor() {
    super('Trophies');
  }

  create(): void {
    this.draw();
  }

  private draw(): void {
    this.children.removeAll(true);
    const ui = getUiLayout(this);
    const { width, height, compact, font } = ui;
    const save = getSaveSync();
    const rank = getDriverRank(save.xp);

    this.add.rectangle(0, 0, width, height, Theme.ink).setOrigin(0);

    const headerH = compact ? 46 : 56;
    const headerY = ui.contentTop + headerH / 2;
    this.add.rectangle(0, ui.contentTop, width, headerH, Theme.panel).setOrigin(0);
    this.add
      .text(ui.contentLeft, headerY, `TROPHIES  ·  LV ${rank.level} ${rank.title.toUpperCase()}`, {
        fontFamily: Theme.fontDisplay,
        fontSize: `${font(compact ? 17 : 24)}px`,
        color: Theme.goldCss,
      })
      .setOrigin(0, 0.5);

    addChip(this, ui.contentRight, headerY, formatCoins(save.coins), {
      fontSize: font(15),
      originX: 1,
    });

    const footerH = Math.max(46, ui.touchMin * 0.75);
    const footerY = ui.contentBottom - footerH / 2;
    const areaTop = ui.contentTop + headerH + 8;
    const areaBottom = footerY - footerH / 2 - 8;
    const areaH = areaBottom - areaTop;

    const cols = ui.contentWidth >= 700 ? 3 : 2;
    const rows = Math.ceil(TROPHIES.length / cols);
    const gapX = compact ? 8 : 12;
    const gapY = compact ? 6 : 10;
    const cardW = (ui.contentWidth - gapX * (cols - 1)) / cols;
    const cardH = Math.max(54, (areaH - gapY * (rows - 1)) / rows);

    const claimed = new Set(save.claimedTrophies ?? []);

    TROPHIES.forEach((t, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = ui.contentLeft + col * (cardW + gapX);
      const y = areaTop + row * (cardH + gapY);
      const { current, target } = t.check(save);
      const done = current >= target;
      const isClaimed = claimed.has(t.id);

      const g = this.add.graphics();
      g.fillStyle(isClaimed ? 0x1a3324 : done ? 0x2a3b1e : 0x14221a, 1);
      g.fillRoundedRect(x, y, cardW, cardH, 10);
      g.lineStyle(1.5, done && !isClaimed ? 0xffd54f : 0xffffff, done && !isClaimed ? 0.9 : 0.16);
      g.strokeRoundedRect(x, y, cardW, cardH, 10);

      this.add
        .text(x + 10, y + 6, t.title, {
          fontFamily: Theme.fontUi,
          fontSize: `${font(compact ? 12 : 14)}px`,
          color: done ? Theme.goldCss : Theme.creamCss,
        })
        .setOrigin(0, 0);

      this.add
        .text(x + 10, y + (compact ? 22 : 25), `${t.desc} (${Math.min(current, target)}/${target})`, {
          fontFamily: Theme.fontBody,
          fontSize: `${font(11)}px`,
          color: Theme.mutedCss,
        })
        .setOrigin(0, 0);

      if (isClaimed) {
        this.add
          .text(x + cardW - 10, y + cardH / 2, 'CLAIMED', {
            fontFamily: Theme.fontUi,
            fontSize: `${font(11)}px`,
            color: '#69f0ae',
          })
          .setOrigin(1, 0.5);
      } else if (done) {
        addPill(this, x + cardW - 50, y + cardH / 2, `+${t.reward}`, {
          tone: 'primary',
          fontSize: font(12),
          minWidth: 74,
          onClick: () => {
            const s = getSaveSync();
            if (s.claimedTrophies.includes(t.id)) return;
            s.claimedTrophies.push(t.id);
            s.coins += t.reward;
            void saveGame(s);
            audioBus.playMilestone();
            this.draw();
          },
        });
      } else {
        this.add
          .text(x + cardW - 10, y + cardH / 2, `+${t.reward}`, {
            fontFamily: Theme.fontUi,
            fontSize: `${font(11)}px`,
            color: Theme.goldCss,
          })
          .setOrigin(1, 0.5);
      }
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
