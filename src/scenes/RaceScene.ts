import Phaser from 'phaser';
import { getVehicle } from '../data/vehicles';
import { getStage, STAGES } from '../data/stages';
import { getSaveSync, saveGame } from '../systems/SaveSystem';
import {
  createVehicle,
  destroyVehicle,
  syncVehicleVisuals,
  CAT_GROUND,
  CAT_PICKUP,
  CAT_VEHICLE,
  type VehicleRuntime,
} from '../physics/VehicleFactory';
import { VehicleController } from '../physics/VehicleController';
import { TerrainGenerator } from '../physics/TerrainGenerator';
import { PedalControls } from '../ui/PedalControls';
import { HudOverlay } from '../ui/HudOverlay';
import { drawSkyBackground } from '../ui/SkyBackground';
import { audioBus } from '../audio/AudioBus';
import { airTimeBonus, distanceBonusCoins } from '../data/economy';
import { getDifficulty } from '../data/difficulty';
import type { DifficultyDef } from '../data/difficulty';
import { setTerrainGapsEnabled } from '../physics/SurfaceMaterials';
import { FUEL_CAN_BONUS, clampEquipped } from '../data/supplies';

interface RaceData {
  vehicleId: string;
  stageId: string;
}

interface Pickup {
  type: 'coin' | 'fuel';
  body: MatterJS.BodyType;
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  taken: boolean;
}

export class RaceScene extends Phaser.Scene {
  private vehicle!: VehicleRuntime;
  private controller!: VehicleController;
  private terrain!: TerrainGenerator;
  private pedals!: PedalControls;
  private hud!: HudOverlay;
  private stageId = 'green_hills';
  private vehicleId = 'trail_buggy';
  private fuel = 100;
  private fuelMax = 100;
  private runCoins = 0;
  private startX = 0;
  private ended = false;
  private paused = false;
  private airTime = 0;
  private flips = 0;
  private lastAngle = 0;
  private rotAccum = 0;
  private fuelEmptyTimer = 0;
  private invertTimer = 0;
  private pickups: Pickup[] = [];
  private nextFuelX = 480;
  private nextCoinX = 380;
  private pauseOverlay: Phaser.GameObjects.Container | null = null;
  private crashArmed = false;
  private dust!: Phaser.GameObjects.Particles.ParticleEmitter;
  private collisionHandler: ((event: {
    pairs: { bodyA: MatterJS.BodyType; bodyB: MatterJS.BodyType }[];
  }) => void) | null = null;
  private pauseKeysBound = false;
  private difficulty!: DifficultyDef;
  private stallTimer = 0;

  constructor() {
    super('Race');
  }

  init(data: RaceData): void {
    this.vehicleId = data?.vehicleId ?? getSaveSync().selectedVehicleId;
    this.stageId = data?.stageId ?? getSaveSync().selectedStageId;
  }

