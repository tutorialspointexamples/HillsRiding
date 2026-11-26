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
import { PAINTS, getPaint } from '../data/paints';
import { TUNING_PARTS } from '../data/parts';
import { EXHAUST_TRAILS } from '../data/trails';
import { computeDriveStats } from '../physics/VehicleFactory';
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

  /** Shrinks a text object horizontally so it never spills past its cell. */
  private fitText(t: Phaser.GameObjects.Text, maxW: number): void {
    if (maxW > 0 && t.width > maxW) t.setScale(Math.max(0.55, maxW / t.width));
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
      nitro: 0,
      paintId: 'stock',
    };
    prog.owned = true;
    prog.nitro = prog.nitro ?? 0;
    prog.paintId = prog.paintId ?? 'stock';
    save.vehicles[def.id] = prog;

    const owned = !!prog.owned;
    const selected = save.selectedVehicleId === def.id;
    if (owned && !selected) {
      // Browsing an owned vehicle selects it automatically
      save.selectedVehicleId = def.id;
      void saveGame(save);
    }

    this.add.rectangle(0, 0, width, height, Theme.ink).setOrigin(0);
    const headerH = compact ? 44 : 56;
    const footerH = Math.max(48, ui.touchMin * 0.75);
    this.add.rectangle(0, top, width, headerH, Theme.panel).setOrigin(0);
    const headerY = top + headerH / 2;
    const footerY = bottom - footerH / 2;
    const bodyTop = top + headerH + 8;
    const bodyBottom = footerY - footerH / 2 - 8;
    const bodyH = Math.max(120, bodyBottom - bodyTop);
    const zoneCY = bodyTop + bodyH / 2;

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

    // ---- Three non-overlapping zones: vehicle card | customize | upgrades ----
    const gap = compact ? 8 : 12;
    const pad = compact ? 8 : 10;
    const availW = right - left;
    const cardW = Math.round(Math.min(compact ? 240 : 290, availW * 0.3));
    const custW = Math.round(Math.min(compact ? 226 : 270, availW * 0.28));
    const cardX0 = left;
    const custX0 = cardX0 + cardW + gap;
    const upX0 = custX0 + custW + gap;
    const upW = right - upX0;

    // ---------- Zone 1: Vehicle card (name, description, art, stats) ----------
    const cardCX = cardX0 + cardW / 2;
    addPanel(this, cardCX, zoneCY, cardW, bodyH);
    const cardInnerW = cardW - pad * 2;

    const nameText = this.add
      .text(cardCX, bodyTop + pad, def.name, {
        fontFamily: 'Arial Black',
        fontSize: `${font(compact ? 16 : 19)}px`,
        color: '#ffffff',
        align: 'center',
        wordWrap: { width: cardInnerW },
      })
      .setOrigin(0.5, 0)
      .setDepth(21);
    const descText = this.add
      .text(cardCX, nameText.y + nameText.height + 2, def.description, {
        fontFamily: 'Arial',
        fontSize: `${font(compact ? 11 : 12)}px`,
        color: '#c8d8c0',
        wordWrap: { width: cardInnerW },
        align: 'center',
      })
      .setOrigin(0.5, 0)
      .setDepth(21);

    // Stat bars own the bottom band of the card
    const dStats = computeDriveStats(def, prog);
    const wingBonus = prog.partId === 'turbo_wing' ? 0.25 : 0;
    const statRows = [
      { label: 'SPD', pct: Math.min(1, dStats.maxSpeed / 16), col: 0x00e5ff },
      { label: 'GRIP', pct: Math.min(1, dStats.tireF / 2.2), col: 0x69f0ae },
      { label: 'CLIMB', pct: Math.min(1, dStats.climbAssist / 1.8), col: 0xffab40 },
      { label: 'AIR', pct: Math.min(1, dStats.airControl / 0.025 + wingBonus), col: 0xe040fb },
    ];
    const rowStep = compact ? 14 : 16;
    const statBandH = rowStep * 2;
    const statTop = bodyBottom - pad - statBandH;
    const colW = (cardInnerW - 10) / 2;
    const barG = this.add.graphics().setDepth(20);
    statRows.forEach((sr, idx) => {
      const sc = idx % 2;
      const srow = Math.floor(idx / 2);
      const sx = cardX0 + pad + sc * (colW + 10);
      const sy = statTop + rowStep / 2 + srow * rowStep;
      this.add
        .text(sx, sy, sr.label, {
          fontFamily: Theme.fontUi,
          fontSize: `${compact ? 10 : 11}px`,
          color: '#b0bec5',
        })
        .setOrigin(0, 0.5)
        .setDepth(21);
      const bx = sx + 44;
      const bw = Math.max(24, colW - 48);
      barG.fillStyle(0x000000, 0.45);
      barG.fillRoundedRect(bx, sy - 4, bw, 8, 4);
      barG.fillStyle(sr.col, 0.92);
      barG.fillRoundedRect(bx + 1, sy - 3, Math.max(4, (bw - 2) * sr.pct), 6, 3);
    });

    // Vehicle art lives in the band between description and stats; scale fits the band
    const h = def.chassisHeight;
    const wr = def.wheelRadius;
    const artTop = descText.y + descText.height + 4;
    const artBottom = statTop - 6;
    const artBandH = Math.max(40, artBottom - artTop);
    const artCY = artTop + artBandH / 2;
    // Local extent of the art: roughly -(1.45h + 22) (cabin/driver) to (0.45h + 1.15wr) (wheel bottoms)
    const artSpanH = 1.9 * h + 1.15 * wr + 22;
    const artCenterLocal = (0.45 * h + 1.15 * wr - (1.45 * h + 22)) / 2;
    const artCap = compact ? 1.05 : bodyH >= 260 ? 1.6 : 1.25;
    const artScale = Phaser.Math.Clamp(
      Math.min(artCap, artBandH / artSpanH, cardInnerW / (def.chassisWidth * 1.25)),
      0.55,
      artCap,
    );
    const curPaint = getPaint(prog.paintId);
    const paintOverride =
      curPaint.color !== null && curPaint.accent !== null
        ? { color: curPaint.color, accent: curPaint.accent }
        : undefined;
    const preview = createVehicleArt(
      this,
      def,
      cardCX,
      artCY - artCenterLocal * artScale,
      artScale,
      paintOverride,
    );
    preview.body.setDepth(10);
    preview.wheels.forEach((w) => w.setDepth(11));

    // ---------- Zone 2: Customize (paint, tuning parts, exhaust trails) ----------
    const custCX = custX0 + custW / 2;
    addPanel(this, custCX, zoneCY, custW, bodyH);
    const custL = custX0 + pad;
    const custInnerW = custW - pad * 2;
    this.add
      .text(custL, bodyTop + pad, 'CUSTOMIZE', {
        fontFamily: 'Arial Black',
        fontSize: `${font(compact ? 13 : 15)}px`,
        color: '#f0e6c8',
      })
      .setOrigin(0, 0);

    if (owned) {
      addChip(this, custX0 + custW - pad, bodyTop + pad + 12, 'SELECTED', {
        fontSize: font(10),
        originX: 1,
      });

      // Use the extra height on roomy layouts so the customize column doesn't look empty
      const roomy = !compact && bodyH >= 260;
      const r = roomy ? 13 : compact ? 9 : 10;
      const boxH = roomy ? 30 : compact ? 20 : 22;
      const cellGap = roomy ? 6 : 4;
      const cols = 4;
      const cellW = Math.floor((custInnerW - cellGap * (cols - 1)) / cols);
      const secGap = roomy ? 26 : compact ? 10 : 16;
      const labelStyle = {
        fontFamily: Theme.fontUi,
        fontSize: `${roomy ? 11 : compact ? 9 : 10}px`,
        color: '#90a4ae',
      };
      const cellX = (idx: number): number =>
        custL + (idx % cols) * (cellW + cellGap) + cellW / 2;
      const cellY = (rowStart: number, idx: number): number =>
        rowStart + Math.floor(idx / cols) * (boxH + cellGap) + boxH / 2;

      let cy = bodyTop + pad + (compact ? 22 : 26);

      // Paint swatches
      this.add.text(custL, cy, 'PAINT', labelStyle).setOrigin(0, 0);
      const paintY = cy + 14 + r;
      const ownedPaints = save.ownedPaints ?? ['stock'];
      const swatchGap = Math.min(
        compact ? 28 : 32,
        Math.floor((custInnerW - 2 * r) / Math.max(1, PAINTS.length - 1)),
      );
      PAINTS.forEach((p, idx) => {
        const sx = custL + r + idx * swatchGap;
        const isOwned = ownedPaints.includes(p.id);
        const isPicked = (prog.paintId ?? 'stock') === p.id;
        const fillCol = p.color ?? def.color;
        const ring = this.add
          .circle(sx, paintY, r, fillCol, isOwned ? 1 : 0.45)
          .setStrokeStyle(
            isPicked ? 3 : 2,
            isPicked ? 0xffd54f : isOwned ? 0xffffff : 0x607d8b,
            1,
          )
          .setInteractive({ useHandCursor: true })
          .setDepth(30);
        if (!isOwned) {
          this.add
            .text(sx, paintY, `${p.cost}`, {
              fontFamily: Theme.fontUi,
              fontSize: '8px',
              color: '#ffffff',
              stroke: '#000000',
              strokeThickness: 3,
            })
            .setOrigin(0.5)
            .setDepth(31);
        }
        ring.on('pointerdown', () => {
          if (isOwned) {
            prog.paintId = p.id;
            void saveGame(save);
            audioBus.playClick();
            this.draw();
          } else if (save.coins >= p.cost) {
            save.coins -= p.cost;
            save.ownedPaints = Array.from(new Set([...ownedPaints, p.id]));
            prog.paintId = p.id;
            void saveGame(save);
            audioBus.playPowerup();
            this.draw();
          } else {
            audioBus.playClick();
          }
        });
      });
      cy = paintY + r + secGap;

      // Tuning parts grid
      this.add.text(custL, cy, 'TUNING PART', labelStyle).setOrigin(0, 0);
      const partRowY = cy + 14;
      const ownedParts = save.ownedParts ?? ['none'];
      TUNING_PARTS.forEach((pt, idx) => {
        const tx = cellX(idx);
        const ty = cellY(partRowY, idx);
        const isOwned = ownedParts.includes(pt.id);
        const isPicked = (prog.partId ?? 'none') === pt.id;
        const box = this.add
          .rectangle(
            tx,
            ty,
            cellW,
            boxH,
            isPicked ? pt.color : 0x162b20,
            isOwned ? 0.95 : 0.55,
          )
          .setStrokeStyle(isPicked ? 2 : 1, isPicked ? 0xffd54f : 0x90a4ae, 0.9)
          .setInteractive({ useHandCursor: true })
          .setDepth(30);
        const partLabel = this.add
          .text(tx, ty, isOwned ? pt.short : `${pt.short} ${pt.cost}`, {
            fontFamily: Theme.fontUi,
            fontSize: `${roomy ? 10 : compact ? 8 : 9}px`,
            color: '#ffffff',
          })
          .setOrigin(0.5)
          .setDepth(31);
        this.fitText(partLabel, cellW - 6);
        box.on('pointerdown', () => {
          if (isOwned) {
            prog.partId = pt.id;
            void saveGame(save);
            audioBus.playClick();
            this.draw();
          } else if (save.coins >= pt.cost) {
            save.coins -= pt.cost;
            save.ownedParts = Array.from(new Set([...ownedParts, pt.id]));
            prog.partId = pt.id;
            void saveGame(save);
            audioBus.playPowerup();
            this.draw();
          } else {
            audioBus.playClick();
          }
        });
      });
      cy = partRowY + Math.ceil(TUNING_PARTS.length / cols) * (boxH + cellGap) - cellGap + secGap;

      // Exhaust flame trail grid
      this.add.text(custL, cy, 'EXHAUST TRAIL', labelStyle).setOrigin(0, 0);
      const trailRowY = cy + 14;
      const ownedTrails = save.ownedTrails ?? ['classic'];
      EXHAUST_TRAILS.forEach((tr, idx) => {
        const tx = cellX(idx);
        const ty = cellY(trailRowY, idx);
        const isOwned = ownedTrails.includes(tr.id);
        const isPicked = (prog.trailId ?? 'classic') === tr.id;
        const box = this.add
          .rectangle(
            tx,
            ty,
            cellW,
            boxH,
            isPicked ? tr.tints[0] : 0x162b20,
            isOwned ? 0.9 : 0.5,
          )
          .setStrokeStyle(isPicked ? 2 : 1, isPicked ? 0xffd54f : 0x90a4ae, 0.85)
          .setInteractive({ useHandCursor: true })
          .setDepth(30);
        const trailLabel = this.add
          .text(tx, ty, isOwned ? tr.short : `${tr.short} ${tr.cost}`, {
            fontFamily: Theme.fontUi,
            fontSize: `${roomy ? 10 : compact ? 8 : 9}px`,
            color: isPicked && tr.id === 'plasma' ? '#102016' : '#ffffff',
          })
          .setOrigin(0.5)
          .setDepth(31);
        this.fitText(trailLabel, cellW - 6);
        box.on('pointerdown', () => {
          if (isOwned) {
            prog.trailId = tr.id;
            void saveGame(save);
            audioBus.playClick();
            this.draw();
          } else if (save.coins >= tr.cost) {
            save.coins -= tr.cost;
            save.ownedTrails = Array.from(new Set([...ownedTrails, tr.id]));
            prog.trailId = tr.id;
            void saveGame(save);
            audioBus.playPowerup();
            this.draw();
          } else {
            audioBus.playClick();
          }
        });
      });
    } else {
      this.add
        .text(custCX, zoneCY - 12, `Unlock: ${formatCoins(def.unlockCost)}`, {
          fontFamily: 'Arial Black',
          fontSize: '18px',
          color: '#ffaa66',
          align: 'center',
        })
        .setOrigin(0.5);
      this.add
        .text(custCX, zoneCY + 12, 'Buy this vehicle to customize it.', {
          fontFamily: 'Arial',
          fontSize: `${font(12)}px`,
          color: '#889988',
          align: 'center',
          wordWrap: { width: custInnerW },
        })
        .setOrigin(0.5, 0);
    }

    // ---------- Zone 3: Upgrades (label, pips, cost button per row) ----------
    const upCX = upX0 + upW / 2;
    addPanel(this, upCX, zoneCY, upW, bodyH);
    const upL = upX0 + pad;
    const upR = right - pad;
    this.add
      .text(upL, bodyTop + pad, 'UPGRADES', {
        fontFamily: 'Arial Black',
        fontSize: `${font(compact ? 13 : 15)}px`,
        color: '#f0e6c8',
      })
      .setOrigin(0, 0);

    let rowStart = bodyTop + pad + (compact ? 22 : 26);
    if (!owned) {
      this.add
        .text(upL, rowStart - 2, 'Buy this vehicle to upgrade it.', {
          fontFamily: 'Arial',
          fontSize: `${font(12)}px`,
          color: '#889988',
          wordWrap: { width: upW - pad * 2 },
        })
        .setOrigin(0, 0);
      rowStart += 18;
    }

    const kinds: UpgradeKind[] = ['engine', 'tires', 'suspension', 'awd', 'nitro'];
    const roomyUp = !compact && bodyH >= 260;
    const rowH = Math.max(
      34,
      Math.min(roomyUp ? 70 : 54, Math.floor((bodyBottom - pad - rowStart) / kinds.length)),
    );
    const costX = upR - 36; // pill centre (minWidth 72)
    const pipSpan = costX - 42 - upL; // pips end before the pill's left edge
    const pipStep = Math.max(5, Math.min(12, Math.floor(pipSpan / MAX_UPGRADE_LEVEL)));

    kinds.forEach((kind, i) => {
      const rowTop = rowStart + i * rowH;
      const level = prog[kind];
      const cost = upgradeCost(kind, level);
      const label = this.add
        .text(upL, rowTop, `${UPGRADE_LABELS[kind]}  Lv ${level}/${MAX_UPGRADE_LEVEL}`, {
          fontFamily: 'Arial',
          fontSize: `${font(roomyUp ? 16 : compact ? 12 : 14)}px`,
          color: owned ? '#ffffff' : '#666666',
        })
        .setOrigin(0, 0);
      this.fitText(label, pipSpan);

      // Pips sit directly under their own row label
      const pipY = rowTop + 24;
      for (let p = 0; p < MAX_UPGRADE_LEVEL; p++) {
        this.add.rectangle(
          upL + p * pipStep + (pipStep - 3) / 2,
          pipY,
          pipStep - 3,
          7,
          owned && p < level ? 0x4caf60 : 0x333333,
        );
      }

      const canBuy =
        owned && level < MAX_UPGRADE_LEVEL && save.coins >= cost && Number.isFinite(cost);
      const costLabel = level >= MAX_UPGRADE_LEVEL ? 'MAX' : formatCoins(cost);
      addPill(this, costX, rowTop + rowH / 2 - 2, costLabel, {
        tone: canBuy ? 'secondary' : 'ghost',
        fontSize: font(compact ? 11 : roomyUp ? 15 : 13),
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
    });

    // ---------- Footer: buy / race, prev / next, back ----------
    if (!owned) {
      addPill(this, (left + right) / 2, footerY, 'BUY', {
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
