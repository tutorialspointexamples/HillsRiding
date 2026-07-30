import Phaser from 'phaser';
import { VEHICLES } from '../data/vehicles';
import {
  UPGRADE_LABELS,
  MAX_UPGRADE_LEVEL,
  upgradeCost,
  type UpgradeKind,
} from '../data/upgrades';
import { getSaveSync, saveGame } from '../systems/SaveSystem';
import { formatCoins } from '../data/economy';
import { audioBus } from '../audio/AudioBus';
import { createVehicleArt } from '../game/VehicleVisual';

export class GarageScene extends Phaser.Scene {
  private vehicleIndex = 0;

  constructor() {
    super('Garage');
  }

  create(): void {
    const save = getSaveSync();
    this.vehicleIndex = Math.max(
      0,
      VEHICLES.findIndex((v) => v.id === save.selectedVehicleId),
    );
    this.draw();
  }

  private draw(): void {
    this.children.removeAll(true);
    const { width, height } = this.scale;
    const save = getSaveSync();
    const def = VEHICLES[this.vehicleIndex];
    const prog = save.vehicles[def.id] ?? {
      owned: true,
      engine: 0,
      tires: 0,
      suspension: 0,
      awd: 0,
    };
    prog.owned = true;
    save.vehicles[def.id] = prog;

    this.add.rectangle(0, 0, width, height, 0x15241c).setOrigin(0);
    this.add.rectangle(0, 0, width, 70, 0x1f3328).setOrigin(0);

    this.add
      .text(width / 2, 34, 'GARAGE', {
        fontFamily: 'Georgia, serif',
        fontSize: '36px',
        color: '#f0e6c8',
      })
      .setOrigin(0.5);
    this.add
      .text(width - 28, 34, `${formatCoins(save.coins)} coins`, {
        fontFamily: 'Arial Black',
        fontSize: '18px',
        color: '#ffe066',
      })
      .setOrigin(1, 0.5);

    const px = width * 0.26;
    const py = height * 0.4;

    this.add.ellipse(px, py + 52, 220, 30, 0x000000, 0.28);

    // Same art as in race
    const preview = createVehicleArt(this, def, px, py, 1.55);
    preview.body.setDepth(10);
    preview.wheels.forEach((w) => w.setDepth(9));

    this.add
      .text(px, py - 130, def.name, {
        fontFamily: 'Arial Black',
        fontSize: '26px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.add
      .text(px, py - 98, def.description, {
        fontFamily: 'Arial',
        fontSize: '14px',
        color: '#c8d8c0',
        wordWrap: { width: 300 },
        align: 'center',
      })
      .setOrigin(0.5);

    const owned = !!prog.owned;
    const selected = save.selectedVehicleId === def.id;

    if (!owned) {
      this.add
        .text(px, py + 100, `Unlock: ${formatCoins(def.unlockCost)}`, {
          fontFamily: 'Arial Black',
          fontSize: '18px',
          color: '#ffaa66',
        })
        .setOrigin(0.5);
      this.btn(px, py + 145, 'BUY', () => {
        if (save.coins >= def.unlockCost) {
          save.coins -= def.unlockCost;
          prog.owned = true;
          save.selectedVehicleId = def.id;
          void saveGame(save);
          audioBus.playCoin();
          this.draw();
        } else {
          audioBus.playClick();
        }
      });
    } else {
      // Browsing an owned vehicle selects it automatically
      if (!selected) {
        save.selectedVehicleId = def.id;
        void saveGame(save);
      }

      this.add
        .text(px, py + 100, 'SELECTED — ready to race', {
          fontFamily: 'Arial Black',
          fontSize: '15px',
          color: '#4caf60',
        })
        .setOrigin(0.5);

      this.btn(
        px,
        py + 145,
        'RACE',
        () => {
          save.selectedVehicleId = def.id;
          void saveGame(save);
          audioBus.playClick();
          this.scene.start('StageSelect');
        },
        '#8bc34a',
      );
    }

    this.btn(px - 110, height - 42, '< PREV', () => {
      this.vehicleIndex = (this.vehicleIndex - 1 + VEHICLES.length) % VEHICLES.length;
      audioBus.playClick();
      this.draw();
    });
    this.btn(px + 110, height - 42, 'NEXT >', () => {
      this.vehicleIndex = (this.vehicleIndex + 1) % VEHICLES.length;
      audioBus.playClick();
      this.draw();
    });

    const kinds: UpgradeKind[] = ['engine', 'tires', 'suspension', 'awd'];
    let uy = 110;
    this.add
      .text(width * 0.55, 88, 'UPGRADES', {
        fontFamily: 'Arial Black',
        fontSize: '22px',
        color: '#f0e6c8',
      })
      .setOrigin(0, 0.5);

    if (!owned) {
      this.add
        .text(width * 0.55, 130, 'Buy this vehicle to upgrade it.', {
          fontFamily: 'Arial',
          fontSize: '15px',
          color: '#889988',
        })
        .setOrigin(0, 0);
    }

    for (const kind of kinds) {
      const level = prog[kind];
      const cost = upgradeCost(kind, level);
      this.add
        .text(width * 0.55, uy, `${UPGRADE_LABELS[kind]}  Lv ${level}/${MAX_UPGRADE_LEVEL}`, {
          fontFamily: 'Arial',
          fontSize: '17px',
          color: owned ? '#ffffff' : '#666666',
        })
        .setOrigin(0, 0.5);

      for (let i = 0; i < MAX_UPGRADE_LEVEL; i++) {
        this.add.rectangle(
          width * 0.55 + i * 14,
          uy + 22,
          10,
          8,
          owned && i < level ? 0x4caf60 : 0x333333,
        );
      }

      const canBuy =
        owned && level < MAX_UPGRADE_LEVEL && save.coins >= cost && Number.isFinite(cost);
      const costLabel = level >= MAX_UPGRADE_LEVEL ? 'MAX' : formatCoins(cost);
      this.btn(
        width * 0.9,
        uy,
        costLabel,
        () => {
          if (!canBuy) return;
          save.coins -= cost;
          prog[kind] = level + 1;
          void saveGame(save);
          audioBus.playClick();
          this.draw();
        },
        canBuy ? '#f0e6c8' : '#555555',
      );
      uy += 70;
    }

    this.btn(width - 70, height - 42, 'BACK', () => {
      audioBus.playClick();
      this.scene.start('Title');
    });
  }

  private btn(
    x: number,
    y: number,
    label: string,
    onClick: () => void,
    bg = '#f0e6c8',
  ): void {
    const t = this.add
      .text(x, y, label, {
        fontFamily: 'Arial Black',
        fontSize: '15px',
        color: '#1a2a1a',
        backgroundColor: bg,
        padding: { x: 14, y: 8 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    t.on('pointerdown', onClick);
  }
}