  create(): void {
    const stage = getStage(this.stageId);
    const def = getVehicle(this.vehicleId);
    const save = getSaveSync();
    const progress = save.vehicles[def.id] ?? {
      owned: true,
      engine: 0,
      tires: 0,
      suspension: 0,
      awd: 0,
    };

    this.ended = false;
    this.paused = false;
    this.runCoins = 0;
    this.airTime = 0;
    this.flips = 0;
    this.rotAccum = 0;
    this.fuelEmptyTimer = 0;
    this.invertTimer = 0;
    this.stallTimer = 0;
    this.pickups = [];
    this.nextFuelX = 480;
    this.nextCoinX = 380;

    this.difficulty = getDifficulty(save.difficulty);
    setTerrainGapsEnabled(this.difficulty.enableGaps);

    const equipped = clampEquipped(
      save.fuelCans ?? 0,
      save.fuelCansEquipped ?? 0,
    );
    if (equipped > 0) {
      save.fuelCans = Math.max(0, (save.fuelCans ?? 0) - equipped);
      save.fuelCansEquipped = clampEquipped(save.fuelCans, equipped);
      void saveGame(save);
    }
    const canBonus = equipped * FUEL_CAN_BONUS;
    this.fuelMax = stage.fuelStart * this.difficulty.fuelStartMult + canBonus;
    this.fuel = this.fuelMax;
    this.crashArmed = false;

    // Ensure world is live after pause→restart
    this.matter.world.resume();
    this.matter.world.setGravity(0, stage.gravityY);
    drawSkyBackground(this, stage);

    this.terrain = new TerrainGenerator(this, stage, CAT_GROUND);
    this.terrain.update(250);

    const spawnX = 180;
    const surfaceY = this.terrain.heightAt(spawnX);
    this.startX = spawnX;

    this.vehicle = createVehicle(this, def, progress, spawnX, surfaceY);
    this.controller = new VehicleController(this.vehicle, this.matter.body);
    this.controller.minX = spawnX - 40;
    this.controller.setDifficulty(this.difficulty);
    this.controller.crashedLanding = false;
    // Immediate upright pin before first physics tick
    this.matter.body.setAngle(this.vehicle.chassis, 0);
    this.matter.body.setVelocity(this.vehicle.chassis, { x: 0, y: 0 });
    this.matter.body.setAngularVelocity(this.vehicle.chassis, 0);
    syncVehicleVisuals(this.vehicle, (px) => this.terrain.heightAt(px));

    this.dust = this.add.particles(0, 0, 'pixel', {
      speed: { min: 30, max: 80 },
      angle: { min: 150, max: 210 },
      scale: { start: 3, end: 0 },
      alpha: { start: 0.4, end: 0 },
      lifespan: 400,
      frequency: 35,
      tint: stage.groundDeep,
      emitting: false,
    });
    this.dust.setDepth(18);

    this.pedals = new PedalControls(this);
    this.hud = new HudOverlay(this);
    this.hud.onPause = () => this.togglePause();

    if (equipped > 0) {
      this.hud.setTip(
        `${this.difficulty.label}: +${canBonus} start fuel from cans`,
      );
      this.time.delayedCall(2800, () => this.hud.setTip(''));
    } else if (!save.tutorialDone) {
      this.hud.setTip(
        `${this.difficulty.label}: Earn coins · Buy fuel cans for Cave / Lunar`,
      );
      this.time.delayedCall(7000, () => {
        this.hud.setTip('');
        save.tutorialDone = true;
        void saveGame(save);
      });
    } else {
      this.hud.setTip(this.difficulty.label);
      this.time.delayedCall(2200, () => this.hud.setTip(''));
    }

    this.cameras.main.setBounds(-200, -600, 200000, 2400);
    this.cameras.main.startFollow(this.vehicle.visual, true, 0.14, 0.14);
    this.cameras.main.setFollowOffset(-150, 40);

    this.collisionHandler = (event) => {
      for (const pair of event.pairs) {
        this.handleCollision(pair.bodyA, pair.bodyB);
      }
    };
    this.matter.world.on('collisionstart', this.collisionHandler);

    this.time.delayedCall(2000, () => {
      this.crashArmed = true;
    });

    audioBus.startEngine();
    if (!this.pauseKeysBound) {
      this.input.keyboard?.on('keydown-ESC', this.onPauseKey, this);
      this.input.keyboard?.on('keydown-P', this.onPauseKey, this);
      this.pauseKeysBound = true;
    }
  }

  private onPauseKey = (): void => {
    this.togglePause();
  };

