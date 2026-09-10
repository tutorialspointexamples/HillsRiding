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

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    const ui = getUiLayout(this);
    const { width, height, compact, font } = ui;
    const left = ui.contentLeft;
    const right = ui.contentRight;
    const top = ui.contentTop;
    const bottom = ui.contentBottom;
    const save = getSaveSync();
    if (!save.difficulty) save.difficulty = 'normal';
    if (save.autoDrive === undefined) save.autoDrive = true;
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
    const hillY =
      height * 0.7 +
      Math.sin(width * 0.68 * 0.012) * 28 +
      Math.sin(width * 0.68 * 0.004) * 36;
    const heroX = left + ui.contentWidth * 0.72;
    const art = createVehicleArt(this, def, heroX, hillY - 28, compact ? 1.15 : 1.45);
    art.body.setDepth(8);
    art.wheels.forEach((w) => w.setDepth(7));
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

    addChip(this, colX, logoY + (compact ? 36 : 48), formatCoins(save.coins), {
      fontSize: font(16),
    });

    const playY = logoY + (compact ? 86 : 108);
    const step = compact ? 48 : 58;
    addPill(this, colX, playY, 'PLAY', {
      tone: 'primary',
      fontSize: font(compact ? 20 : 24),
      minWidth: 180,
      onClick: () => {
        audioBus.resume();
        audioBus.playClick();
        this.scene.start('StageSelect');
      },
    });
    let nextY = playY + step;
    if ((save.runs ?? 0) > 0) {
      addPill(this, colX, nextY, 'CONTINUE', {
        tone: 'secondary',
        fontSize: font(compact ? 15 : 17),
        minWidth: 160,
        onClick: () => {
          audioBus.resume();
          audioBus.playClick();
          this.scene.start('Race', {
            vehicleId: save.selectedVehicleId,
            stageId: save.selectedStageId,
          });
        },
      });
      nextY += step;
    }
    addPill(this, colX, nextY, 'GARAGE', {
      tone: 'secondary',
      fontSize: font(compact ? 16 : 18),
      minWidth: 160,
      onClick: () => {
        audioBus.playClick();
        this.scene.start('Garage');
      },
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
      save.autoDrive !== false ? 'AUTO ON' : 'AUTO OFF',
      {
        tone: 'ghost',
        fontSize: font(13),
        minWidth: 130,
        onClick: () => {
          save.autoDrive = !(save.autoDrive !== false);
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

    this.add
      .text(right, top + 2, 'Reset Save', {
        fontFamily: Theme.fontBody,
        fontSize: `${font(12)}px`,
        color: '#12201899',
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', async () => {
        await resetSave();
        audioBus.playClick();
        this.scene.restart();
      });
  }
}
