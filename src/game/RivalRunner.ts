import Phaser from 'phaser';
import type { CupRivalDef } from '../data/cups';
import type { StageDef } from '../data/stages';
import { getVehicle } from '../data/vehicles';
import { createVehicleArt } from './VehicleVisual';
import { sampleSlope } from '../physics/SurfaceMaterials';
import { Theme } from '../ui/theme';

/**
 * Live AI rival truck for Cup and Boss races.
 * Drives in a clean background passing lane with fair hill/hazard physics,
 * countdown hold, and overtake tracking so the player can draft, leap, and pass cleanly.
 */
export class RivalRunner {
  x: number;
  y: number;
  angle = 0;
  speed = 0;
  finished = false;
  finishTime = 0;
  readonly name: string;
  readonly color: number;
  readonly accent: number;

  /** Overtake state managed by RaceScene so each clean pass awards a bonus. */
  wasAheadOfPlayer: boolean;
  overtakeCooldown = 0;

  private body: Phaser.GameObjects.Container;
  private wheels: Phaser.GameObjects.Container[];
  private tag: Phaser.GameObjects.Text;
  private wheelBaseHalf: number;
  private axleDrop: number;
  private wheelRadius: number;
  private laneOffsetY: number;
  private effectiveBaseSpeed: number;
  private boostTimer = 0;
  private boostCooldown: number;
  private slowTimer = 0;
  private wheelSpin = 0;