  update(_t: number, dt: number): void {
    if (this.ended || this.paused) return;
    const deltaSec = Math.min(dt / 1000, 0.05);
    const stage = getStage(this.stageId);

    this.pedals.update();
    // Block gas when out of fuel
    const canGas = this.fuel > 0 && this.pedals.gas;
    const wantJump = this.pedals.consumeJump();
    this.controller.setInputs(canGas, this.pedals.brake, wantJump);

    const x = this.vehicle.chassis.position.x;
    const friction = this.terrain.frictionAt(x);
    this.controller.update(
      deltaSec,
      friction,
      (px) => this.terrain.heightAt(px),
      stage,
    );
    syncVehicleVisuals(this.vehicle, (px) => this.terrain.heightAt(px));
    this.terrain.update(x);

    // Dust
    if (this.controller.isGrounded() && canGas && this.controller.speed() > 1) {
      const w = this.vehicle.wheelSprites[0];
      this.dust.setPosition(w.x, w.y + 2);
      this.dust.emitting = true;
    } else {
      this.dust.emitting = false;
    }

    // Fuel: burns harder on higher difficulty
    if (!this.controller.isSettling()) {
      const drain = stage.fuelDrain * this.difficulty.fuelDrainMult;
      let burn = drain * this.vehicle.def.fuelBurn * 0.2;
      if (canGas) burn = drain * this.vehicle.def.fuelBurn;
      else if (this.controller.speed() < 0.35) burn *= 0.25;
      else burn *= 0.45;
      this.fuel = Math.max(0, this.fuel - burn * deltaSec);
    }

    if (this.fuel <= 0) {
      this.controller.setInputs(false, this.pedals.brake, wantJump);
      if (this.controller.speed() < 0.5) {
        this.fuelEmptyTimer += deltaSec;
        if (this.fuelEmptyTimer > this.difficulty.fuelEmptySec) {
          this.endRun('Out of fuel!');
        }
      }
    } else {
      this.fuelEmptyTimer = 0;
    }

    // Air flips
    if (!this.controller.isGrounded()) {
      this.airTime += deltaSec;
      const ang = this.vehicle.chassis.angle;
      let d = ang - this.lastAngle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.rotAccum += Math.abs(d);
      if (this.rotAccum > Math.PI * 2) {
        this.flips += 1;
        this.rotAccum -= Math.PI * 2;
        this.runCoins += 40;
      }
      this.lastAngle = ang;
    } else {
      this.lastAngle = this.vehicle.chassis.angle;
      this.rotAccum = 0;
    }

    // Bad landing crash (Hard+)
    if (this.controller.crashedLanding) {
      this.controller.crashedLanding = false;
      this.endRun('Crashed landing!');
      return;
    }

    // Flip fail — stricter on higher difficulty
    if (this.crashArmed && !this.controller.isSettling()) {
      const inverted = this.controller.isInverted();
      if (
        inverted &&
        this.controller.speed() < this.difficulty.flipSpeedMax
      ) {
        this.invertTimer += deltaSec;
        if (this.invertTimer > this.difficulty.flipFailSec) {
          this.endRun('Flipped!');
        }
      } else {
        this.invertTimer = Math.max(0, this.invertTimer - deltaSec * 1.4);
      }
    }

    // Stalled on a steep climb (Normal+)
    if (
      this.difficulty.stallFailSec > 0 &&
      this.crashArmed &&
      !this.controller.isSettling() &&
      this.controller.isGrounded() &&
      this.controller.lastClimb > 0.42 &&
      this.controller.speed() < 0.45 &&
      this.fuel > 0
    ) {
      this.stallTimer += deltaSec;
      if (this.stallTimer > this.difficulty.stallFailSec) {
        this.endRun('Stalled on the hill!');
      }
    } else {
      this.stallTimer = Math.max(0, this.stallTimer - deltaSec);
    }

    // Fell into a gap / off the world
    if (this.vehicle.chassis.position.y > 920) {
      this.endRun('Fell!');
    }

    this.spawnPickups(x);
    this.collectPickupsNearby();
    this.cleanupPickups(x);

    // Distance in meters (world units / 8)
    const distance = Math.max(0, (x - this.startX) / 8);
    this.hud.update(distance, this.runCoins, this.fuel, this.fuelMax);
    audioBus.updateEngine(this.controller.speed(), canGas ? 1 : 0);

    const look = Phaser.Math.Clamp(this.vehicle.chassis.velocity.x * 6, -20, 180);
    this.cameras.main.setFollowOffset(-110 - look, 40);
  }

  private handleCollision(a: MatterJS.BodyType, b: MatterJS.BodyType): void {
    const labels = [a.label, b.label];
    if (labels.includes('chassis') && labels.includes('ground')) {
      this.controller.markGrounded();
    }
  }

  /** Reliable pickup collection by distance (sensors are flaky with small chassis). */
  private collectPickupsNearby(): void {
    const cx = this.vehicle.chassis.position.x;
    const cy = this.vehicle.chassis.position.y;
    for (const p of this.pickups) {
      if (p.taken) continue;
      const dx = p.x - cx;
      const dy = p.y - cy;
      if (dx * dx + dy * dy < 55 * 55) {
        p.taken = true;
        if (p.type === 'coin') {
          this.runCoins += 15;
          audioBus.playCoin();
        } else {
          this.fuel = Math.min(this.fuelMax, this.fuel + 52);
          audioBus.playFuel();
        }
        this.matter.world.remove(p.body);
        p.sprite.destroy();
      }
    }
    this.pickups = this.pickups.filter((p) => !p.taken);
  }

  private spawnPickups(cameraX: number): void {
    const stage = getStage(this.stageId);
    while (this.nextCoinX < cameraX + 1100) {
      if (this.nextCoinX > 350 && Math.random() < stage.coinDensity) {
        this.addPickup('coin', this.nextCoinX);
      }
      this.nextCoinX += 50 + Math.random() * 40;
    }
    while (this.nextFuelX < cameraX + 1100) {
      this.addPickup('fuel', this.nextFuelX);
      this.nextFuelX += stage.fuelSpacing * (0.75 + Math.random() * 0.3);
    }
  }

