import Phaser from 'phaser';
import { getSaveSync, saveGame, resetSave } from '../systems/SaveSystem';
import { formatCoins } from '../data/economy';
import { audioBus } from '../audio/AudioBus';
import { getDifficulty, type DifficultyId } from '../data/difficulty';
import { getUiLayout } from '../ui/layout';
import { Theme } from '../ui/theme';
import { addChip, addPill } from '../ui/widgets';
import { getVehicle } from '../data/vehicles';
import { createVehicleArt } from '../game/VehicleVisual';
import { getPaint } from '../data/paints';
import {
  canClaimDaily,
  ensureActiveMissions,
  nextDailyReward,
  todayKey,
} from '../systems/MissionSystem';
import { countClaimableTrophies, getDriverRank } from '../systems/TrophySystem';
import { getTodayEvent } from '../data/dailyEvents';

export class TitleScene extends Phaser.Scene {
  private launching = false;

  constructor() {
    super('Title');
  }

  create(): void {
    this.launching = false;
    const ui = getUiLayout(this);
    const { width, height, compact, font } = ui;
    const left = ui.contentLeft;
    const right = ui.contentRight;
    const top = ui.contentTop;
    const bottom = ui.contentBottom;
    const save = getSaveSync();
    if (!save.difficulty) save.difficulty = 'normal';
    if (save.autoDrive === undefined) save.autoDrive = false;
    audioBus.resume();
    audioBus.setMuted(save.muted, save.musicMuted);

    const bg = this.add.graphics();
    bg.fillGradientStyle(0x6ec6ee, 0x8ed0f2, 0xc8e8a0, 0x7dce6a, 1);
    bg.fillRect(0, 0, width, height);

    const sun = this.add.graphics();
    sun.fillStyle(0xfff6c8, 0.35);
    sun.fillCircle(right - 40, top + 36, 54);
    sun.fillStyle(0xffe08a, 0.9);
    sun.fillCircle(right - 40, top + 36, 34);

    const far = this.add.graphics();
    far.fillStyle(0x4f8f46, 0.55);
    far.beginPath();
    far.moveTo(0, height);
    for (let x = 0; x <= width; x += 18) {
      far.lineTo(x, height * 0.62 + Math.sin(x * 0.008) * 28);
    }
    far.lineTo(width, height);
    far.closePath();
    far.fillPath();

    const hills = this.add.graphics();
    hills.fillStyle(0x2d5a27, 1);
    hills.beginPath();
    hills.moveTo(0, height);
    for (let x = 0; x <= width; x += 16) {
      hills.lineTo(
        x,
        height * 0.7 + Math.sin(x * 0.012) * 28 + Math.sin(x * 0.004) * 36,
      );
    }
    hills.lineTo(width, height);
    hills.closePath();
    hills.fillPath();

    const def = getVehicle(save.selectedVehicleId);
    const paint = getPaint(save.vehicles[def.id]?.paintId);
    const paintOverride =
      paint.color !== null && paint.accent !== null
        ? { color: paint.color, accent: paint.accent }
        : undefined;
    const hillY =
      height * 0.7 +
      Math.sin(width * 0.68 * 0.012) * 28 +
      Math.sin(width * 0.68 * 0.004) * 36;
    const heroX = left + ui.contentWidth * 0.72;
    const art = createVehicleArt(
      this,
      def,
      heroX,
      hillY - 28,
      compact ? 1.15 : 1.45,
      paintOverride,
    );
    art.body.setDepth(8);
    art.wheels.forEach((w) => w.setDepth(9));
    this.tweens.add({
      targets: [art.body, ...art.wheels],
      y: '-=6',
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const colX = left + Math.min(220, ui.contentWidth * 0.28);
    const logoY = top + (compact ? 28 : 40);
    this.add
      .text(colX, logoY, 'HILLS RIDING', {
        fontFamily: Theme.fontDisplay,
        fontSize: `${font(compact ? 40 : 56)}px`,
        color: Theme.creamCss,
        stroke: '#1a2010',
        strokeThickness: compact ? 6 : 8,
      })
      .setOrigin(0.5);

    const rank = getDriverRank(save.xp);
    addChip(
      this,
      colX,
      logoY + (compact ? 34 : 46),
      `${formatCoins(save.coins)}  ·  LV ${rank.level} ${rank.title}`,
      {
        fontSize: font(14),
      },
    );

    const goScene = (key: string, data?: object) => {
      if (this.launching) return;
      this.launching = true;
      audioBus.resume();
      audioBus.playClick();
      this.scene.start(key, data);
    };

    const playY = logoY + (compact ? 74 : 92);
    const hasContinue = (save.runs ?? 0) > 0;
    const step = compact ? (hasContinue ? 40 : 46) : hasContinue ? 46 : 52;
    addPill(this, colX, playY, 'PLAY', {
      tone: 'primary',
      fontSize: font(compact ? 19 : 22),
      minWidth: 180,
      onClick: () => goScene('StageSelect'),
    });
    let nextY = playY + step;
    // AI Rival Cups + Trophies row (laid out from real pill widths so they never overlap)
    const claimable = countClaimableTrophies(save);
    const rowGap = 10;
    const cupsBtn = addPill(this, colX, nextY, 'CUPS', {
      tone: 'secondary',
      fontSize: font(compact ? 13 : 15),
      minWidth: 86,
      onClick: () => goScene('CupSelect'),
    });
    const trophyBtn = addPill(
      this,
      colX,
      nextY,
      claimable > 0 ? `TROPHIES (${claimable})` : 'TROPHIES',
      {
        tone: claimable > 0 ? 'primary' : 'secondary',
        fontSize: font(compact ? 12 : 13),
        minWidth: 96,
        onClick: () => goScene('Trophies'),
      },
    );
    {
      const w1 = cupsBtn.container.width;
      const w2 = trophyBtn.container.width;
      const total = w1 + rowGap + w2;
      const startX = Math.max(left + 4, colX - total / 2);
      cupsBtn.container.setX(startX + w1 / 2);
      trophyBtn.container.setX(startX + w1 + rowGap + w2 / 2);
    }
    if (claimable > 0) {
      this.tweens.add({
        targets: trophyBtn.container,
        scale: 1.05,
        duration: 540,
        yoyo: true,
        repeat: -1,
      });
    }
    nextY += step;
    if (hasContinue) {
      addPill(this, colX, nextY, 'CONTINUE', {
        tone: 'secondary',
        fontSize: font(compact ? 15 : 17),
        minWidth: 160,
        onClick: () =>
          goScene('Race', {
            vehicleId: save.selectedVehicleId,
            stageId: save.selectedStageId,
          }),
      });
      nextY += step;
    }
    addPill(this, colX, nextY, 'GARAGE', {
      tone: 'secondary',
      fontSize: font(compact ? 16 : 18),
      minWidth: 160,
      onClick: () => goScene('Garage'),
    });
    nextY += step;

    // Daily Reward Chest + Daily Featured Event row (real widths, zero overlap)
    const dailyReady = canClaimDaily(save.lastDailyClaim);
    const dailyInfo = nextDailyReward(save.dailyStreak);
    const ev = getTodayEvent();
    const dailyBtn = addPill(
      this,
      colX,
      nextY,
      dailyReady ? `CHEST +${dailyInfo.coins}` : `DAY ${Math.max(1, save.dailyStreak)} OK`,
      {
        tone: dailyReady ? 'primary' : 'ghost',
        fontSize: font(compact ? 11 : 12),
        minWidth: 92,
        enabled: dailyReady,
        onClick: () => {
          if (!canClaimDaily(save.lastDailyClaim)) return;
          const info = nextDailyReward(save.dailyStreak);
          save.coins += info.coins;
          save.dailyStreak = (save.dailyStreak ?? 0) + 1;
          save.lastDailyClaim = todayKey();
          void saveGame(save);
          audioBus.playMilestone();
          this.scene.restart();
        },
      },
    );
    const eventBtn = addPill(this, colX, nextY, `EVENT: ${ev.modifier.short}`, {
      tone: 'primary',
      fontSize: font(compact ? 11 : 12),
      minWidth: 100,
      onClick: () =>
        goScene('Race', {
          vehicleId: ev.vehicleId,
          stageId: ev.stageId,
          mode: 'daily',
          dailyModifier: ev.modifier.id,
        }),
    });
    {
      const w1 = dailyBtn.container.width;
      const w2 = eventBtn.container.width;
      const total = w1 + rowGap + w2;
      const startX = Math.max(left + 4, colX - total / 2);
      dailyBtn.container.setX(startX + w1 / 2);
      eventBtn.container.setX(startX + w1 + rowGap + w2 / 2);
    }
    if (dailyReady) {
      this.tweens.add({
        targets: dailyBtn.container,
        scale: 1.05,
        duration: 550,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Compact Active Missions card along the bottom-center/right
    const missions = ensureActiveMissions(save.missions);
    const mW = Math.min(280, ui.contentWidth * 0.42);
    const mH = compact ? 74 : 84;
    const mX = Math.min(right - mW / 2 - 4, heroX);
    const mY = bottom - mH / 2 - 6;
    const mPanel = this.add.graphics().setDepth(20);
    mPanel.fillStyle(0x102016, 0.84);
    mPanel.fillRoundedRect(mX - mW / 2, mY - mH / 2, mW, mH, 12);
    mPanel.lineStyle(1.5, 0xffd54f, 0.45);
    mPanel.strokeRoundedRect(mX - mW / 2, mY - mH / 2, mW, mH, 12);

    this.add
      .text(mX - mW / 2 + 10, mY - mH / 2 + 6, 'MISSIONS', {
        fontFamily: Theme.fontUi,
        fontSize: `${font(11)}px`,
        color: Theme.goldCss,
      })
      .setOrigin(0, 0)
      .setDepth(21);

    missions.forEach((m, idx) => {
      const ly = mY - mH / 2 + 23 + idx * (compact ? 16 : 19);
      this.add
        .text(
          mX - mW / 2 + 10,
          ly,
          `${m.label} (${Math.min(m.progress, m.target)}/${m.target})`,
          {
            fontFamily: Theme.fontBody,
            fontSize: `${font(11)}px`,
            color: '#e8f5e9',
          },
        )
        .setOrigin(0, 0)
        .setDepth(21);
      this.add
        .text(mX + mW / 2 - 10, ly, `+${m.reward}`, {
          fontFamily: Theme.fontUi,
          fontSize: `${font(11)}px`,
          color: Theme.goldCss,
        })
        .setOrigin(1, 0)
        .setDepth(21);
    });

    const diff = getDifficulty(save.difficulty);
    const toggleX = Math.min(right - 70, heroX + 40);
    const toggleTop = top + (compact ? 70 : 88);
    const diffBtn = addPill(this, toggleX, toggleTop, diff.label, {
      tone: 'secondary',
      fontSize: font(13),
      minWidth: 130,
      onClick: () => {
        const order: DifficultyId[] = ['easy', 'normal', 'hard', 'expert'];
        const cur = (save.difficulty ?? 'normal') as DifficultyId;
        const idx = Math.max(0, order.indexOf(cur));
        const next = order[(idx + 1) % order.length];
        save.difficulty = next;
        void saveGame(save);
        const d = getDifficulty(next);
        diffBtn.setLabel(d.label);
        diffHint.setText(d.blurb);
        audioBus.playClick();
      },
    });
    const driveBtn = addPill(
      this,
      toggleX,
      toggleTop + 48,
      save.autoDrive === true ? 'AUTO ON' : 'AUTO OFF',
      {
        tone: 'ghost',
        fontSize: font(13),
        minWidth: 130,
        onClick: () => {
          save.autoDrive = !save.autoDrive;
          void saveGame(save);
          driveBtn.setLabel(save.autoDrive ? 'AUTO ON' : 'AUTO OFF');
          audioBus.playClick();
        },
      },
    );
    const soundBtn = addPill(
      this,
      toggleX,
      toggleTop + 96,
      save.muted ? 'SOUND OFF' : 'SOUND ON',
      {
        tone: 'ghost',
        fontSize: font(13),
        minWidth: 130,
        onClick: () => {
          audioBus.resume();
          const muted = audioBus.toggleMute();
          save.muted = muted;
          save.musicMuted = muted;
          if (muted) audioBus.stopEngine();
          void saveGame(save);
          soundBtn.setLabel(muted ? 'SOUND OFF' : 'SOUND ON');
        },
      },
    );
    void driveBtn;
    void soundBtn;

    const diffHint = this.add
      .text(toggleX, toggleTop + 132, diff.blurb, {
        fontFamily: Theme.fontBody,
        fontSize: `${font(12)}px`,
        color: Theme.inkCss,
        wordWrap: { width: Math.min(420, ui.contentWidth * 0.4) },
        align: 'center',
      })
      .setOrigin(0.5);

    addPill(this, left + 78, bottom - 22, 'LEGAL', {
      tone: 'ghost',
      fontSize: font(12),
      onClick: () => {
        audioBus.playClick();
        this.scene.start('Legal');
      },
    });

    let resetArmed = false;
    let resetTimer: number | null = null;
    const resetText = this.add
      .text(right, top + 2, 'Reset Save', {
        fontFamily: Theme.fontBody,
        fontSize: `${font(12)}px`,
        color: '#12201899',
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', async () => {
        if (!resetArmed) {
          resetArmed = true;
          resetText.setText('Tap again to reset').setColor('#d32f2f');
          if (resetTimer) window.clearTimeout(resetTimer);
          resetTimer = window.setTimeout(() => {
            resetArmed = false;
            if (resetText.scene) {
              resetText.setText('Reset Save').setColor('#12201899');
            }
          }, 3000);
          audioBus.playClick();
          return;
        }
        if (resetTimer) window.clearTimeout(resetTimer);
        await resetSave();
        audioBus.playClick();
        this.scene.restart();
      });
  }
}
