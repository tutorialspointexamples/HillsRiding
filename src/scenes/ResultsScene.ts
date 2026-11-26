import Phaser from 'phaser';
import { formatCoins, formatDistance } from '../data/economy';
import { getStage } from '../data/stages';
import { getVehicle } from '../data/vehicles';
import { audioBus } from '../audio/AudioBus';
import { getUiLayout } from '../ui/layout';
import { Theme } from '../ui/theme';
import { addPill } from '../ui/widgets';
import { getSaveSync, saveGame } from '../systems/SaveSystem';
import { getDriverRank } from '../systems/TrophySystem';
import { getCup } from '../data/cups';
import { getTodayEvent } from '../data/dailyEvents';
import {
  MAX_UPGRADE_LEVEL,
  UPGRADE_LABELS,
  upgradeCost,
  type UpgradeKind,
} from '../data/upgrades';
import { showRewardedAd } from '../ads/AdManager';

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
  stuntBonus?: number;
  maxCombo?: number;
  cratesSmashed?: number;
  missionReward?: number;
  missionsCompleted?: string[];
  xpGained?: number;
  // Cup / Boss / Daily mode progression
  mode?: 'adventure' | 'cup' | 'boss' | 'daily';
  cupId?: string;
  bossId?: string;
  bossDefeated?: boolean;
  bossBounty?: number;
  dailyJackpot?: number;
  dailyMedals?: string[];
  raceIndex?: number;
  cupPoints?: number;
  cupPosition?: number;
  cupFinished?: boolean;
  cupPrize?: number;
  cupDnf?: boolean;
  /** Show the Retry / Main Menu popup over the results (failed runs). */
  showEndPopup?: boolean;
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
    const stuntBonus = this.results.stuntBonus ?? 0;
    const maxCombo = this.results.maxCombo ?? 1;
    const cratesSmashed = this.results.cratesSmashed ?? 0;

    this.add.rectangle(0, 0, width, height, Theme.ink).setOrigin(0);

    const cardW = Math.min(580, ui.contentWidth - 20);
    const cardH = Math.min(compact ? 388 : 464, bottom - top - 12);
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

    const isCup = this.results.mode === 'cup' && !!this.results.cupId;
    const isBoss = this.results.mode === 'boss';
    const isDaily = this.results.mode === 'daily';
    const cup = isCup ? getCup(this.results.cupId!) : null;
    const posStr = this.results.cupDnf
      ? 'DNF (DID NOT FINISH)'
      : this.results.cupPosition === 1
        ? '1ST PLACE!'
        : this.results.cupPosition === 2
          ? '2ND PLACE!'
          : '3RD PLACE';
    const headerTitle = isCup
      ? this.results.cupFinished
        ? `${cup!.name.toUpperCase()} COMPLETE!`
        : `RACE ${(this.results.raceIndex ?? 0) + 1}/${cup!.stages.length} · ${posStr}`
      : isBoss
        ? this.results.bossDefeated
          ? `BOSS DEFEATED! +${formatCoins(this.results.bossBounty ?? 0)}`
          : 'BOSS ESCAPED!'
        : isDaily
          ? (this.results.dailyJackpot ?? 0) > 0
            ? `DAILY EVENT +${formatCoins(this.results.dailyJackpot ?? 0)}!`
            : 'DAILY EVENT COMPLETE'
          : 'RUN OVER';

    this.add
      .text(cx, y, headerTitle, {
        fontFamily: Theme.fontDisplay,
        fontSize: `${font(compact ? 24 : 32)}px`,
        color: isCup ? Theme.goldCss : Theme.creamCss,
      })
      .setOrigin(0.5, 0);
    y += compact ? 32 : 40;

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

    const coinsLine = this.add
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
        `Distance +${formatCoins(distBonus)}   ·   Stunts +${formatCoins(airBonus + stuntBonus)}`,
        {
          fontFamily: Theme.fontBody,
          fontSize: `${font(14)}px`,
          color: Theme.mutedCss,
        },
      )
      .setOrigin(0.5, 0);
    y += 22;

    if (maxCombo > 1 || cratesSmashed > 0) {
      this.add
        .text(
          cx,
          y,
          `Max Combo x${maxCombo}   ·   Crates Smashed ${cratesSmashed}`,
          {
            fontFamily: Theme.fontUi,
            fontSize: `${font(13)}px`,
            color: '#80deea',
          },
        )
        .setOrigin(0.5, 0);
      y += 20;
    }

    const missionReward = this.results.missionReward ?? 0;
    const completedNames = this.results.missionsCompleted ?? [];
    if (missionReward > 0 && completedNames.length > 0) {
      this.add
        .text(
          cx,
          y,
          `MISSION COMPLETE (+${formatCoins(missionReward)}): ${completedNames[0]}`,
          {
            fontFamily: Theme.fontUi,
            fontSize: `${font(12)}px`,
            color: Theme.goldCss,
            wordWrap: { width: cardW - 40 },
            align: 'center',
          },
        )
        .setOrigin(0.5, 0);
      y += 20;
    }

    this.add
      .text(cx, y, `${vehicle.name}   ·   ${stage.name}`, {
        fontFamily: Theme.fontBody,
        fontSize: `${font(14)}px`,
        color: Theme.mutedCss,
      })
      .setOrigin(0.5, 0);
    y += 20;

    // Driver Rank XP bar
    const rank = getDriverRank(getSaveSync().xp);
    const xpGained = this.results.xpGained ?? 0;
    const barW = Math.min(260, cardW - 80);
    const barBg = this.add.graphics();
    barBg.fillStyle(0x000000, 0.45);
    barBg.fillRoundedRect(cx - barW / 2, y, barW, 12, 6);
    barBg.fillStyle(0x00e5ff, 0.9);
    barBg.fillRoundedRect(cx - barW / 2 + 2, y + 2, Math.max(6, (barW - 4) * rank.pct), 8, 4);
    this.add
      .text(
        cx,
        y + 15,
        `LV ${rank.level} ${rank.title}  (+${xpGained} XP)`,
        {
          fontFamily: Theme.fontUi,
          fontSize: `${font(11)}px`,
          color: '#80deea',
        },
      )
      .setOrigin(0.5, 0);

    // Action row: 2x Coins bonus + Quick Upgrade (if affordable)
    const actionY = cardY + cardH / 2 - (compact ? 78 : 88);
    let doubled = false;
    const bonusCoins = Math.max(25, this.results.coins);
    const save = getSaveSync();
    const vProg = save.vehicles[this.results.vehicleId];
    const upKinds: UpgradeKind[] = ['engine', 'tires', 'suspension', 'awd', 'nitro'];
    let cheapest: { kind: UpgradeKind; cost: number; level: number } | null = null;
    if (vProg) {
      for (const k of upKinds) {
        const lvl = vProg[k] ?? 0;
        if (lvl >= MAX_UPGRADE_LEVEL) continue;
        const c = upgradeCost(k, lvl);
        if (save.coins >= c && (!cheapest || c < cheapest.cost)) {
          cheapest = { kind: k, cost: c, level: lvl };
        }
      }
    }

    const x2X = cheapest ? cx - 98 : cx;
    const x2Btn = addPill(this, x2X, actionY, `2X COINS (+${formatCoins(bonusCoins)})`, {
      tone: 'primary',
      fontSize: font(12),
      minWidth: 168,
      depth: 60,
      onClick: () => {
        if (doubled) return;
        doubled = true;
        x2Btn.setLabel('LOADING...');
        void (async () => {
          try {
            await showRewardedAd();
          } catch {
            /* never block reward */
          }
          const s = getSaveSync();
          s.coins += bonusCoins;
          void saveGame(s);
          if (!this.scene.isActive()) return;
          audioBus.playMilestone();
          coinsLine.setText(
            `${formatCoins(this.results.coins + bonusCoins)} coins (2X!)    ·    ${this.results.flips} flips`,
          );
          x2Btn.setLabel('2X CLAIMED!');
        })();
      },
    });

    if (cheapest && vProg) {
      const target = cheapest;
      let upgraded = false;
      const upBtn = addPill(
        this,
        cx + 104,
        actionY,
        `UP ${UPGRADE_LABELS[target.kind].toUpperCase()} (${formatCoins(target.cost)})`,
        {
          tone: 'secondary',
          fontSize: font(12),
          minWidth: 164,
          depth: 60,
          onClick: () => {
            if (upgraded) return;
            const s = getSaveSync();
            const vp = s.vehicles[this.results.vehicleId];
            if (!vp || s.coins < target.cost) return;
            upgraded = true;
            s.coins -= target.cost;
            vp[target.kind] = (vp[target.kind] ?? 0) + 1;
            void saveGame(s);
            audioBus.playPowerup();
            upBtn.setLabel(`${UPGRADE_LABELS[target.kind].toUpperCase()} LV ${vp[target.kind]}!`);
          },
        },
      );
    }

    const btnY = cardY + cardH / 2 - (compact ? 32 : 38);
    const hasNextCupRace =
      isCup &&
      cup &&
      !this.results.cupDnf &&
      !this.results.cupFinished &&
      (this.results.raceIndex ?? 0) + 1 < cup.stages.length;
    const primaryLabel = hasNextCupRace
      ? 'NEXT RACE'
      : isCup && this.results.cupDnf
        ? 'RETRY RACE'
        : isBoss && !this.results.bossDefeated
          ? 'REMATCH'
          : 'RETRY';
    // Shared by the primary button and the end-of-run popup RETRY
    const startRetry = () => {
      audioBus.playClick();
      if (hasNextCupRace && cup) {
        const nextIdx = (this.results.raceIndex ?? 0) + 1;
        this.scene.start('Race', {
          vehicleId: this.results.vehicleId,
          stageId: cup.stages[nextIdx],
          mode: 'cup',
          cupId: cup.id,
          raceIndex: nextIdx,
          cupPoints: this.results.cupPoints ?? 0,
        });
      } else if (isCup && cup && this.results.cupDnf) {
        this.scene.start('Race', {
          vehicleId: this.results.vehicleId,
          stageId: this.results.stageId,
          mode: 'cup',
          cupId: cup.id,
          raceIndex: this.results.raceIndex ?? 0,
          cupPoints: this.results.cupPoints ?? 0,
        });
      } else if (isBoss && this.results.bossId) {
        this.scene.start('Race', {
          vehicleId: this.results.vehicleId,
          stageId: this.results.stageId,
          mode: 'boss',
          bossId: this.results.bossId,
        });
      } else if (isDaily) {
        this.scene.start('Race', {
          vehicleId: this.results.vehicleId,
          stageId: this.results.stageId,
          mode: 'daily',
          dailyModifier: getTodayEvent().modifier.id,
        });
      } else {
        this.scene.start('Race', {
          vehicleId: this.results.vehicleId,
          stageId: this.results.stageId,
        });
      }
    };
    addPill(this, cx, btnY, primaryLabel, {
      tone: 'primary',
      fontSize: font(16),
      minWidth: 148,
      depth: 60,
      onClick: startRetry,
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

    if (this.results.showEndPopup) {
      this.showEndPopup(startRetry, isCup && !!this.results.cupDnf);
    }
  }

  /** Retry / Main Menu popup shown over the results after the end-of-run ad. */
  private showEndPopup(onRetry: () => void, isDnf: boolean): void {
    const ui = getUiLayout(this);
    const { width, height, compact, font } = ui;
    const cx = width / 2;
    const cy = height / 2;
    const cw = Math.min(380, width - 32);
    const ch = compact ? 210 : 230;

    const parts: Phaser.GameObjects.GameObject[] = [];
    const dim = this.add
      .rectangle(cx, cy, width, height, 0x000000, 0.7)
      .setDepth(300)
      .setInteractive();
    parts.push(dim);

    const card = this.add.graphics().setDepth(301);
    card.fillStyle(0x162b20, 0.98);
    card.fillRoundedRect(cx - cw / 2, cy - ch / 2, cw, ch, 18);
    card.lineStyle(2, 0xffd54f, 0.75);
    card.strokeRoundedRect(cx - cw / 2, cy - ch / 2, cw, ch, 18);
    parts.push(card);

    parts.push(
      this.add
        .text(cx, cy - ch / 2 + 22, isDnf ? 'DID NOT FINISH' : 'RUN OVER', {
          fontFamily: Theme.fontDisplay,
          fontSize: `${font(26)}px`,
          color: Theme.goldCss,
        })
        .setOrigin(0.5, 0)
        .setDepth(302),
    );
    parts.push(
      this.add
        .text(cx, cy - ch / 2 + 58, this.results.reason, {
          fontFamily: Theme.fontBody,
          fontSize: `${font(14)}px`,
          color: Theme.creamCss,
        })
        .setOrigin(0.5, 0)
        .setDepth(302),
    );
    parts.push(
      this.add
        .text(
          cx,
          cy - ch / 2 + 80,
          `${formatDistance(this.results.distance)}  ·  +${formatCoins(this.results.coins)} coins`,
          {
            fontFamily: Theme.fontUi,
            fontSize: `${font(13)}px`,
            color: '#b0bec5',
          },
        )
        .setOrigin(0.5, 0)
        .setDepth(302),
    );

    const retryBtn = addPill(this, cx, cy + 20, 'RETRY', {
      tone: 'primary',
      fontSize: font(17),
      minWidth: 210,
      depth: 310,
      onClick: onRetry,
    });
    const menuBtn = addPill(this, cx - 84, cy + ch / 2 - 38, 'MAIN MENU', {
      tone: 'secondary',
      fontSize: font(13),
      minWidth: 140,
      depth: 310,
      onClick: () => {
        audioBus.playClick();
        this.scene.start('Title');
      },
    });
    const detailsBtn = addPill(this, cx + 84, cy + ch / 2 - 38, 'DETAILS', {
      tone: 'ghost',
      fontSize: font(13),
      minWidth: 140,
      depth: 310,
      onClick: () => {
        audioBus.playClick();
        parts.forEach((p) => p.destroy());
        retryBtn.container.destroy();
        menuBtn.container.destroy();
        detailsBtn.container.destroy();
      },
    });
  }
}