  private addPickup(type: 'coin' | 'fuel', x: number): void {
    const y = this.terrain.heightAt(x) - (type === 'coin' ? 42 : 50);
    const body = this.matter.add.circle(x, y, type === 'coin' ? 16 : 18, {
      isStatic: true,
      isSensor: true,
      label: `pickup_${type}`,
      collisionFilter: { category: CAT_PICKUP, mask: CAT_VEHICLE },
    }) as MatterJS.BodyType;
    const sprite = this.add
      .image(x, y, type === 'coin' ? 'coin' : 'fuel')
      .setDepth(15)
      .setScale(type === 'coin' ? 1.2 : 1.05);
    this.tweens.add({
      targets: sprite,
      y: y - 8,
      duration: 650,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.pickups.push({ type, body, sprite, x, y, taken: false });
  }

  private cleanupPickups(cameraX: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      if (p.x < cameraX - 800) {
        this.matter.world.remove(p.body);
        p.sprite.destroy();
        this.pickups.splice(i, 1);
      }
    }
  }

  private togglePause(): void {
    if (this.ended) return;
    this.paused = !this.paused;
    if (this.paused) {
      this.pedals?.clearInputs();
      this.matter.world.pause();
      this.showPause();
    } else {
      this.pedals?.clearInputs();
      this.matter.world.resume();
      this.pauseOverlay?.destroy(true);
      this.pauseOverlay = null;
    }
  }

  private showPause(): void {
    const { width, height } = this.scale;
    const bg = this.add
      .rectangle(width / 2, height / 2, width, height, 0x000000, 0.6)
      .setScrollFactor(0);
    const title = this.add
      .text(width / 2, height / 2 - 90, 'PAUSED', {
        fontFamily: 'Arial Black',
        fontSize: '42px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0);
    const resume = this.menuBtn(width / 2, height / 2 - 10, 'RESUME', () =>
      this.togglePause(),
    );
    const restart = this.menuBtn(width / 2, height / 2 + 55, 'RESTART', () => {
      this.pedals?.clearInputs();
      this.matter.world.resume();
      this.cleanupRace();
      this.scene.restart({ vehicleId: this.vehicleId, stageId: this.stageId });
    });
    const quit = this.menuBtn(width / 2, height / 2 + 120, 'QUIT', () => {
      this.pedals?.clearInputs();
      this.matter.world.resume();
      this.cleanupRace();
      this.scene.start('Title');
    });
    this.pauseOverlay = this.add
      .container(0, 0, [bg, title, resume, restart, quit])
      .setDepth(200);
  }

  private menuBtn(
    x: number,
    y: number,
    label: string,
    cb: () => void,
  ): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, label, {
        fontFamily: 'Arial Black',
        fontSize: '22px',
        color: '#1a2a1a',
        backgroundColor: '#f0e6c8',
        padding: { x: 22, y: 12 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', cb);
  }

  private endRun(reason: string): void {
    if (this.ended) return;
    this.ended = true;
    this.dust.emitting = false;
    if (reason !== 'Out of fuel!') audioBus.playCrash();
    audioBus.stopEngine();
    this.cameras.main.shake(250, 0.008);

    const x = this.vehicle.chassis.position.x;
    const distance = Math.max(0, (x - this.startX) / 8);
    const bonus =
      Math.floor(
        (distanceBonusCoins(distance) + airTimeBonus(this.airTime, this.flips)) *
          this.difficulty.coinMult,
      );
    const totalCoins = Math.floor(this.runCoins * this.difficulty.coinMult) + bonus;

    const save = getSaveSync();
    save.coins += totalCoins;
    save.runs += 1;
    save.totalDistance += distance;
    const prev = save.bestDistance[this.stageId] ?? 0;
    const isRecord = distance > prev;
    if (isRecord) save.bestDistance[this.stageId] = distance;

    // Unlock later stages when distance goals are met
    for (const stage of STAGES) {
      if (save.ownedStages.includes(stage.id)) continue;
      if (!stage.prevStageId) continue;
      const best = save.bestDistance[stage.prevStageId] ?? 0;
      if (best >= stage.unlockPrevDistance) {
        save.ownedStages.push(stage.id);
      }
    }

    void saveGame(save);

    this.time.delayedCall(650, () => {
      this.cleanupRace();
      this.scene.start('Results', {
        distance,
        coins: totalCoins,
        reason,
        isRecord,
        vehicleId: this.vehicleId,
        stageId: this.stageId,
        flips: this.flips,
      });
    });
  }

  private cleanupRace(): void {
    if (this.collisionHandler) {
      this.matter.world.off('collisionstart', this.collisionHandler);
      this.collisionHandler = null;
    }
    if (this.pauseKeysBound) {
      this.input.keyboard?.off('keydown-ESC', this.onPauseKey, this);
      this.input.keyboard?.off('keydown-P', this.onPauseKey, this);
      this.pauseKeysBound = false;
    }
    this.dust?.destroy();
    this.terrain?.destroy();
    if (this.vehicle) destroyVehicle(this, this.vehicle);
    this.pedals?.destroy();
    this.hud?.destroy();
    for (const p of this.pickups) {
      try {
        this.matter.world.remove(p.body);
        p.sprite.destroy();
      } catch {
        /* ignore */
      }
    }
    this.pickups = [];
    this.pauseOverlay?.destroy(true);
    audioBus.stopEngine();
  }
}
