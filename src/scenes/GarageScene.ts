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
import { getUiLayout } from '../ui/layout';
import { Theme } from '../ui/theme';
import { addChip, addPanel, addPill } from '../ui/widgets';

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
    const ui = getUiLayout(this);
    const { width, height, font, compact } = ui;
    const left = ui.contentLeft;
    const right = ui.contentRight;
    const top = ui.contentTop;
    const bottom = ui.contentBottom;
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

    this.add.rectangle(0, 0, width, height, Theme.ink).setOrigin(0);
    const headerH = compact ? 44 : 56;
    const footerH = Math.max(48, ui.touchMin * 0.75);
    this.add.rectangle(0, top, width, headerH, Theme.panel).setOrigin(0);
    const headerY = top + headerH / 2;
    const footerY = bottom - footerH / 2;
    const bodyTop = top + headerH + 8;
    const bodyBottom = footerY - footerH / 2 - 8;

    this.add
      .text((left + right) / 2, headerY, 'GARAGE', {
        fontFamily: Theme.fontDisplay,
        fontSize: `${font(compact ? 28 : 34)}px`,
        color: Theme.creamCss,
      })
      .setOrigin(0.5);
    addChip(this, right, headerY, `${formatCoins(save.coins)}`, {
      fontSize: font(15),
      originX: 1,
    });

    const cardW = Math.min(320, ui.contentWidth * 0.34);
    const cardH = Math.min(compact ? 240 : 280, Math.max(180, bodyBottom - bodyTop - 8));
    const px = left + cardW / 2;
    const py = bodyTop + cardH / 2;
    addPanel(this, px, py, cardW, cardH);

    this.add.ellipse(px, py + 36, Math.min(200, cardW - 48), 26, 0x000000, 0.28);

    const previewScale = compact ? 1.05 : 1.25;
    const preview = createVehicleArt(this, def, px, py + 8, previewScale);
    preview.body.setDepth(10);
    preview.wheels.forEach((w) => w.setDepth(9));

    this.add
      .text(px, py - cardH / 2 + 22, def.name, {
        fontFamily: 'Arial Black',
        fontSize: `${font(20)}px`,
        color: '#ffffff',
        align: 'center',
        wordWrap: { width: cardW - 28 },
      })
      .setOrigin(0.5, 0);
    this.add
      .text(px, py - cardH / 2 + 48, def.description, {
        fontFamily: 'Arial',
        fontSize: `${font(13)}px`,
        color: '#c8d8c0',
        wordWrap: { width: cardW - 36 },
        align: 'center',
      })
      .setOrigin(0.5, 0);

    const owned = !!prog.owned;
    const selected = save.selectedVehicleId === def.id;

    if (!owned) {
      this.add
        .text(px, bodyBottom - 36, `Unlock: ${formatCoins(def.unlockCost)}`, {
          fontFamily: 'Arial Black',
          fontSize: '18px',
          color: '#ffaa66',
        })
        .setOrigin(0.5);
      addPill(this, px, footerY, 'BUY', {
        tone: 'primary',
        fontSize: font(14),
        onClick: () => {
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
        },
      });
    } else {
      // Browsing an owned vehicle selects it automatically
      if (!selected) {
        save.selectedVehicleId = def.id;
        void saveGame(save);
      }

      addChip(this, px, py + cardH / 2 - 22, 'SELECTED', {
        fontSize: font(12),
      });

      addPill(this, (left + right) / 2, footerY, 'RACE', {
        tone: 'primary',
        fontSize: font(18),
        minWidth: 160,
        depth: 80,
        onClick: () => {
          save.selectedVehicleId = def.id;
          void saveGame(save);
          audioBus.playClick();
          this.scene.start('StageSelect');
        },
      });
    }

    addPill(this, left + 64, footerY, 'PREV', {
      tone: 'secondary',
      fontSize: font(14),
      minWidth: 88,
      depth: 80,
      onClick: () => {
        this.vehicleIndex = (this.vehicleIndex - 1 + VEHICLES.length) % VEHICLES.length;
        audioBus.playClick();
        this.draw();
      },
    });
    addPill(this, left + 168, footerY, 'NEXT', {
      tone: 'secondary',
      fontSize: font(14),
      minWidth: 88,
      depth: 80,
      onClick: () => {
        this.vehicleIndex = (this.vehicleIndex + 1) % VEHICLES.length;
        audioBus.playClick();
        this.draw();
      },
    });

    const kinds: UpgradeKind[] = ['engine', 'tires', 'suspension', 'awd'];
    const upX = left + cardW + 36;
    const costX = right - 56;
    let uy = bodyTop + 48;
    const rowH = 58;
    this.add
      .text(upX, bodyTop + 4, 'UPGRADES', {
        fontFamily: 'Arial Black',
        fontSize: `${font(18)}px`,
        color: '#f0e6c8',
      })
      .setOrigin(0, 0);

    if (!owned) {
      this.add
        .text(upX, bodyTop + 26, 'Buy this vehicle to upgrade it.', {
          fontFamily: 'Arial',
          fontSize: `${font(13)}px`,
          color: '#889988',
        })
        .setOrigin(0, 0);
    }

    for (const kind of kinds) {
      const level = prog[kind];
      const cost = upgradeCost(kind, level);
      this.add
        .text(upX, uy, `${UPGRADE_LABELS[kind]}  Lv ${level}/${MAX_UPGRADE_LEVEL}`, {
          fontFamily: 'Arial',
          fontSize: `${font(15)}px`,
          color: owned ? '#ffffff' : '#666666',
        })
        .setOrigin(0, 0.5);

      const pips = Math.min(MAX_UPGRADE_LEVEL, Math.floor((costX - upX - 90) / 12));
      for (let i = 0; i < pips; i++) {
        this.add.rectangle(
          upX + i * 12,
          uy + 16,
          8,
          7,
          owned && i < level ? 0x4caf60 : 0x333333,
        );
      }

      const canBuy =
        owned && level < MAX_UPGRADE_LEVEL && save.coins >= cost && Number.isFinite(cost);
      const costLabel = level >= MAX_UPGRADE_LEVEL ? 'MAX' : formatCoins(cost);
      const pill = addPill(this, costX, uy, costLabel, {
        tone: canBuy ? 'secondary' : 'ghost',
        fontSize: font(13),
        minWidth: 72,
        enabled: canBuy,
        onClick: () => {
          if (!canBuy) return;
          save.coins -= cost;
          prog[kind] = level + 1;
          void saveGame(save);
          audioBus.playClick();
          this.draw();
        },
      });
      void pill;
      uy += rowH;
    }

    addPill(this, right - 64, footerY, 'BACK', {
      tone: 'secondary',
      fontSize: font(16),
      minWidth: 120,
      depth: 80,
      onClick: () => {
        audioBus.playClick();
        this.scene.start('Title');
      },
    });
  }
}
