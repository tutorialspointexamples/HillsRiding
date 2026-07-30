import Phaser from 'phaser';
import { STAGES, canUnlockStage } from '../data/stages';
import { getSaveSync, saveGame } from '../systems/SaveSystem';
import { formatCoins, formatDistance } from '../data/economy';
import { audioBus } from '../audio/AudioBus';
import {
  FUEL_CAN_BONUS,
  MAX_EQUIPPED_CANS,
  clampEquipped,
  fuelCanCost,
} from '../data/supplies';
import type { DifficultyId } from '../data/difficulty';

function isDarkColor(hex: number): boolean {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  return (r * 299 + g * 587 + b * 114) / 1000 < 140;
}

export class StageSelectScene extends Phaser.Scene {
  constructor() {
    super('StageSelect');
  }

  create(): void {
    const { width, height } = this.scale;
    const save = getSaveSync();

    // Auto-grant stages unlocked by distance records
    let dirty = false;
    for (const stage of STAGES) {
      if (save.ownedStages.includes(stage.id)) continue;
      const check = canUnlockStage(
        stage,
        save.ownedStages,
        save.bestDistance,
        save.coins,
      );
      if (check.unlocked && check.reason === 'distance') {
        save.ownedStages.push(stage.id);
        dirty = true;
      }
      if (stage.unlockCost === 0 && !save.ownedStages.includes(stage.id)) {
        save.ownedStages.push(stage.id);
        dirty = true;
      }
    }
    if (dirty) void saveGame(save);

    this.add.rectangle(0, 0, width, height, 0x121c16).setOrigin(0);
    this.add.rectangle(0, 0, width, 64, 0x1f3328).setOrigin(0);

    this.add
      .text(width / 2, 32, 'SELECT STAGE', {
        fontFamily: 'Georgia, serif',
        fontSize: '36px',
        color: '#f0e6c8',
      })
      .setOrigin(0.5);
    this.add
      .text(width - 28, 32, `${formatCoins(save.coins)} coins`, {
        fontFamily: 'Arial Black',
        fontSize: '18px',
        color: '#ffe066',
      })
      .setOrigin(1, 0.5);

    // 2×2 grid — leave room for fuel supply bar above nav
    const cols = 2;
    const rowCount = 2;
    const topPad = 72;
    const bottomPad = 118;
    const sidePad = 36;
    const gapX = 22;
    const gapY = 16;
    const areaW = width - sidePad * 2;
    const areaH = height - topPad - bottomPad;
    const cardW = (areaW - gapX) / cols;
    const cardH = (areaH - gapY) / rowCount;
    const startX = sidePad + cardW / 2;
    const startY = topPad + cardH / 2;

    STAGES.forEach((stage, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);
      const owned = save.ownedStages.includes(stage.id);
      const best = save.bestDistance[stage.id] ?? 0;
      const gate = canUnlockStage(
        stage,
        save.ownedStages,
        save.bestDistance,
        save.coins,
      );

      const fill = owned ? stage.skyBottom : 0x3a3a3a;
      const dark = isDarkColor(fill);
      const titleColor = owned ? (dark ? '#f5f0e6' : '#1a1a1a') : '#cccccc';
      const descColor = owned ? (dark ? '#d8d0c4' : '#333333') : '#999999';
      const metaColor = owned ? (dark ? '#c8e8c0' : '#1a3a1a') : '#bbbbbb';
      const playColor = owned ? (dark ? '#7dffa0' : '#1a5a20') : '#8a3010';

      const card = this.add
        .rectangle(x, y, cardW, cardH, fill, 1)
        .setStrokeStyle(4, owned ? stage.accent : 0x666666)
        .setInteractive({ useHandCursor: true });

      const left = x - cardW / 2 + 22;
      const top = y - cardH / 2 + 22;

      this.add.text(left, top, stage.name, {
        fontFamily: 'Arial Black',
        fontSize: '32px',
        color: titleColor,
      });
      this.add.text(left, top + 44, stage.description, {
        fontFamily: 'Arial',
        fontSize: '18px',
        color: descColor,
        wordWrap: { width: cardW - 44 },
      });

      if (owned) {
        this.add.text(left, y + cardH / 2 - 48, `Best: ${formatDistance(best)}`, {
          fontFamily: 'Arial',
          fontSize: '18px',
          color: metaColor,
        });
        this.add
          .text(x + cardW / 2 - 22, y + cardH / 2 - 48, 'PLAY', {
            fontFamily: 'Arial Black',
            fontSize: '22px',
            color: playColor,
          })
          .setOrigin(1, 0);
        card.on('pointerdown', () => {
          save.selectedStageId = stage.id;
          void saveGame(save);
          audioBus.playClick();
          let vehicleId = save.selectedVehicleId;
          const v = save.vehicles[vehicleId];
          if (!v?.owned) {
            const ownedEntry = Object.entries(save.vehicles).find(
              ([, p]) => p.owned,
            );
            if (!ownedEntry) {
              this.scene.start('Garage');
              return;
            }
            vehicleId = ownedEntry[0];
            save.selectedVehicleId = vehicleId;
            void saveGame(save);
          }
          this.scene.start('Race', {
            vehicleId,
            stageId: stage.id,
          });
        });
      } else {
        const prevBest = stage.prevStageId
          ? (save.bestDistance[stage.prevStageId] ?? 0)
          : 0;
        const need = stage.unlockPrevDistance;
        const progress =
          stage.prevStageId && need > 0
            ? `Prog ${Math.floor(prevBest)}/${need} m`
            : gate.reason;
        this.add.text(left, y + cardH / 2 - 70, progress, {
          fontFamily: 'Arial',
          fontSize: '16px',
          color: metaColor,
          wordWrap: { width: cardW - 44 },
        });
        this.add.text(
          left,
          y + cardH / 2 - 42,
          `Buy ${formatCoins(stage.unlockCost)}`,
          {
            fontFamily: 'Arial Black',
            fontSize: '20px',
            color:
              save.coins >= stage.unlockCost
                ? dark
                  ? '#7dffa0'
                  : '#2e7d32'
                : '#ff8866',
          },
        );
        card.on('pointerdown', () => {
          const again = canUnlockStage(
            stage,
            save.ownedStages,
            save.bestDistance,
            save.coins,
          );
          if (again.unlocked && again.reason === 'distance') {
            save.ownedStages.push(stage.id);
            void saveGame(save);
            audioBus.playCoin();
            this.scene.restart();
            return;
          }
          if (save.coins >= stage.unlockCost) {
            save.coins -= stage.unlockCost;
            if (!save.ownedStages.includes(stage.id)) {
              save.ownedStages.push(stage.id);
            }
            void saveGame(save);
            audioBus.playCoin();
            this.scene.restart();
          } else {
            audioBus.playClick();
          }
        });
      }
    });

