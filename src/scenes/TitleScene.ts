import Phaser from 'phaser';
import { getSaveSync, saveGame, resetSave } from '../systems/SaveSystem';
import { formatCoins } from '../data/economy';
import { audioBus } from '../audio/AudioBus';
import { getDifficulty, type DifficultyId } from '../data/difficulty';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    const { width, height } = this.scale;
    const save = getSaveSync();
    if (!save.difficulty) save.difficulty = 'normal';
    audioBus.setMuted(save.muted, save.musicMuted);

    const bg = this.add.graphics();
    bg.fillGradientStyle(0x1a3a2a, 0x1a3a2a, 0x3d6b4a, 0x2a5040, 1);
    bg.fillRect(0, 0, width, height);

    const hills = this.add.graphics();
    hills.fillStyle(0x2d5a27, 1);
    hills.beginPath();
    hills.moveTo(0, height);
    for (let x = 0; x <= width; x += 16) {
      hills.lineTo(
        x,
        height * 0.58 + Math.sin(x * 0.012) * 36 + Math.sin(x * 0.004) * 50,
      );
    }
    hills.lineTo(width, height);
    hills.closePath();
    hills.fillPath();

    const hillY =
      height * 0.58 +
      Math.sin(width * 0.72 * 0.012) * 36 +
      Math.sin(width * 0.72 * 0.004) * 50;
    const car = this.add.container(width * 0.72, hillY - 22);
    car.add(this.add.rectangle(0, 0, 70, 22, 0xe8a838));
    car.add(this.add.rectangle(-4, -18, 34, 16, 0x2a2a2a));
    car.add(this.add.circle(-4, -28, 7, 0xffe0b0));
    car.add(this.add.circle(-22, 16, 14, 0x222222));
    car.add(this.add.circle(22, 16, 14, 0x222222));
    this.tweens.add({
      targets: car,
      y: car.y - 5,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.add
      .text(width / 2, height * 0.16, 'HILLS RIDING', {
        fontFamily: 'Georgia, Times New Roman, serif',
        fontSize: '64px',
        color: '#f5ecd4',
        stroke: '#1a2010',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, height * 0.27, `Coins: ${formatCoins(save.coins)}`, {
        fontFamily: 'Arial Black, Arial',
        fontSize: '22px',
        color: '#ffe066',
      })
      .setOrigin(0.5);

    this.makeButton(width / 2, height * 0.38, 'PLAY', () => {
      audioBus.playClick();
      audioBus.resume();
      if (!save.muted) audioBus.startMusic();
      this.scene.start('StageSelect');
    });
    this.makeButton(width / 2, height * 0.465, 'GARAGE', () => {
      audioBus.playClick();
      this.scene.start('Garage');
    });

    if (save.autoDrive === undefined) save.autoDrive = true;

    const diff = getDifficulty(save.difficulty);
    const diffHint = this.add
      .text(width / 2, height * 0.59, diff.blurb, {
        fontFamily: 'Arial',
        fontSize: '12px',
        color: '#c8d8c0',
      })
      .setOrigin(0.5);

    this.makeButton(
      width / 2,
      height * 0.55,
      `DIFFICULTY: ${diff.label}`,
      (btn) => {
        const order: DifficultyId[] = ['easy', 'normal', 'hard', 'expert'];
        const cur = (save.difficulty ?? 'normal') as DifficultyId;
        const idx = Math.max(0, order.indexOf(cur));
        const next = order[(idx + 1) % order.length];
        save.difficulty = next;
        void saveGame(save);
        const d = getDifficulty(next);
        btn.setText(`DIFFICULTY: ${d.label}`);
        diffHint.setText(d.blurb);
        audioBus.playClick();
      },
    );

    this.makeButton(
      width / 2,
      height * 0.64,
      save.autoDrive !== false ? 'AUTO-DRIVE: ON' : 'AUTO-DRIVE: OFF',
      (btn) => {
        save.autoDrive = !(save.autoDrive !== false);
        void saveGame(save);
        btn.setText(save.autoDrive ? 'AUTO-DRIVE: ON' : 'AUTO-DRIVE: OFF');
        audioBus.playClick();
      },
    );

    this.makeButton(
      width / 2,
      height * 0.73,
      save.muted ? 'SOUND: OFF' : 'SOUND: ON',
      (btn) => {
        save.muted = !save.muted;
        save.musicMuted = save.muted;
        audioBus.setMuted(save.muted, save.musicMuted);
        if (!save.muted) {
          audioBus.resume();
          audioBus.startMusic();
        } else {
          audioBus.stopMusic();
          audioBus.stopEngine();
        }
        void saveGame(save);
        btn.setText(save.muted ? 'SOUND: OFF' : 'SOUND: ON');
        audioBus.playClick();
      },
    );

    this.makeButton(width / 2, height * 0.82, 'LEGAL & PRIVACY', () => {
      audioBus.playClick();
      this.scene.start('Legal');
    });

    const reset = this.add
      .text(width - 24, height - 20, 'Reset Save', {
        fontFamily: 'Arial',
        fontSize: '13px',
        color: '#ffffff66',
      })
      .setOrigin(1, 1)
      .setInteractive({ useHandCursor: true });
    reset.on('pointerdown', async () => {
      await resetSave();
      audioBus.playClick();
      this.scene.restart();
    });
  }

  private makeButton(
    x: number,
    y: number,
    label: string,
    onClick: (t: Phaser.GameObjects.Text) => void,
  ): Phaser.GameObjects.Text {
    const t = this.add
      .text(x, y, label, {
        fontFamily: 'Arial Black, Arial',
        fontSize: '22px',
        color: '#1a2a1a',
        backgroundColor: '#f0e6c8',
        padding: { x: 28, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    t.on('pointerover', () => t.setStyle({ backgroundColor: '#fff6dc' }));
    t.on('pointerout', () => t.setStyle({ backgroundColor: '#f0e6c8' }));
    t.on('pointerdown', () => onClick(t));
    return t;
  }
}