  constructor(
    scene: Phaser.Scene,
    private def: CupRivalDef,
    startX: number,
    heightAt: (px: number) => number,
    options?: {
      scale?: number;
      laneOffsetY?: number;
      playerMaxSpeed?: number;
      playerStartX?: number;
    },
  ) {
    const scale = options?.scale ?? 0.88;
    this.laneOffsetY = options?.laneOffsetY ?? -6;
    this.name = def.name;
    this.color = def.color;
    this.accent = def.accent;

    // Base rival speed fairly off the player's actual vehicle maxSpeed so every mode
    // is competitive and upgrades / skilled driving reliably pay off.
    const playerCap = options?.playerMaxSpeed ?? 6.2;
    const fairnessCap = Math.max(3.8, playerCap * 0.94);
    this.effectiveBaseSpeed = Math.min(def.baseSpeed * 0.85, fairnessCap);

    const vDef = getVehicle(def.vehicleId);
    this.wheelBaseHalf = (vDef.wheelBase / 2) * scale;
    this.axleDrop = (vDef.chassisHeight * 0.35 + 8) * scale;
    this.wheelRadius = vDef.wheelRadius * scale;
    this.x = startX;
    this.y = heightAt(startX) - this.wheelRadius - this.axleDrop + this.laneOffsetY;
    this.boostCooldown = 8.5 + Math.random() * 5.0;
    this.wasAheadOfPlayer = startX > (options?.playerStartX ?? startX);

    const art = createVehicleArt(scene, vDef, this.x, this.y, scale, {
      color: def.color,
      accent: def.accent,
    });
    // Background passing lane: strictly behind player (depth 20/21) with wheels in front of rival body
    this.body = art.body.setDepth(15).setAlpha(0.92);
    this.wheels = art.wheels.map((w) => w.setDepth(16).setAlpha(0.92));

    const hexColor = `#${def.color.toString(16).padStart(6, '0')}`;
    this.tag = scene.add
      .text(this.x, this.y - 44, def.name, {
        fontFamily: Theme.fontUi,
        fontSize: '11px',
        color: '#ffffff',
        backgroundColor: hexColor,
        padding: { left: 5, right: 5, top: 2, bottom: 2 },
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(26);

    this.syncVisuals(heightAt, 0);
  }

  /** Hold rival cleanly on the starting grid during the 3-2-1-GO countdown. */
  holdAtStart(stage: StageDef, heightAt: (px: number) => number): void {
    this.speed = 0;
    const slope = sampleSlope(stage, this.x);
    this.angle = slope;
    this.syncVisuals(heightAt, 0);
  }

  /** Slow rival briefly when hitting mud pits, boulders, or lava on the track. */
  applyHazardSlow(durationSec = 1.1): void {
    this.slowTimer = Math.max(this.slowTimer, durationSec);
    this.speed *= 0.72;
  }

  /** Symmetric boost when a rival drives over a track boost pad. */
  applyBoostPad(durationSec = 1.0): void {
    this.boostTimer = Math.max(this.boostTimer, durationSec);
  }

  /** Smoothly recycle an endless-mode rival ahead of the camera so traffic stays lively. */
  relocate(newX: number, heightAt: (px: number) => number, playerX: number): void {
    this.x = newX;
    this.finished = false;
    this.overtakeCooldown = 0;
    this.slowTimer = 0;
    this.wasAheadOfPlayer = newX > playerX;
    this.speed = Math.max(2.4, this.effectiveBaseSpeed * 0.78);
    this.syncVisuals(heightAt, 0);
  }

  update(
    deltaSec: number,
    stage: StageDef,
    heightAt: (px: number) => number,
    playerX: number,
    finishX: number,
    elapsedSec: number,
  ): void {
    if (this.overtakeCooldown > 0) {
      this.overtakeCooldown = Math.max(0, this.overtakeCooldown - deltaSec);
    }
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - deltaSec);
    }

    const slope = sampleSlope(stage, this.x);
    const climb = Math.max(0, -Math.sin(slope));

    // Gentle, fair rubber-band: keep races close without slingshotting past the player
    const gap = playerX - this.x;
    const rubber = Phaser.Math.Clamp(gap / 520, -0.1, 0.1);

    this.boostCooldown -= deltaSec;
    if (this.boostCooldown <= 0) {
      this.boostTimer = 0.9;
      this.boostCooldown = 9.0 + Math.random() * 5.0;
    }
    const boosting = this.boostTimer > 0 && this.slowTimer <= 0;
    if (this.boostTimer > 0) this.boostTimer -= deltaSec;

    const hazardMult = this.slowTimer > 0 ? 0.68 : 1;
    const target =
      this.effectiveBaseSpeed *
      (1 + rubber) *
      (boosting ? 1.07 : 1) *
      (1 - climb * 0.52) *
      hazardMult;

    this.speed = Phaser.Math.Linear(
      this.speed,
      Math.max(1.8, target),
      Math.min(1, deltaSec * 2.4),
    );
    this.x += Math.cos(slope) * this.speed * deltaSec * 60;
    this.angle = Phaser.Math.Linear(this.angle, slope, Math.min(1, deltaSec * 10));

    if (!this.finished && this.x >= finishX) {
      this.finished = true;
      this.finishTime = elapsedSec;
    }

    this.syncVisuals(heightAt, this.speed * 0.11);
  }

  private syncVisuals(heightAt: (px: number) => number, spinDelta: number): void {
    this.y = heightAt(this.x) - this.wheelRadius - this.axleDrop + this.laneOffsetY;
    this.body.setPosition(this.x, this.y).setRotation(this.angle);
    this.wheelSpin += spinDelta;
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    const offsets = [
      { x: -this.wheelBaseHalf, y: this.axleDrop },
      { x: this.wheelBaseHalf, y: this.axleDrop },
    ];
    offsets.forEach((off, i) => {
      const w = this.wheels[i];
      if (!w) return;
      w.setPosition(
        this.x + off.x * cos - off.y * sin,
        this.y + off.x * sin + off.y * cos,
      );
      w.setRotation(this.wheelSpin);
    });
    this.tag.setPosition(this.x, this.y - 44);
  }

  destroy(): void {
    this.body.destroy(true);
    this.wheels.forEach((w) => w.destroy(true));
    this.tag.destroy();
  }
}