    this.drawSupplyBar(width, height, save);

    this.navBtn(90, height - 36, 'GARAGE', () => {
      audioBus.playClick();
      this.scene.start('Garage');
    });
    this.navBtn(width - 90, height - 36, 'BACK', () => {
      audioBus.playClick();
      this.scene.start('Title');
    });
  }

  private drawSupplyBar(
    width: number,
    height: number,
    save: ReturnType<typeof getSaveSync>,
  ): void {
    const y = height - 78;
    const cost = fuelCanCost((save.difficulty ?? 'normal') as DifficultyId);
    save.fuelCans = save.fuelCans ?? 0;
    save.fuelCansEquipped = clampEquipped(
      save.fuelCans,
      save.fuelCansEquipped ?? 0,
    );

    this.add
      .rectangle(width / 2, y, width - 48, 44, 0x1a2c22, 0.95)
      .setStrokeStyle(2, 0x3d5a45);

    this.add
      .text(
        40,
        y,
        `Cans ${save.fuelCans}  ·  Equip ${save.fuelCansEquipped}/${MAX_EQUIPPED_CANS} (+${save.fuelCansEquipped * FUEL_CAN_BONUS} fuel)`,
        {
          fontFamily: 'Arial',
          fontSize: '15px',
          color: '#e8f0e0',
        },
      )
      .setOrigin(0, 0.5);

    const mk = (
      x: number,
      label: string,
      color: string,
      cb: () => void,
    ) => {
      this.add
        .text(x, y, label, {
          fontFamily: 'Arial Black',
          fontSize: '14px',
          color: '#1a2a1a',
          backgroundColor: color,
          padding: { x: 10, y: 6 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', cb);
    };

    mk(width - 320, '−', '#f0e6c8', () => {
      save.fuelCansEquipped = clampEquipped(
        save.fuelCans,
        save.fuelCansEquipped - 1,
      );
      void saveGame(save);
      audioBus.playClick();
      this.scene.restart();
    });
    mk(width - 250, '+', '#f0e6c8', () => {
      save.fuelCansEquipped = clampEquipped(
        save.fuelCans,
        save.fuelCansEquipped + 1,
      );
      void saveGame(save);
      audioBus.playClick();
      this.scene.restart();
    });
    mk(width - 130, `BUY ${cost}`, '#ffe066', () => {
      if (save.coins >= cost) {
        save.coins -= cost;
        save.fuelCans += 1;
        if (save.fuelCansEquipped < MAX_EQUIPPED_CANS) {
          save.fuelCansEquipped = clampEquipped(
            save.fuelCans,
            save.fuelCansEquipped + 1,
          );
        }
        void saveGame(save);
        audioBus.playCoin();
        this.scene.restart();
      } else {
        audioBus.playClick();
      }
    });
  }

  private navBtn(x: number, y: number, label: string, cb: () => void): void {
    this.add
      .text(x, y, label, {
        fontFamily: 'Arial Black',
        fontSize: '16px',
        color: '#1a2a1a',
        backgroundColor: '#f0e6c8',
        padding: { x: 16, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', cb);
  }
}
