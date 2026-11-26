import Phaser from 'phaser';
import { getVehicle, VEHICLES } from '../data/vehicles';
import { getStage, STAGES } from '../data/stages';
import { getSaveSync, saveGame, type GhostSample } from '../systems/SaveSystem';
import {
  computeDriveStats,
  createVehicle,
  destroyVehicle,
  syncVehicleVisuals,
  CAT_GROUND,
  CAT_PICKUP,
  CAT_VEHICLE,
  type VehicleRuntime,
} from '../physics/VehicleFactory';
import { createVehicleArt } from '../game/VehicleVisual';
import { nitroMult } from '../data/upgrades';
import { applyRunToMissions } from '../systems/MissionSystem';
import { Theme } from '../ui/theme';
import { getBossDuel, getCup } from '../data/cups';
import { RivalRunner } from '../game/RivalRunner';
import { hapticsBus } from '../systems/HapticsBus';
import type { TuningPartId } from '../data/parts';
import { getExhaustTrail } from '../data/trails';
import { getTodayEvent, type DailyModifierId } from '../data/dailyEvents';
import { VehicleController } from '../physics/VehicleController';
import { TerrainGenerator } from '../physics/TerrainGenerator';
import { PedalControls } from '../ui/PedalControls';
import { HudOverlay } from '../ui/HudOverlay';
import { mountRaceChrome, type RaceChrome } from '../ui/raceChrome';
import { drawSkyBackground } from '../ui/SkyBackground';
import { audioBus } from '../audio/AudioBus';
import { airTimeBonus, distanceBonusCoins, formatDistance } from '../data/economy';
import { getDifficulty } from '../data/difficulty';
import type { DifficultyDef } from '../data/difficulty';
import { difficultyAt, sampleSlope, setTerrainGapsEnabled } from '../physics/SurfaceMaterials';
import { preloadInterstitial, showGameEndAd, showRewardedAd } from '../ads/AdManager';
interface RaceData {
  vehicleId: string;
  stageId: string;
  mode?: 'adventure' | 'cup' | 'boss' | 'daily';
  cupId?: string;
  bossId?: string;
  dailyModifier?: DailyModifierId;
  raceIndex?: number;
  cupPoints?: number;
}

type PickupType = 'coin' | 'fuel' | 'nitro' | 'magnet' | 'shield';

interface Pickup {
  type: PickupType;
  body: MatterJS.BodyType;
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  taken: boolean;
}

interface TrackProp {
  kind:
    | 'boost_pad'
    | 'ramp'
    | 'crate_wood'
    | 'crate_gold'
    | 'stunt_ring'
    | 'hazard_mud'
    | 'hazard_ice'
    | 'hazard_lava'
    | 'hazard_boulder';
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  slope: number;
  used: boolean;
}

export class RaceScene extends Phaser.Scene {
  private vehicle!: VehicleRuntime;
  private controller!: VehicleController;
  private terrain!: TerrainGenerator;
  private pedals!: PedalControls;
  private hud!: HudOverlay;
  private chrome: RaceChrome | null = null;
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
  private props: TrackProp[] = [];
  private nextFuelX = 480;
  private nextCoinX = 380;
  private nextPowerupX = 920;
  private nextBoostPadX = 1150;
  private nextRampX = 1600;
  private nextCrateX = 760;
  private nextRingX = 1350;
  private nextHazardX = 1050;
  private pauseOverlay: Phaser.GameObjects.Container | null = null;
  private crashArmed = false;
  private dust!: Phaser.GameObjects.Particles.ParticleEmitter;
  private nitroFlame!: Phaser.GameObjects.Particles.ParticleEmitter;
  private burstFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private weatherFx: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private auraGfx!: Phaser.GameObjects.Graphics;
  private speedLinesGfx!: Phaser.GameObjects.Graphics;
  private collisionHandler: ((event: {
    pairs: { bodyA: MatterJS.BodyType; bodyB: MatterJS.BodyType }[];
  }) => void) | null = null;
  private pauseKeysBound = false;
  private difficulty!: DifficultyDef;
  private stallTimer = 0;
  private wasAir = false;
  private headlight!: Phaser.GameObjects.Graphics;

  // Modern gameplay & stunts state
  private nitro = 40;
  private nitroDrainMult = 1;
  private nitroGainMult = 1;
  private nitroUsedSec = 0;
  private wasNitroActive = false;
  private combo = 1;
  private comboTimer = 0;
  private maxCombo = 1;
  private stuntBonus = 0;
  private cratesSmashed = 0;
  private signedRotAccum = 0;
  private wheelieSec = 0;
  private magnetTimer = 0;
  private shieldTimer = 0;
  private shieldInvulnTimer = 0;
  private nextMilestoneM = 250;

  // Phase 2: Record flag, Ghost rival & 1x Revive
  private bestFlagSprite: Phaser.GameObjects.Image | null = null;
  private bestFlagX = -1;
  private bestFlagPassed = false;
  private runElapsedSec = 0;
  private ghostRecordAccum = 0;
  private ghostSamples: GhostSample[] = [];
  private ghostPlayback: GhostSample[] = [];
  private ghostArt: {
    body: Phaser.GameObjects.Container;
    wheels: Phaser.GameObjects.Container[];
  } | null = null;
  private reviveUsed = false;
  private reviveModal: HTMLElement | null = null;

  // Phase 3 & 4: AI Rival Cup / Boss / Daily Event, Tuning Parts, Overdrive & Dynamic Sky
  private raceMode: 'adventure' | 'cup' | 'boss' | 'daily' = 'adventure';
  private cupId: string | null = null;
  private bossId: string | null = null;
  private dailyModifier: DailyModifierId | null = null;
  private raceIndex = 0;
  private cupPoints = 0;
  private cupFinishX = -1;
  private finishGantry: Phaser.GameObjects.Image | null = null;
  private rivals: RivalRunner[] = [];
  private equippedPart: TuningPartId = 'none';
  private skyTintOverlay: Phaser.GameObjects.Rectangle | null = null;
  private overdriveTimer = 0;
  private ringsCollected = 0;
  private trailTints: number[] = [0x00e5ff, 0xffab00, 0xff3d00];
  private raceCountdownSec = 0;
  private lastCountdownStep = 0;
  private countdownText: Phaser.GameObjects.Text | null = null;
  private drafting = false;
  private draftGfx: Phaser.GameObjects.Graphics | null = null;
  private lastFloatAt = 0;
  private floatSlot = 0;
  private cleanedUp = false;
  private uiCam: Phaser.Cameras.Scene2D.Camera | null = null;
  private uiObjects = new Set<Phaser.GameObjects.GameObject>();

  constructor() {
    super('Race');
  }

  init(data: RaceData): void {
    this.vehicleId = data?.vehicleId ?? getSaveSync().selectedVehicleId;
    this.stageId = data?.stageId ?? getSaveSync().selectedStageId;
    this.raceMode = data?.mode ?? 'adventure';
    this.cupId = data?.cupId ?? null;
    this.bossId = data?.bossId ?? null;
    this.dailyModifier = data?.dailyModifier ?? null;
    this.raceIndex = data?.raceIndex ?? 0;
    this.cupPoints = data?.cupPoints ?? 0;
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
      nitro: 0,
      paintId: 'stock',
    };
    const nStats = nitroMult(progress.nitro ?? 0);

    this.ended = false;
    this.paused = false;
    this.cleanedUp = false;
    this.runCoins = 0;
    this.airTime = 0;
    this.flips = 0;
    this.wasAir = false;
    this.rotAccum = 0;
    this.signedRotAccum = 0;
    this.fuelEmptyTimer = 0;
    this.invertTimer = 0;
    this.stallTimer = 0;
    this.pickups = [];
    this.props = [];
    this.nextFuelX = 480;
    this.nextCoinX = 380;
    this.nextPowerupX = 920;
    this.nextBoostPadX = 1150;
    this.nextRampX = 1850;
    this.nextCrateX = 760;
    this.nextRingX = 1350;
    this.nextHazardX = 2400;
    this.equippedPart = (progress.partId ?? 'none') as TuningPartId;
    this.trailTints = getExhaustTrail(progress.trailId).tints;
    this.rivals = [];
    this.cupFinishX = -1;
    this.finishGantry = null;
    this.skyTintOverlay = null;
    this.overdriveTimer = 0;
    this.ringsCollected = 0;
    this.raceCountdownSec = 0;
    this.lastCountdownStep = 0;
    this.countdownText = null;
    this.drafting = false;
    this.draftGfx = null;
    this.lastFloatAt = 0;
    this.floatSlot = 0;
    this.uiObjects.clear();
    if (this.uiCam) {
      this.cameras.remove(this.uiCam, true);
      this.uiCam = null;
    }

    this.nitro = this.dailyModifier === 'turbo_nitro' ? 100 : nStats.start;
    this.nitroDrainMult =
      nStats.drainMult * (this.dailyModifier === 'turbo_nitro' ? 0.35 : 1);
    this.nitroGainMult =
      nStats.gainMult * (this.dailyModifier === 'turbo_nitro' ? 3 : 1);
    this.nitroUsedSec = 0;
    this.wasNitroActive = false;
    this.combo = 1;
    this.comboTimer = 0;
    this.maxCombo = 1;
    this.stuntBonus = 0;
    this.cratesSmashed = 0;
    this.wheelieSec = 0;
    this.magnetTimer = 0;
    this.shieldTimer = 0;
    this.shieldInvulnTimer = 0;
    this.nextMilestoneM = 250;

    this.bestFlagSprite = null;
    this.bestFlagX = -1;
    this.bestFlagPassed = false;
    this.runElapsedSec = 0;
    this.ghostRecordAccum = 0;
    this.ghostSamples = [];
    this.ghostPlayback = save.bestGhost?.[this.stageId] ?? [];
    this.ghostArt = null;
    this.reviveUsed = false;
    this.reviveModal = null;

    this.difficulty = getDifficulty(save.difficulty);
    setTerrainGapsEnabled(this.difficulty.enableGaps);

    this.fuelMax = stage.fuelStart * this.difficulty.fuelStartMult;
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
    this.controller.turboWing = this.equippedPart === 'turbo_wing';
    this.controller.superGrip = this.dailyModifier === 'super_grip';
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

    this.nitroFlame = this.add.particles(0, 0, 'pixel', {
      speed: { min: 110, max: 240 },
      angle: { min: 165, max: 195 },
      scale: { start: 3.4, end: 0 },
      alpha: { start: 0.95, end: 0 },
      lifespan: 210,
      frequency: 16,
      tint: this.trailTints,
      emitting: false,
    });
    this.nitroFlame.setDepth(21);

    this.burstFx = this.add.particles(0, 0, 'pixel', {
      speed: { min: 90, max: 280 },
      angle: { min: 0, max: 360 },
      scale: { start: 3.2, end: 0 },
      alpha: { start: 1, end: 0 },
      gravityY: 320,
      lifespan: 520,
      emitting: false,
    });
    this.burstFx.setDepth(35);

    this.auraGfx = this.add.graphics().setDepth(24);
    this.draftGfx = this.add.graphics().setDepth(23);
    this.speedLinesGfx = this.add.graphics().setScrollFactor(0).setDepth(85);
    this.skyTintOverlay = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0xff6d00, 0)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(2);
    this.createWeatherFx();

    // Cup Mode or 1v1 Boss Duel: spawn live AI Rivals + checkered Finish Gantry + 3-2-1-GO countdown
    const playerMaxSpeed = computeDriveStats(def, progress).maxSpeed;
    if (this.raceMode === 'cup' && this.cupId) {
      const cup = getCup(this.cupId);
      this.cupFinishX = this.startX + cup.finishMeters * 8;
      const fy = this.terrain.heightAt(this.cupFinishX);
      this.finishGantry = this.add
        .image(this.cupFinishX, fy, 'finish_gantry')
        .setOrigin(0.5, 1)
        .setDepth(10);
      cup.rivals.forEach((rDef, i) => {
        const rx = this.startX + (i === 0 ? 14 : 32);
        this.rivals.push(
          new RivalRunner(this, rDef, rx, (px) => this.terrain.heightAt(px), {
            scale: 0.88,
            laneOffsetY: -6,
            playerMaxSpeed,
            playerStartX: this.startX,
          }),
        );
      });
      this.startRaceCountdown();
    } else if (this.raceMode === 'boss' && this.bossId) {
      const boss = getBossDuel(this.bossId);
      this.cupFinishX = this.startX + boss.finishMeters * 8;
      const fy = this.terrain.heightAt(this.cupFinishX);
      this.finishGantry = this.add
        .image(this.cupFinishX, fy, 'finish_gantry')
        .setOrigin(0.5, 1)
        .setDepth(10);
      this.rivals.push(
        new RivalRunner(
          this,
          boss.rival,
          this.startX + 18,
          (px) => this.terrain.heightAt(px),
          {
            scale: 1.04,
            laneOffsetY: -6,
            playerMaxSpeed,
            playerStartX: this.startX,
          },
        ),
      );
      this.startRaceCountdown();
    } else {
      // Standard Adventure & Daily Event runs: spawn 2 live AI rival racers right on the grid
      // so the player always has fair opponents to race, draft, and overtake.
      const pool = VEHICLES.filter((v) => v.id !== this.vehicleId);
      const stageIdx = Math.max(0, STAGES.findIndex((s) => s.id === this.stageId));
      const presets = [
        { name: 'SCOUT', color: 0xff7043, accent: 0xffcc80, speedMult: 0.82, offset: 14 },
        { name: 'ACE', color: 0x26a69a, accent: 0xb2dfdb, speedMult: 0.9, offset: 32 },
      ];
      presets.forEach((p, i) => {
        const picked = pool[(stageIdx * 2 + i) % Math.max(1, pool.length)] ?? def;
        this.rivals.push(
          new RivalRunner(
            this,
            {
              name: p.name,
              vehicleId: picked.id,
              color: p.color,
              accent: p.accent,
              baseSpeed: Math.max(4.4, playerMaxSpeed * p.speedMult),
            },
            this.startX + p.offset,
            (px) => this.terrain.heightAt(px),
            {
              scale: 0.9,
              laneOffsetY: -6,
              playerMaxSpeed,
              playerStartX: this.startX,
            },
          ),
        );
      });
    }

    // Plant Personal-Best Record Flag behind the vehicle plane if prior >= 50m record
    const prevBest = save.bestDistance[this.stageId] ?? 0;
    if (prevBest >= 50) {
      this.bestFlagX = this.startX + prevBest * 8;
      const fy = this.terrain.heightAt(this.bestFlagX);
      this.bestFlagSprite = this.add
        .image(this.bestFlagX, fy, 'best_flag')
        .setOrigin(0.2, 1)
        .setScale(0.85)
        .setDepth(9);
    }

    // Personal-best ghost playback disabled so no stale/ungrounded vehicle auto-flies at start.
    this.ghostArt = null;

    this.headlight = this.add.graphics().setDepth(12);

    this.pedals = new PedalControls(this);
    // Drop any PLAY/menu finger still held when this scene boots.
    this.pedals.clearInputs();
    this.hud = new HudOverlay(this);
    this.chrome?.destroy();
    this.chrome = mountRaceChrome({
      onPause: () => this.togglePause(),
      onQuit: () => this.quitRace(),
      onMute: () => this.toggleRaceMute(),
      onResume: () => this.resumeRace(),
      onRestart: () => this.restartRace(),
    });
    this.chrome.setMuted(getSaveSync().muted);
    this.events.once('shutdown', () => {
      this.chrome?.destroy();
      this.chrome = null;
    });
    audioBus.startEngine(this.vehicleId);
    preloadInterstitial();

    if (!save.tutorialDone) {
      this.hud.setTip(
        `${this.difficulty.label}: Grab fuel cans on the track to keep going`,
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

    const baseZoom = this.getBaseZoom();
    const baseOffsetX = Math.round((this.scale.width * 0.16) / baseZoom);
    this.cameras.main.setBounds(-200, -600, 400000, 2400);
    this.cameras.main.setZoom(baseZoom);
    this.cameras.main.startFollow(this.vehicle.visual, true, 0.14, 0.14);
    this.cameras.main.setFollowOffset(-baseOffsetX, 32);

    // Dedicated 1:1 screen-space UI camera so zooming cameras.main out
    // keeps HUD, pedals, and overlays crisp and full-size.
    this.uiCam = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.uiCam.setScroll(0, 0).setZoom(1);
    this.registerUiObject(this.speedLinesGfx);
    this.registerUiObject(this.skyTintOverlay);
    this.registerUiObject(this.weatherFx);
    this.registerUiObject(this.countdownText);
    for (const o of this.pedals.getUiObjects()) this.registerUiObject(o);
    for (const o of this.hud.getUiObjects()) this.registerUiObject(o);
    this.syncCameraFilters();

    this.collisionHandler = (event) => {
      for (const pair of event.pairs) {
        this.handleCollision(pair.bodyA, pair.bodyB);
      }
    };
    this.matter.world.on('collisionstart', this.collisionHandler);

    this.time.delayedCall(2000, () => {
      this.crashArmed = true;
    });

    if (!this.pauseKeysBound) {
      this.input.keyboard?.on('keydown-ESC', this.onPauseKey, this);
      this.input.keyboard?.on('keydown-P', this.onPauseKey, this);
      this.pauseKeysBound = true;
    }
  }

  private onPauseKey = (): void => {
    this.togglePause();
  };

  private getBaseZoom(): number {
    return Phaser.Math.Clamp(this.scale.height / 640, 0.62, 0.84);
  }

  private registerUiObject(obj: Phaser.GameObjects.GameObject | null | undefined): void {
    if (!obj) return;
    this.uiObjects.add(obj);
    if (this.cameras?.main) {
      this.cameras.main.ignore(obj);
    }
  }

  private syncCameraFilters(): void {
    if (!this.uiCam || !this.cameras?.main) return;
    const mainId = this.cameras.main.id;
    const uiId = this.uiCam.id;
    for (const child of this.children.list) {
      const go = child as Phaser.GameObjects.GameObject & { cameraFilter: number };
      go.cameraFilter = this.uiObjects.has(go) ? mainId : uiId;
    }
  }

  update(_t: number, dt: number): void {
    if (this.ended || this.paused) return;
    const deltaSec = Math.min(dt / 1000, 0.05);
    const baseStage = getStage(this.stageId);
    const stage =
      this.dailyModifier === 'low_gravity'
        ? { ...baseStage, gravityY: baseStage.gravityY * 0.55 }
        : baseStage;

    this.pedals.update();
    // Block gas when out of fuel
    const canGas = this.fuel > 0 && this.pedals.gas;
    const wantJump = this.pedals.consumeJump();
    const nitroActive =
      this.pedals.nitro &&
      this.nitro > 1 &&
      this.fuel > 0 &&
      !this.pedals.brake &&
      !this.controller.isSettling();
    if (nitroActive) {
      this.nitro = Math.max(0, this.nitro - 36 * this.nitroDrainMult * deltaSec);
      this.nitroUsedSec += deltaSec;
      if (!this.wasNitroActive) {
        audioBus.playNitroIgnite();
        hapticsBus.tap();
      }
    }
    this.wasNitroActive = nitroActive;
    this.pedals.setNitroAvailable(this.nitro > 1 && this.fuel > 0);

    this.controller.setInputs(canGas, this.pedals.brake, wantJump, nitroActive);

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

    // Active power-up timers
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - deltaSec);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - deltaSec);
    if (this.shieldInvulnTimer > 0) {
      this.shieldInvulnTimer = Math.max(0, this.shieldInvulnTimer - deltaSec);
    }
    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - deltaSec);
      if (this.overdriveTimer === 0) {
        this.nitroFlame.setParticleTint(this.trailTints);
      }
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= deltaSec;
      if (this.comboTimer <= 0) {
        this.comboTimer = 0;
        this.combo = 1;
      }
    }

    // Dust
    if (this.controller.isGrounded() && (canGas || nitroActive) && this.controller.speed() > 1) {
      const w = this.vehicle.wheelSprites[0];
      this.dust.setPosition(w.x, w.y + 2);
      this.dust.emitting = true;
    } else {
      this.dust.emitting = false;
    }

    // Nitro exhaust flame particles (also burns rainbow during Overdrive!)
    if (nitroActive || this.overdriveTimer > 0) {
      const ang = this.vehicle.chassis.angle;
      const ex = this.vehicle.chassis.position.x - Math.cos(ang) * 44;
      const ey = this.vehicle.chassis.position.y - Math.sin(ang) * 44 + 4;
      this.nitroFlame.setPosition(ex, ey);
      this.nitroFlame.emitting = true;
    } else {
      this.nitroFlame.emitting = false;
    }

    // Fuel: burns harder on higher difficulty (Fuel Saver part cuts burn 22%)
    if (!this.controller.isSettling()) {
      const drain = stage.fuelDrain * this.difficulty.fuelDrainMult;
      const ecoMult = this.equippedPart === 'fuel_saver' ? 0.78 : 1;
      let burn = drain * this.vehicle.def.fuelBurn * ecoMult * 0.2;
      if (canGas || nitroActive) burn = drain * this.vehicle.def.fuelBurn * ecoMult;
      else if (this.controller.speed() < 0.35) burn *= 0.25;
      else burn *= 0.45;
      this.fuel = Math.max(0, this.fuel - burn * deltaSec);
    }

    if (this.fuel <= 0) {
      this.controller.setInputs(false, this.pedals.brake, wantJump, false);
      if (this.controller.speed() < 0.5) {
        this.fuelEmptyTimer += deltaSec;
        if (this.fuelEmptyTimer > this.difficulty.fuelEmptySec) {
          this.tryReviveOrEnd('Out of fuel!');
        }
      }
    } else {
      this.fuelEmptyTimer = 0;
    }

    // Air flips, Big Air, Perfect Landing & Wheelie stunts
    if (!this.controller.isGrounded()) {
      this.airTime += deltaSec;
      this.wasAir = true;
      this.wheelieSec = 0;
      const ang = this.vehicle.chassis.angle;
      let d = ang - this.lastAngle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.rotAccum += Math.abs(d);
      this.signedRotAccum += d;
      if (this.rotAccum > Math.PI * 2) {
        this.flips += 1;
        this.rotAccum -= Math.PI * 2;
        const label = this.signedRotAccum < 0 ? 'BACKFLIP' : 'FRONTFLIP';
        this.signedRotAccum = 0;
        this.awardStunt(label, 100, 30, '#ffd54f');
      }
      this.lastAngle = ang;
    } else {
      if (this.wasAir) {
        const vy = Math.abs(this.vehicle.chassis.velocity.y);
        if (vy > 2.5) {
          const dustCount = Math.min(28, Math.max(10, Math.round(vy * 3.4)));
          this.dust.explode(
            dustCount,
            this.vehicle.chassis.position.x,
            this.vehicle.chassis.position.y + 10,
          );
          this.tweens.killTweensOf(this.vehicle.visual);
          this.vehicle.visual.setScale(1, 1);
          this.tweens.add({
            targets: this.vehicle.visual,
            scaleY: 0.84,
            duration: 85,
            yoyo: true,
            onComplete: () => {
              this.vehicle?.visual?.setScale(1, 1);
            },
          });
        }

        if (this.controller.justLanded && !this.controller.crashedLanding) {
          const airSec = this.controller.lastLandingAirSec;
          const alignErr = this.controller.lastLandingAlignErr;
          if (alignErr > 1.2) {
            this.combo = 1;
            this.comboTimer = 0;
          } else {
            if (airSec >= 1.2) {
              this.awardStunt('BIG AIR', 50, 15, '#4fc3f7');
            }
            if (airSec >= 0.85 && alignErr <= 0.25) {
              this.awardStunt('PERFECT LANDING', 35, 10, '#69f0ae');
              this.controller.applyBoost(2.4);
            }
          }
        }
      }
      this.wasAir = false;
      this.lastAngle = this.vehicle.chassis.angle;
      this.rotAccum = 0;
      this.signedRotAccum = 0;

      // Wheelie detection while climbing
      if (
        this.controller.getTipBack() > 0.25 &&
        this.controller.speed() > 1.1 &&
        !this.controller.isSettling()
      ) {
        this.wheelieSec += deltaSec;
        if (this.wheelieSec >= 1.5) {
          this.wheelieSec = 0;
          this.awardStunt('WHEELIE', 40, 10, '#ffab40');
        }
      } else {
        this.wheelieSec = Math.max(0, this.wheelieSec - deltaSec * 2);
      }
    }

    // Bad landing crash (Hard+) — Crash Shield absorbs one wreck
    if (this.controller.crashedLanding) {
      this.controller.crashedLanding = false;
      if (this.shieldTimer > 0) {
        this.triggerShieldRescue(stage);
      } else if (this.shieldInvulnTimer <= 0) {
        this.tryReviveOrEnd('Crashed landing!');
        return;
      }
    }

    // Flip fail — stricter on higher difficulty; Crash Shield rescues promptly
    if (
      this.crashArmed &&
      !this.controller.isSettling() &&
      this.shieldInvulnTimer <= 0
    ) {
      const inverted = this.controller.isInverted();
      if (
        inverted &&
        (this.shieldTimer > 0 || this.controller.speed() < this.difficulty.flipSpeedMax)
      ) {
        this.invertTimer += deltaSec;
        const limitSec = this.shieldTimer > 0 ? 0.35 : this.difficulty.flipFailSec;
        if (this.invertTimer > limitSec) {
          if (this.shieldTimer > 0) {
            this.invertTimer = 0;
            this.triggerShieldRescue(stage);
          } else {
            this.tryReviveOrEnd('Flipped!');
          }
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
        this.tryReviveOrEnd('Stalled on the hill!');
      }
    } else {
      this.stallTimer = Math.max(0, this.stallTimer - deltaSec);
    }

    // Fell into a gap / off the world
    if (this.vehicle.chassis.position.y > 920) {
      this.endRun('Fell!');
    }

    this.spawnPickups(x);
    this.spawnTrackProps(x, stage);
    this.collectPickupsNearby(deltaSec);
    try {
      this.updateTrackProps();
    } catch (err) {
      console.error('[RaceScene.updateTrackProps]', err);
    }
    this.cleanupPickups(x);
    this.cleanupProps(x);

    // Distance in meters (world units / 8)
    const distance = Math.max(0, (x - this.startX) / 8);
    if (distance >= this.nextMilestoneM) {
      this.triggerMilestone(this.nextMilestoneM);
      this.nextMilestoneM += 250;
    }

    if (
      this.bestFlagX > 0 &&
      !this.bestFlagPassed &&
      x >= this.bestFlagX
    ) {
      this.bestFlagPassed = true;
      audioBus.playMilestone();
      this.hud.showMilestoneBanner('NEW PERSONAL RECORD!');
      this.burstFx.setParticleTint([0xffd54f, 0x00e5ff, 0xffffff]);
      this.burstFx.explode(28, x, this.vehicle.chassis.position.y - 24);
      if (this.bestFlagSprite) {
        const flag = this.bestFlagSprite;
        this.tweens.add({
          targets: flag,
          y: flag.y - 36,
          alpha: 0,
          duration: 500,
          ease: 'Cubic.easeOut',
        });
      }
    }

    this.updateGhost(deltaSec);

    // Dynamic twilight sky tint on long Adventure runs
    if (this.skyTintOverlay && this.raceMode === 'adventure') {
      const phase = (distance % 1500) / 1500;
      const twilight = Math.sin(phase * Math.PI) * 0.14;
      this.skyTintOverlay.setAlpha(twilight);
    }

    // Live AI Rivals (Cup, Boss, Adventure & Daily) — countdown hold, overtaking, drafting & endless recycling
    this.drafting = false;
    this.draftGfx?.clear();
    const isFinishRace =
      (this.raceMode === 'cup' && !!this.cupId && this.cupFinishX > 0) ||
      (this.raceMode === 'boss' && !!this.bossId && this.cupFinishX > 0);
    const cam = this.cameras.main;

    if (this.rivals.length > 0) {
      if (isFinishRace && this.raceCountdownSec > 0) {
        this.stepRaceCountdown(deltaSec, stage);
      } else {
        this.controller.raceHold = false;
      }

      let ahead = 0;
      let draftingTarget: RivalRunner | null = null;
      const effectiveFinishX = isFinishRace ? this.cupFinishX : Number.POSITIVE_INFINITY;
      const holdRivals =
        (isFinishRace && this.raceCountdownSec > 0) || this.controller.isSettling();
      this.rivals.forEach((r, idx) => {
        if (holdRivals) {
          r.holdAtStart(stage, (px) => this.terrain.heightAt(px));
        } else {
          r.update(
            deltaSec,
            stage,
            (px) => this.terrain.heightAt(px),
            x,
            effectiveFinishX,
            this.runElapsedSec,
          );
          // Adventure / Daily: smoothly cycle far-behind or far-ahead rivals back into view
          if (!isFinishRace) {
            if (x - r.x > 1400) {
              const respawnX = x + 980 + idx * 280;
              r.relocate(respawnX, (px) => this.terrain.heightAt(px), x);
            } else if (r.x - x > 2200) {
              const respawnX = x + 920 + idx * 240;
              r.relocate(respawnX, (px) => this.terrain.heightAt(px), x);
            }
          }
          // Overtake & Leap Pass detection
          if (r.wasAheadOfPlayer && x > r.x + 16 && r.overtakeCooldown <= 0) {
            r.wasAheadOfPlayer = false;
            r.overtakeCooldown = 3.0;
            if (!this.controller.isGrounded()) {
              this.awardStunt('LEAP PASS', 75, 20, '#00e5ff');
            } else {
              this.awardStunt('OVERTAKE', 50, 15, '#69f0ae');
            }
            hapticsBus.tap();
          } else if (r.x > x + 28) {
            r.wasAheadOfPlayer = true;
          }

          // Slipstream / Drafting check (35..240px behind a rival ahead)
          const gap = r.x - x;
          if (gap >= 35 && gap <= 240 && !this.pedals.brake && this.fuel > 0) {
            if (!draftingTarget || gap < draftingTarget.x - x) {
              draftingTarget = r;
            }
          }
        }
        if (r.x > x) ahead++;
      });

      if (draftingTarget && (!isFinishRace || this.raceCountdownSec <= 0)) {
        this.drafting = true;
        this.controller.drafting = true;
        const dt = draftingTarget as RivalRunner;
        this.drawDraftStreaks(x, this.vehicle.chassis.position.y, dt.x, dt.y);
      } else {
        this.controller.drafting = false;
      }

      if (isFinishRace) {
        const finishM =
          this.raceMode === 'boss'
            ? getBossDuel(this.bossId!).finishMeters
            : getCup(this.cupId!).finishMeters;
        const pos = ahead + 1;
        const ord = pos === 1 ? '1ST' : pos === 2 ? '2ND' : '3RD';
        const prefix = this.raceMode === 'boss' ? 'BOSS · ' : '';
        this.hud.setCupStatus(
          `${prefix}${ord} / ${this.rivals.length + 1} · ${formatDistance(Math.min(finishM, Math.floor(distance)))} / ${formatDistance(finishM)}`,
        );

        const raceSpan = Math.max(1, this.cupFinishX - this.startX);
        const playerPct = Phaser.Math.Clamp((x - this.startX) / raceSpan, 0, 1);
        this.hud.updateRaceTracker(
          playerPct,
          this.rivals.map((r) => ({
            name: r.name,
            x: r.x,
            progress: Phaser.Math.Clamp((r.x - this.startX) / raceSpan, 0, 1),
            color: r.color,
          })),
          x,
          cam.worldView.left,
          cam.worldView.width,
          true,
        );

        if (x >= this.cupFinishX) {
          hapticsBus.success();
          this.endRun(`Finished ${ord}!`);
          return;
        }
      } else {
        if (this.raceMode === 'daily' && this.dailyModifier) {
          const ev = getTodayEvent();
          this.hud.setCupStatus(
            `DAILY: ${ev.modifier.short} · ${Math.floor(distance)}m`,
          );
        } else if (this.overdriveTimer > 0) {
          this.hud.setCupStatus(`OVERDRIVE 2X! ${this.overdriveTimer.toFixed(1)}s`);
        } else {
          this.hud.setCupStatus(null);
        }
        this.hud.updateRaceTracker(
          0,
          this.rivals.map((r) => ({
            name: r.name,
            x: r.x,
            progress: 0,
            color: r.color,
          })),
          x,
          cam.worldView.left,
          cam.worldView.width,
          false,
        );
      }
    } else if (this.raceMode === 'daily' && this.dailyModifier) {
      this.controller.drafting = false;
      const ev = getTodayEvent();
      this.hud.setCupStatus(
        `DAILY: ${ev.modifier.short} · ${Math.floor(distance)}m`,
      );
      this.hud.updateRaceTracker(0, [], x, 0, this.scale.width, false);
    } else if (this.overdriveTimer > 0) {
      this.controller.drafting = false;
      this.hud.setCupStatus(`OVERDRIVE 2X! ${this.overdriveTimer.toFixed(1)}s`);
      this.hud.updateRaceTracker(0, [], x, 0, this.scale.width, false);
    } else {
      this.controller.drafting = false;
      this.hud.setCupStatus(null);
      this.hud.updateRaceTracker(0, [], x, 0, this.scale.width, false);
    }

    this.hud.update(
      distance,
      this.runCoins,
      this.fuel,
      this.fuelMax,
      this.nitro,
      nitroActive,
      this.combo,
      this.magnetTimer,
      this.shieldTimer,
      this.drafting,
    );
    this.updateHeadlight();
    this.updateAuras();
    this.updateSpeedLines(nitroActive);
    audioBus.updateEngine(this.controller.speed(), canGas || nitroActive ? 1 : 0);

    const baseZoom = this.getBaseZoom();
    const targetZoom = nitroActive ? baseZoom * 0.92 : baseZoom;
    const nextZoom = Phaser.Math.Linear(
      this.cameras.main.zoom,
      targetZoom,
      Math.min(1, deltaSec * 6),
    );
    this.cameras.main.setZoom(nextZoom);
    const invZ = 1 / Math.max(0.5, nextZoom);
    const look = Phaser.Math.Clamp(
      this.vehicle.chassis.velocity.x * 11 * invZ,
      -24,
      240 * invZ,
    );
    const baseOffsetX = Math.round(this.scale.width * 0.16 * invZ);
    this.cameras.main.setFollowOffset(-baseOffsetX - look, Math.round(28 * invZ));
    this.syncCameraFilters();
  }

  private toggleRaceMute(): void {
    audioBus.resume();
    const muted = audioBus.toggleMute();
    const save = getSaveSync();
    save.muted = muted;
    save.musicMuted = muted;
    if (muted) audioBus.duckEngine(true);
    else audioBus.duckEngine(false);
    void saveGame(save);
    this.hud.setSoundLabel(muted);
    this.chrome?.setMuted(muted);
  }

  private updateHeadlight(): void {
    if (!this.headlight) return;
    this.headlight.clear();
    if (this.stageId !== 'cave_run' && this.stageId !== 'lunar_ridge') return;
    const body = this.vehicle.chassis;
    const ang = body.angle;
    const len = 170;
    const spread = 0.42;
    const x = body.position.x + Math.cos(ang) * 28;
    const y = body.position.y + Math.sin(ang) * 28;
    const x1 = x + Math.cos(ang - spread) * len;
    const y1 = y + Math.sin(ang - spread) * len;
    const x2 = x + Math.cos(ang + spread) * len;
    const y2 = y + Math.sin(ang + spread) * len;
    this.headlight.fillStyle(0xfff2c0, 0.22);
    this.headlight.fillTriangle(x, y, x1, y1, x2, y2);
  }

  private startRaceCountdown(): void {
    this.raceCountdownSec = 2.1;
    this.lastCountdownStep = 4;
    this.controller.raceHold = true;
    const cx = this.scale.width * 0.5;
    const cy = Math.round(this.scale.height * 0.38);
    this.countdownText = this.add
      .text(cx, cy, '3', {
        fontFamily: 'Arial Black, Arial',
        fontSize: '64px',
        color: '#ffe066',
        stroke: '#0d1522',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(150);
  }

  private stepRaceCountdown(deltaSec: number, _stage: ReturnType<typeof getStage>): void {
    this.raceCountdownSec = Math.max(0, this.raceCountdownSec - deltaSec);
    const step = Math.ceil(this.raceCountdownSec / 0.7); // 3, 2, 1, 0
    if (step !== this.lastCountdownStep) {
      this.lastCountdownStep = step;
      if (step > 0 && this.countdownText) {
        this.countdownText.setText(`${step}`);
        this.countdownText.setColor(step === 1 ? '#ff9100' : '#ffe066');
        this.countdownText.setScale(1.35);
        this.tweens.add({
          targets: this.countdownText,
          scale: 1.0,
          duration: 280,
          ease: 'Back.easeOut',
        });
        audioBus.playClick();
      } else if (step === 0) {
        this.controller.raceHold = false;
        audioBus.playBoostPad();
        hapticsBus.tap();
        if (this.countdownText) {
          const txt = this.countdownText;
          this.countdownText = null;
          txt.setText('GO!');
          txt.setColor('#69f0ae');
          txt.setScale(1.45);
          this.tweens.add({
            targets: txt,
            scale: 1.05,
            alpha: 0,
            duration: 580,
            ease: 'Cubic.easeOut',
            onComplete: () => txt.destroy(),
          });
        }
      }
    }
  }

  private drawDraftStreaks(px: number, py: number, rx: number, ry: number): void {
    if (!this.draftGfx) return;
    const t = this.time.now * 0.015;
    this.draftGfx.lineStyle(2.2, 0x00e5ff, 0.55);
    for (let i = 0; i < 3; i++) {
      const frac = ((t + i * 0.33) % 1);
      const sx = Phaser.Math.Linear(rx - 28, px + 30, frac);
      const sy = Phaser.Math.Linear(ry - 16, py - 12, frac) + (i - 1) * 11;
      const len = 26 + (i % 2) * 14;
      this.draftGfx.beginPath();
      this.draftGfx.moveTo(sx, sy);
      this.draftGfx.lineTo(sx - len, sy + 2);
      this.draftGfx.strokePath();
    }
  }

  private floatLabel(x: number, y: number, text: string): void {
    const now = this.time.now;
    if (now - this.lastFloatAt < 450) {
      this.floatSlot = (this.floatSlot + 1) % 3;
    } else {
      this.floatSlot = 0;
    }
    this.lastFloatAt = now;
    const cam = this.cameras.main;
    const minWorldX = cam.scrollX + 190;
    const clampedX = Math.max(minWorldX, x);
    const startY = y - 10 - this.floatSlot * 24;
    const label = this.add
      .text(clampedX, startY, text, {
        fontFamily: 'Arial Black, Arial',
        fontSize: '20px',
        color: '#ffe066',
        stroke: '#122018',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(42);
    this.tweens.add({
      targets: label,
      y: startY - 36,
      alpha: 0,
      duration: 540,
      onComplete: () => label.destroy(),
    });
  }

  private handleCollision(_a: MatterJS.BodyType, _b: MatterJS.BodyType): void {
    // Grounding is managed deterministically by VehicleController.landOnGround()
    // so mid-jump terrain clips never zero out momentum or snag the chassis.
  }

  private awardStunt(
    label: string,
    baseCoins: number,
    nitroGain: number,
    color: string,
  ): void {
    this.combo = this.comboTimer > 0 ? Math.min(5, this.combo + 1) : 1;
    this.comboTimer = 4.5;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const coinMult =
      (this.overdriveTimer > 0 ? 2 : 1) *
      (this.dailyModifier === 'double_coins' ? 2 : 1);
    const coins = baseCoins * this.combo * coinMult;
    this.runCoins += coins;
    this.stuntBonus += coins;
    this.nitro = Math.min(100, this.nitro + nitroGain * this.nitroGainMult);
    if (this.combo >= 5 && this.overdriveTimer <= 0) {
      this.activateOverdrive();
    }
    const text =
      this.combo > 1
        ? `${label} x${this.combo}! +${coins}`
        : `${label}! +${coins}`;
    this.hud.spawnStuntPopup(
      this.vehicle.chassis.position.x,
      this.vehicle.chassis.position.y - 20,
      text,
      color,
    );
    audioBus.playStunt(this.combo);
  }

  private triggerShieldRescue(stage: ReturnType<typeof getStage>): void {
    this.shieldTimer = 0;
    this.shieldInvulnTimer = 1.5;
    this.controller.rescueFromCrash((px) => this.terrain.heightAt(px), stage);
    audioBus.playShieldBreak();
    this.cameras.main.shake(180, 0.006);
    this.burstFx.setParticleTint([0x4fc3f7, 0xb3e5fc, 0xffffff]);
    this.burstFx.explode(
      24,
      this.vehicle.chassis.position.x,
      this.vehicle.chassis.position.y,
    );
    this.hud.spawnStuntPopup(
      this.vehicle.chassis.position.x,
      this.vehicle.chassis.position.y - 28,
      'SHIELD SAVED!',
      '#80deea',
    );
  }

  private triggerMilestone(meters: number): void {
    const bonusCoins = 150;
    this.runCoins += bonusCoins;
    this.fuel = Math.min(this.fuelMax, this.fuel + this.fuelMax * 0.2);
    this.nitro = Math.min(100, this.nitro + 25);
    audioBus.playMilestone();
    this.hud.showMilestoneBanner(
      `${meters}m MILESTONE!\n+${bonusCoins} COINS · +20% FUEL`,
    );
    this.burstFx.setParticleTint([0xffd54f, 0x00e5ff, 0x69f0ae, 0xff4081]);
    this.burstFx.explode(
      32,
      this.vehicle.chassis.position.x,
      this.vehicle.chassis.position.y - 24,
    );
  }

  private activateOverdrive(): void {
    this.overdriveTimer = 8;
    this.nitro = 100;
    this.nitroFlame.setParticleTint([0xff1744, 0xffd54f, 0x00e676, 0x00e5ff, 0xd500f9]);
    audioBus.playMilestone();
    hapticsBus.success();
    this.hud.showMilestoneBanner('OVERDRIVE FEVER! 2X COINS');
    this.burstFx.setParticleTint([0xffd54f, 0x00e5ff, 0xff4081, 0x76ff03]);
    this.burstFx.explode(
      34,
      this.vehicle.chassis.position.x,
      this.vehicle.chassis.position.y - 20,
    );
  }

  private updateAuras(): void {
    if (!this.auraGfx) return;
    this.auraGfx.clear();
    const cx = this.vehicle.chassis.position.x;
    const cy = this.vehicle.chassis.position.y;
    const pulse = 0.85 + Math.sin(this.time.now * 0.012) * 0.15;

    if (this.overdriveTimer > 0) {
      this.auraGfx.lineStyle(4, 0xffd54f, 0.8 * pulse);
      this.auraGfx.strokeCircle(cx, cy, 66 * pulse);
      this.auraGfx.fillStyle(0xffd54f, 0.14 * pulse);
      this.auraGfx.fillCircle(cx, cy, 66 * pulse);
    }

    if (this.magnetTimer > 0) {
      this.auraGfx.lineStyle(3, 0xff4081, 0.55 * pulse);
      this.auraGfx.strokeCircle(cx, cy, 74 * pulse);
      this.auraGfx.lineStyle(2, 0xffd54f, 0.3 * pulse);
      this.auraGfx.strokeCircle(cx, cy, 112);
    }

    if (this.shieldTimer > 0 || this.shieldInvulnTimer > 0) {
      const alpha = this.shieldInvulnTimer > 0 ? 0.45 : 0.22;
      this.auraGfx.fillStyle(0x29b6f6, alpha * pulse);
      this.auraGfx.fillCircle(cx, cy, 58);
      this.auraGfx.lineStyle(3, 0xb3e5fc, 0.85 * pulse);
      this.auraGfx.strokeCircle(cx, cy, 58);
    }
  }

  private updateSpeedLines(nitroActive: boolean): void {
    if (!this.speedLinesGfx) return;
    this.speedLinesGfx.clear();
    const spd = this.controller.speed();
    if (!nitroActive && spd < 8.5) return;

    const w = this.scale.width;
    const h = this.scale.height;
    const intensity = nitroActive
      ? 0.42
      : Phaser.Math.Clamp((spd - 8.5) / 6, 0, 0.28);
    const color = nitroActive ? 0x80deea : 0xffffff;
    this.speedLinesGfx.lineStyle(2, color, intensity);
    const t = this.time.now * 0.04;
    for (let i = 0; i < 10; i++) {
      const y = ((i * 97 + t * 17) % h);
      const len = nitroActive ? 75 + (i % 3) * 35 : 45 + (i % 3) * 20;
      const onLeft = i % 2 === 0;
      if (onLeft) {
        this.speedLinesGfx.lineBetween(0, y, len, y);
      } else {
        this.speedLinesGfx.lineBetween(w, y, w - len, y);
      }
    }
  }

  /** Reliable pickup collection by distance + active/passive Coin Magnet pull. */
  private collectPickupsNearby(deltaSec: number): void {
    const cx = this.vehicle.chassis.position.x;
    const cy = this.vehicle.chassis.position.y;
    const hasCore = this.equippedPart === 'magnet_core';
    const magnetOn = this.magnetTimer > 0 || hasCore;
    const range = this.magnetTimer > 0 ? (hasCore ? 300 : 240) : 130;
    const magnetRangeSq = range * range;

    for (const p of this.pickups) {
      if (p.taken) continue;
      let dx = p.x - cx;
      let dy = p.y - cy;
      let d2 = dx * dx + dy * dy;

      if (magnetOn && p.type === 'coin' && d2 < magnetRangeSq && d2 > 4) {
        const pull = Math.min(1, deltaSec * 11);
        p.x = Phaser.Math.Linear(p.x, cx, pull);
        p.y = Phaser.Math.Linear(p.y, cy, pull);
        this.tweens.killTweensOf(p.sprite);
        p.sprite.setPosition(p.x, p.y);
        dx = p.x - cx;
        dy = p.y - cy;
        d2 = dx * dx + dy * dy;
      }

      if (d2 < 56 * 56) {
        p.taken = true;
        if (p.type === 'coin') {
          const mult =
            (this.overdriveTimer > 0 ? 2 : 1) *
            (this.dailyModifier === 'double_coins' ? 2 : 1);
          const val = 15 * mult;
          this.runCoins += val;
          audioBus.playCoin();
          this.tweens.add({
            targets: p.sprite,
            scale: 1.6,
            alpha: 0,
            duration: 160,
            onComplete: () => p.sprite.destroy(),
          });
          this.floatLabel(p.x, p.y - 10, `+${val}`);
        } else if (p.type === 'fuel') {
          this.fuel = Math.min(this.fuelMax, this.fuel + 52);
          audioBus.playFuel();
          this.floatLabel(p.x, p.y - 10, '+FUEL');
        } else if (p.type === 'nitro') {
          this.nitro = Math.min(100, this.nitro + 45);
          audioBus.playPowerup();
          this.hud.spawnStuntPopup(p.x, p.y, '+45 NITRO!', '#00e5ff');
        } else if (p.type === 'magnet') {
          this.magnetTimer = 8;
          audioBus.playPowerup();
          this.hud.spawnStuntPopup(p.x, p.y, 'COIN MAGNET!', '#ff4081');
        } else if (p.type === 'shield') {
          this.shieldTimer = 15;
          audioBus.playPowerup();
          this.hud.spawnStuntPopup(p.x, p.y, 'CRASH SHIELD!', '#4fc3f7');
        }
        this.matter.world.remove(p.body);
        if (p.type !== 'coin') p.sprite.destroy();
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
    while (this.nextPowerupX < cameraX + 1100) {
      const roll = Math.random();
      const kind: PickupType =
        roll < 0.4 ? 'nitro' : roll < 0.72 ? 'magnet' : 'shield';
      this.addPickup(kind, this.nextPowerupX);
      this.nextPowerupX += 680 + Math.random() * 340;
    }
  }

  private addPickup(type: PickupType, x: number, yOverride?: number): void {
    const defaultOffset = type === 'coin' ? 42 : 52;
    const y = yOverride ?? this.terrain.heightAt(x) - defaultOffset;
    const body = this.matter.add.circle(x, y, type === 'coin' ? 16 : 18, {
      isStatic: true,
      isSensor: true,
      label: `pickup_${type}`,
      collisionFilter: { category: CAT_PICKUP, mask: CAT_VEHICLE },
    }) as MatterJS.BodyType;
    const baseScale = type === 'coin' ? 1.2 : 1.08;
    const sprite = this.add
      .image(x, y, type)
      .setDepth(15)
      .setScale(baseScale);
    this.tweens.add({
      targets: sprite,
      y: y - 10,
      scale: baseScale * 1.08,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.pickups.push({ type, body, sprite, x, y, taken: false });
  }

  private spawnTrackProps(
    cameraX: number,
    stage: ReturnType<typeof getStage>,
  ): void {
    // Boost Pads every ~350m (2800 world units) on flat/uphill segments
    while (this.nextBoostPadX < cameraX + 1200) {
      const px = this.nextBoostPadX;
      const slope = sampleSlope(stage, px);
      if (Math.abs(slope) < 0.45) {
        const py = this.terrain.heightAt(px) - 6;
        const sprite = this.add
          .image(px, py, 'boost_pad')
          .setOrigin(0.5, 0.75)
          .setRotation(slope)
          .setDepth(14);
        this.props.push({
          kind: 'boost_pad',
          sprite,
          x: px,
          y: py,
          slope,
          used: false,
        });
      }
      const d = difficultyAt(px);
      this.nextBoostPadX += (2700 - d * 650) + Math.random() * 500;
    }

    // Launch Ramps with a coin arc right past the kicker
    while (this.nextRampX < cameraX + 1200) {
      const px = this.nextRampX;
      const slope = sampleSlope(stage, px);
      if (Math.abs(slope) < 0.35) {
        const py = this.terrain.heightAt(px) - 2;
        const sprite = this.add
          .image(px, py, 'ramp')
          .setOrigin(0.5, 0.92)
          .setRotation(slope)
          .setDepth(14);
        this.props.push({
          kind: 'ramp',
          sprite,
          x: px,
          y: py,
          slope,
          used: false,
        });
        // Spawn inviting coin arc past the ramp
        for (let i = 1; i <= 5; i++) {
          const arcX = px + 85 + i * 52;
          const arcLift = 95 + Math.sin((i / 6) * Math.PI) * 95;
          this.addPickup('coin', arcX, this.terrain.heightAt(arcX) - arcLift);
        }
      }
      const d = difficultyAt(px);
      this.nextRampX += (2350 - d * 700) + Math.random() * 600;
    }

    // Destructible wooden & gold crates
    while (this.nextCrateX < cameraX + 1200) {
      const px = this.nextCrateX;
      const slope = sampleSlope(stage, px);
      const isGold = Math.random() < 0.25;
      const kind = isGold ? 'crate_gold' : 'crate_wood';
      const py = this.terrain.heightAt(px) - 18;
      const sprite = this.add
        .image(px, py, kind)
        .setOrigin(0.5, 0.5)
        .setRotation(slope)
        .setDepth(15);
      this.props.push({
        kind,
        sprite,
        x: px,
        y: py,
        slope,
        used: false,
      });
      this.nextCrateX += 680 + Math.random() * 480;
    }

    // Aerial Stunt Rings high above hills
    while (this.nextRingX < cameraX + 1200) {
      const px = this.nextRingX;
      const py = this.terrain.heightAt(px) - 135;
      const sprite = this.add
        .image(px, py, 'stunt_ring')
        .setOrigin(0.5, 0.5)
        .setDepth(16);
      this.tweens.add({
        targets: sprite,
        scaleY: 1.07,
        duration: 620,
        yoyo: true,
        repeat: -1,
      });
      this.props.push({
        kind: 'stunt_ring',
        sprite,
        x: px,
        y: py,
        slope: 0,
        used: false,
      });
      this.nextRingX += 1500 + Math.random() * 650;
    }

    // Stage-themed dynamic track hazards
    while (this.nextHazardX < cameraX + 1200) {
      const px = this.nextHazardX;
      const slope = sampleSlope(stage, px);
      const kind: TrackProp['kind'] =
        this.stageId === 'arctic_glacier'
          ? 'hazard_ice'
          : this.stageId === 'volcano_canyon'
            ? 'hazard_lava'
            : this.stageId === 'cave_run' || this.stageId === 'lunar_ridge'
              ? 'hazard_boulder'
              : 'hazard_mud';
      const yOff = kind === 'hazard_boulder' ? 20 : kind === 'hazard_lava' ? 16 : 6;
      const py = this.terrain.heightAt(px) - yOff;
      const sprite = this.add
        .image(px, py, kind)
        .setOrigin(0.5, 0.65)
        .setRotation(kind === 'hazard_lava' ? 0 : slope)
        .setDepth(14);
      this.props.push({
        kind,
        sprite,
        x: px,
        y: py,
        slope,
        used: false,
      });
      const d = difficultyAt(px);
      this.nextHazardX += (1550 - d * 720) + Math.random() * 420;
    }
  }

  private updateTrackProps(): void {
    const cx = this.vehicle.chassis.position.x;
    const cy = this.vehicle.chassis.position.y;
    const spd = this.controller.speed();

    for (const prop of this.props) {
      if (prop.used) continue;
      const dx = prop.x - cx;
      const dy = prop.y - cy;
      const d2 = dx * dx + dy * dy;

      if (prop.kind === 'boost_pad') {
        for (const r of this.rivals) {
          if (Math.abs(r.x - prop.x) < 34) {
            r.applyBoostPad(0.9);
          }
        }
        if (Math.abs(dx) < 58 && Math.abs(dy) < 55 && this.controller.isGrounded()) {
          prop.used = true;
          this.controller.applyBoost(4.5);
          this.nitro = Math.min(100, this.nitro + 25);
          audioBus.playBoostPad();
          this.cameras.main.shake(120, 0.004);
          this.hud.spawnStuntPopup(prop.x, prop.y - 24, 'BOOST PAD! +25 NOS', '#00e5ff');
        }
      } else if (prop.kind === 'ramp') {
        if (Math.abs(dx) < 54 && Math.abs(dy) < 58 && this.controller.isGrounded() && spd > 2.0) {
          prop.used = true;
          this.controller.applyBoost(1.6);
          this.controller.launchFromRamp(3.4, prop.slope - 0.14);
          audioBus.playBoostPad();
          this.hud.spawnStuntPopup(prop.x, prop.y - 30, 'RAMP HOP!', '#ffab40');
        }
      } else if (prop.kind === 'crate_wood' || prop.kind === 'crate_gold') {
        if (d2 < 54 * 54) {
          prop.used = true;
          const isGold = prop.kind === 'crate_gold';
          const dozerMult = this.vehicleId === 'mega_dozer' ? 2 : 1;
          const reward = (isGold ? 75 : 25) * dozerMult;
          this.runCoins += reward;
          this.cratesSmashed += 1;
          audioBus.playCrateSmash();
          hapticsBus.tap();
          this.cameras.main.shake(65, 0.0025);
          this.burstFx.setParticleTint(
            isGold ? [0xffd54f, 0xffb300, 0xffffff] : [0x8d5524, 0xb67b42, 0x5d3614],
          );
          this.burstFx.explode(isGold ? 20 : 14, prop.x, prop.y);
          this.floatLabel(prop.x, prop.y - 16, `+${reward}`);
          prop.sprite.destroy();
        }
      } else if (prop.kind === 'stunt_ring') {
        if (Math.abs(dx) < 46 && Math.abs(dy) < 62) {
          prop.used = true;
          this.ringsCollected += 1;
          this.awardStunt('STUNT RING', 120, 25, '#ffd54f');
          if (this.ringsCollected % 3 === 0 && this.overdriveTimer <= 0) {
            this.activateOverdrive();
          }
          hapticsBus.success();
          this.burstFx.setParticleTint([0xffd54f, 0x00e5ff, 0xffffff]);
          this.burstFx.explode(22, prop.x, prop.y);
          this.tweens.add({
            targets: prop.sprite,
            scale: 1.7,
            alpha: 0,
            duration: 240,
            onComplete: () => prop.sprite.destroy(),
          });
        }
      } else if (prop.kind === 'hazard_mud') {
        if (Math.abs(dx) < 52 && Math.abs(dy) < 48 && this.controller.isGrounded()) {
          prop.used = true;
          if (!this.wasNitroActive && this.overdriveTimer <= 0) {
            this.controller.applySlowdown(0.72);
            this.floatLabel(prop.x, prop.y - 18, 'MUD!');
          } else {
            this.floatLabel(prop.x, prop.y - 18, 'NITRO CLEAR!');
          }
        }
        // Rivals also lose speed through mud
        for (const r of this.rivals) {
          if (Math.abs(r.x - prop.x) < 34) {
            r.applyHazardSlow(0.9);
          }
        }
      } else if (prop.kind === 'hazard_ice') {
        if (Math.abs(dx) < 52 && Math.abs(dy) < 48 && this.controller.isGrounded()) {
          prop.used = true;
          this.controller.applyBoost(2.6);
          this.floatLabel(prop.x, prop.y - 18, 'ICE SLIDE!');
        }
      } else if (prop.kind === 'hazard_lava') {
        for (const r of this.rivals) {
          if (Math.abs(r.x - prop.x) < 34) {
            r.applyHazardSlow(0.95);
          }
        }
        if (Math.abs(dx) < 46 && Math.abs(dy) < 52 && this.controller.isGrounded()) {
          prop.used = true;
          if (!this.wasNitroActive && this.overdriveTimer <= 0) {
            this.controller.applySlowdown(0.76);
            this.floatLabel(prop.x, prop.y - 18, 'LAVA HEAT!');
          } else {
            this.floatLabel(prop.x, prop.y - 18, 'NITRO CLEAR!');
          }
          hapticsBus.tap();
          this.burstFx.setParticleTint([0xff3d00, 0xffab00, 0xffd54f]);
          this.burstFx.explode(16, prop.x, prop.y);
        }
      } else if (prop.kind === 'hazard_boulder') {
        // Boulders slow rivals too if they clip them
        for (const r of this.rivals) {
          if (Math.abs(r.x - prop.x) < 30) {
            r.applyHazardSlow(1.0);
          }
        }
        if (d2 < 52 * 52) {
          prop.used = true;
          const heavySmash =
            this.vehicleId === 'mega_dozer' ||
            this.wasNitroActive ||
            this.overdriveTimer > 0 ||
            spd > 6.0;
          if (heavySmash) {
            const reward = this.vehicleId === 'mega_dozer' ? 90 : 45;
            this.runCoins += reward;
            this.cratesSmashed += 1;
            audioBus.playCrateSmash();
            hapticsBus.medium();
            this.cameras.main.shake(90, 0.004);
            this.burstFx.setParticleTint([0x607d8b, 0x90a4ae, 0x37474f]);
            this.burstFx.explode(20, prop.x, prop.y);
            this.floatLabel(prop.x, prop.y - 18, `SMASH +${reward}`);
            prop.sprite.destroy();
          } else {
            this.controller.applySlowdown(0.55);
            audioBus.playCrateSmash();
            hapticsBus.tap();
            this.floatLabel(prop.x, prop.y - 18, 'BOULDER!');
            prop.sprite.destroy();
          }
        }
      }
    }
  }

  private cleanupProps(cameraX: number): void {
    for (let i = this.props.length - 1; i >= 0; i--) {
      const p = this.props[i];
      if (p.x < cameraX - 850) {
        if (p.sprite.scene) p.sprite.destroy();
        this.props.splice(i, 1);
      }
    }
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
    if (this.ended || this.reviveModal) return;
    if (this.paused) this.resumeRace();
    else this.pauseRace();
  }

  private pauseRace(): void {
    if (this.ended || this.paused || this.reviveModal) return;
    this.paused = true;
    this.pedals?.clearInputs();
    this.matter.world.pause();
    audioBus.duckEngine(true);
    this.chrome?.setPaused(true);
  }

  private resumeRace(): void {
    if (!this.paused || this.reviveModal) return;
    this.paused = false;
    this.pedals?.clearInputs();
    this.matter.world.resume();
    audioBus.duckEngine(false);
    this.chrome?.setPaused(false);
    this.pauseOverlay?.destroy(true);
    this.pauseOverlay = null;
  }

  private restartRace(): void {
    this.pedals?.clearInputs();
    if (this.paused) this.matter.world.resume();
    this.cleanupRace();
    this.scene.restart({
      vehicleId: this.vehicleId,
      stageId: this.stageId,
      mode: this.raceMode,
      cupId: this.cupId ?? undefined,
      bossId: this.bossId ?? undefined,
      dailyModifier: this.dailyModifier ?? undefined,
      raceIndex: this.raceIndex,
      cupPoints: this.cupPoints,
    });
  }

  private quitRace(): void {
    this.pedals?.clearInputs();
    if (this.paused) this.matter.world.resume();
    this.cleanupRace();
    this.scene.start('Title');
  }

  private createWeatherFx(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const id = this.stageId;
    if (id === 'arctic_glacier') {
      this.weatherFx = this.add.particles(0, 0, 'pixel', {
        x: { min: 0, max: w },
        y: -8,
        speedX: { min: -45, max: -10 },
        speedY: { min: 70, max: 145 },
        scale: { start: 2.2, end: 1.0 },
        alpha: { start: 0.85, end: 0.15 },
        lifespan: 4200,
        frequency: 45,
        tint: [0xffffff, 0xe0f7fa],
      });
    } else if (id === 'volcano_canyon') {
      this.weatherFx = this.add.particles(0, 0, 'pixel', {
        x: { min: 0, max: w },
        y: h + 8,
        speedX: { min: -30, max: 25 },
        speedY: { min: -120, max: -55 },
        scale: { start: 2.4, end: 0 },
        alpha: { start: 0.9, end: 0 },
        lifespan: 3400,
        frequency: 55,
        tint: [0xff6d00, 0xffab00, 0xff3d00],
      });
    } else if (id === 'lunar_ridge') {
      this.weatherFx = this.add.particles(0, 0, 'pixel', {
        x: { min: 0, max: w },
        y: { min: 0, max: h * 0.7 },
        speedX: { min: -8, max: 8 },
        speedY: { min: -8, max: 8 },
        scale: { start: 1.6, end: 0 },
        alpha: { start: 0.75, end: 0 },
        lifespan: 2600,
        frequency: 110,
        tint: [0xffffff, 0xb3e5fc],
      });
    } else if (id === 'cave_run') {
      this.weatherFx = this.add.particles(0, 0, 'pixel', {
        x: { min: 0, max: w },
        y: { min: 0, max: h },
        speedX: { min: -18, max: 12 },
        speedY: { min: 8, max: 24 },
        scale: { start: 1.8, end: 0.4 },
        alpha: { start: 0.35, end: 0 },
        lifespan: 3600,
        frequency: 95,
        tint: [0xd7ccc8, 0xbcaaa4],
      });
    } else if (id === 'highway') {
      this.weatherFx = this.add.particles(0, 0, 'pixel', {
        x: w + 10,
        y: { min: 0, max: h * 0.75 },
        speedX: { min: -260, max: -150 },
        speedY: { min: -6, max: 6 },
        scale: { start: 1.4, end: 0.3 },
        alpha: { start: 0.3, end: 0 },
        lifespan: 1800,
        frequency: 130,
        tint: 0xffffff,
      });
    } else {
      // Green Hills drifting leaves / pollen
      this.weatherFx = this.add.particles(0, 0, 'pixel', {
        x: { min: 0, max: w },
        y: -6,
        speedX: { min: -35, max: -8 },
        speedY: { min: 28, max: 62 },
        scale: { start: 2.0, end: 0.8 },
        alpha: { start: 0.65, end: 0 },
        lifespan: 4600,
        frequency: 140,
        tint: [0xa5d6a7, 0xfff59d, 0x81c784],
      });
    }
    this.weatherFx?.setScrollFactor(0).setDepth(75);
  }

  private updateGhost(deltaSec: number): void {
    this.runElapsedSec += deltaSec;
  }

  private placeGhost(x: number, y: number, angle: number): void {
    if (!this.ghostArt) return;
    this.ghostArt.body.setPosition(x, y).setRotation(angle);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.vehicle.wheelOffsets.forEach((off, i) => {
      const w = this.ghostArt!.wheels[i];
      if (!w) return;
      w.setPosition(
        x + off.x * cos - off.y * sin,
        y + off.x * sin + off.y * cos,
      );
    });
  }

  private tryReviveOrEnd(reason: string): void {
    if (this.ended || this.reviveModal) return;
    const dist = Math.max(0, (this.vehicle.chassis.position.x - this.startX) / 8);
    if (this.reviveUsed || dist < 100) {
      this.endRun(reason);
      return;
    }

    // Warm an interstitial now so the end-of-run ad is ready if the player declines
    preloadInterstitial();

    // Pause physics and present a 1x Revive prompt
    this.paused = true;
    this.pedals.clearInputs();
    this.matter.world.pause();
    this.dust.emitting = false;
    this.nitroFlame.emitting = false;
    audioBus.duckEngine(true);

    const save = getSaveSync();
    const canCoinRevive = save.coins >= 150;

    // Native DOM modal (matches #hr-pause-sheet) so touch hit-testing never misses
    // on RaceScene's scrolled and zoomed camera.
    document.getElementById('hr-revive-sheet')?.remove();
    const host = document.getElementById('game-container') ?? document.body;
    const sheet = document.createElement('div');
    sheet.id = 'hr-revive-sheet';
    sheet.innerHTML =
      '<div class="hr-revive-card">' +
      '<div class="hr-revive-title">SECOND CHANCE?</div>' +
      '<div class="hr-revive-sub"></div>' +
      '<button type="button" class="hr-revive-btn primary" data-act="ad">REVIVE (FREE AD)</button>' +
      '<div class="hr-revive-row">' +
      `<button type="button" class="hr-revive-btn ${canCoinRevive ? 'secondary' : 'ghost'}" data-act="coins"${canCoinRevive ? '' : ' disabled'}>150 COINS</button>` +
      '<button type="button" class="hr-revive-btn ghost" data-act="end">END RUN</button>' +
      '</div></div>';
    const subEl = sheet.querySelector<HTMLElement>('.hr-revive-sub');
    if (subEl) subEl.textContent = `${reason}  ·  Revive with +60% Fuel`;
    host.appendChild(sheet);
    this.reviveModal = sheet;

    const closeModal = () => {
      this.reviveModal?.remove();
      this.reviveModal = null;
      document.getElementById('hr-revive-sheet')?.remove();
    };

    const adBtnEl = sheet.querySelector<HTMLButtonElement>('[data-act="ad"]')!;
    const coinBtnEl = sheet.querySelector<HTMLButtonElement>('[data-act="coins"]')!;
    const endBtnEl = sheet.querySelector<HTMLButtonElement>('[data-act="end"]')!;

    let reviveInFlight = false;
    const onAd = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      if (reviveInFlight) return;
      reviveInFlight = true;
      adBtnEl.textContent = 'LOADING...';
      adBtnEl.disabled = true;
      void (async () => {
        try {
          await showRewardedAd();
        } catch {
          /* never trap player */
        } finally {
          reviveInFlight = false;
        }
        if (this.cleanedUp || this.ended) return;
        closeModal();
        this.performRevive();
      })();
    };
    const onCoins = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      if (reviveInFlight) return;
      const s = getSaveSync();
      if (s.coins < 150) return;
      s.coins -= 150;
      void saveGame(s);
      closeModal();
      this.performRevive();
    };
    const onEnd = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      if (reviveInFlight) return;
      closeModal();
      this.paused = false;
      this.matter.world.resume();
      this.endRun(reason);
    };

    adBtnEl.addEventListener('pointerdown', onAd);
    coinBtnEl.addEventListener('pointerdown', onCoins);
    endBtnEl.addEventListener('pointerdown', onEnd);
  }

  private performRevive(): void {
    this.reviveUsed = true;
    this.paused = false;
    this.matter.world.resume();
    this.fuel = Math.max(this.fuel, this.fuelMax * 0.6);
    this.fuelEmptyTimer = 0;
    this.invertTimer = 0;
    this.stallTimer = 0;
    this.shieldInvulnTimer = 2.0;
    const stage = getStage(this.stageId);
    this.controller.rescueFromCrash((px) => this.terrain.heightAt(px), stage);
    audioBus.duckEngine(false);
    audioBus.playPowerup();
    this.hud.showMilestoneBanner('REVIVED! +60% FUEL');
  }

  private endRun(reason: string): void {
    if (this.ended) return;
    this.ended = true;
    this.dust.emitting = false;
    this.nitroFlame.emitting = false;
    this.speedLinesGfx?.clear();
    if (reason !== 'Out of fuel!' && !reason.startsWith('Finished')) {
      audioBus.playCrash();
      hapticsBus.heavy();
    }
    audioBus.stopEngine();
    this.cameras.main.shake(250, 0.008);

    const x = this.vehicle.chassis.position.x;
    const distance = Math.max(0, (x - this.startX) / 8);
    const distBonus = Math.floor(
      distanceBonusCoins(distance) * this.difficulty.coinMult,
    );
    const airBonus = Math.floor(
      airTimeBonus(this.airTime, this.flips) * this.difficulty.coinMult,
    );
    const bonus = distBonus + airBonus;
    const totalCoins = Math.floor(this.runCoins * this.difficulty.coinMult) + bonus;

    const save = getSaveSync();
    const { next: nextMissions, result: missionRes } = applyRunToMissions(
      save.missions,
      {
        distance,
        flips: this.flips,
        cratesSmashed: this.cratesSmashed,
        maxCombo: this.maxCombo,
        nitroUsedSec: this.nitroUsedSec,
        stageId: this.stageId,
      },
    );

    // Cup Mode podium & tournament prize calculation (DNF if crashed/empty before finish)
    let cupPosition = 1;
    let cupPointsTotal = this.cupPoints;
    let cupFinished = false;
    let cupPrize = 0;
    let cupDnf = false;
    if (this.raceMode === 'cup' && this.cupId) {
      const cup = getCup(this.cupId);
      const reachedFinish = this.cupFinishX > 0 && x >= this.cupFinishX;
      if (!reachedFinish) {
        cupDnf = true;
        cupPosition = this.rivals.length + 1;
      } else {
        let ahead = 0;
        for (const r of this.rivals) {
          if (r.x > x) ahead++;
        }
        cupPosition = ahead + 1;
        const pts = cupPosition === 1 ? 3 : cupPosition === 2 ? 2 : 1;
        cupPointsTotal += pts;
        if (this.raceIndex + 1 >= cup.stages.length) {
          cupFinished = true;
          const overallRank = cupPointsTotal >= 7 ? 1 : cupPointsTotal >= 5 ? 2 : 3;
          cupPosition = overallRank;
          cupPrize =
            overallRank === 1
              ? cup.prizeCoins
              : overallRank === 2
                ? Math.round(cup.prizeCoins * 0.5)
                : Math.round(cup.prizeCoins * 0.25);
          save.cupTrophies = save.cupTrophies ?? {};
          const prevBestRank = save.cupTrophies[cup.id];
          if (!prevBestRank || overallRank < prevBestRank) {
            save.cupTrophies[cup.id] = overallRank;
          }
          if (overallRank === 1) {
            save.cupsWon = (save.cupsWon ?? 0) + 1;
          }
        }
      }
    }

    // Boss Duel bounty & exclusive Boss Paint unlock
    let bossDefeated = false;
    let bossBounty = 0;
    if (this.raceMode === 'boss' && this.bossId) {
      const boss = getBossDuel(this.bossId);
      const bossAhead = this.rivals.some((r) => r.x > x);
      if (!bossAhead && x >= this.cupFinishX) {
        bossDefeated = true;
        bossBounty = boss.bountyCoins;
        save.bossesDefeated = Array.from(
          new Set([...(save.bossesDefeated ?? []), boss.id]),
        );
        if (boss.unlockPaintId) {
          save.ownedPaints = Array.from(
            new Set([...(save.ownedPaints ?? ['stock']), boss.unlockPaintId]),
          );
        }
      }
    }

    // Daily Featured Event medal jackpots (Bronze 250m, Silver 500m, Gold 800m)
    let dailyJackpot = 0;
    const dailyMedals: string[] = [];
    if (this.raceMode === 'daily') {
      const ev = getTodayEvent();
      save.dailyEventClaimed = save.dailyEventClaimed ?? {};
      const claimed = new Set(save.dailyEventClaimed[ev.dateKey] ?? []);
      for (const tier of ev.tiers) {
        if (distance >= tier.meters && !claimed.has(tier.id)) {
          claimed.add(tier.id);
          dailyJackpot += tier.reward;
          dailyMedals.push(tier.id);
        }
      }
      save.dailyEventClaimed[ev.dateKey] = [...claimed];
    }

    const xpGained = Math.max(
      25,
      Math.round(
        distance * 0.6 +
          this.flips * 28 +
          this.cratesSmashed * 12 +
          (cupFinished && cupPosition === 1 ? 180 : 0) +
          (bossDefeated ? 220 : 0),
      ),
    );

    save.missions = nextMissions;
    save.coins +=
      totalCoins + missionRes.totalReward + cupPrize + bossBounty + dailyJackpot;
    save.xp = (save.xp ?? 0) + xpGained;
    save.totalFlips = (save.totalFlips ?? 0) + this.flips;
    save.totalCrates = (save.totalCrates ?? 0) + this.cratesSmashed;
    save.runs += 1;
    save.totalDistance += distance;
    const prev = save.bestDistance[this.stageId] ?? 0;
    const isRecord = distance > prev;
    if (isRecord) {
      save.bestDistance[this.stageId] = distance;
      if (this.ghostSamples.length >= 2) {
        save.bestGhost = save.bestGhost ?? {};
        save.bestGhost[this.stageId] = this.ghostSamples.slice(0, 240);
      }
    }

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

    const failedRun = !reason.startsWith('Finished');

    // Use real wall-clock timer instead of Phaser scene clock so pausing the scene
    // during an ad or background transition can never stall the transition to Results.
    window.setTimeout(() => {
      if (this.cleanedUp) return;
      void (async () => {
        let loadingLabel: Phaser.GameObjects.Text | null = null;
        const loadingTimer = window.setTimeout(() => {
          if (this.cleanedUp) return;
          try {
            loadingLabel = this.add
              .text(this.scale.width / 2, this.scale.height / 2, 'Loading...', {
                fontFamily: Theme.fontUi,
                fontSize: '18px',
                color: Theme.creamCss,
                backgroundColor: '#000000aa',
                padding: { x: 14, y: 8 },
              })
              .setOrigin(0.5)
              .setScrollFactor(0)
              .setDepth(230);
            this.registerUiObject(loadingLabel);
            this.syncCameraFilters();
          } catch {
            /* scene may be shutting down */
          }
        }, 500);
        try {
          await showGameEndAd();
        } catch {
          /* never block Results screen */
        } finally {
          window.clearTimeout(loadingTimer);
          try {
            (loadingLabel as Phaser.GameObjects.Text | null)?.destroy();
          } catch {
            /* ignore */
          }
        }
        if (this.cleanedUp) return;
        this.cleanupRace();
        this.scene.start('Results', {
          showEndPopup: failedRun,
          distance,
          coins:
            totalCoins +
            missionRes.totalReward +
            cupPrize +
            bossBounty +
            dailyJackpot,
          reason,
          isRecord,
          vehicleId: this.vehicleId,
          stageId: this.stageId,
          flips: this.flips,
          distanceBonus: distBonus,
          airBonus,
          stuntBonus: this.stuntBonus,
          maxCombo: this.maxCombo,
          cratesSmashed: this.cratesSmashed,
          missionReward: missionRes.totalReward,
          missionsCompleted: missionRes.completed.map((m) => m.label),
          xpGained,
          mode: this.raceMode,
          cupId: this.cupId ?? undefined,
          bossId: this.bossId ?? undefined,
          bossDefeated,
          bossBounty,
          dailyJackpot,
          dailyMedals,
          raceIndex: this.raceIndex,
          cupPoints: cupPointsTotal,
          cupPosition,
          cupFinished,
          cupPrize,
          cupDnf,
        });
      })();
    }, 650);
  }

  private cleanupRace(): void {
    this.cleanedUp = true;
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
    this.nitroFlame?.destroy();
    this.burstFx?.destroy();
    this.weatherFx?.destroy();
    this.weatherFx = null;
    this.auraGfx?.destroy();
    this.draftGfx?.destroy();
    this.draftGfx = null;
    this.countdownText?.destroy();
    this.countdownText = null;
    this.speedLinesGfx?.destroy();
    this.skyTintOverlay?.destroy();
    this.skyTintOverlay = null;
    this.finishGantry?.destroy();
    this.finishGantry = null;
    for (const r of this.rivals) r.destroy();
    this.rivals = [];
    this.bestFlagSprite?.destroy();
    this.bestFlagSprite = null;
    if (this.ghostArt) {
      this.ghostArt.body.destroy(true);
      this.ghostArt.wheels.forEach((w) => w.destroy(true));
      this.ghostArt = null;
    }
    this.reviveModal?.remove();
    this.reviveModal = null;
    document.getElementById('hr-revive-sheet')?.remove();
    this.headlight?.destroy();
    this.terrain?.destroy();
    if (this.vehicle) destroyVehicle(this, this.vehicle);
    this.pedals?.destroy();
    this.hud?.destroy();
    this.chrome?.destroy();
    this.chrome = null;
    this.uiObjects.clear();
    if (this.uiCam) {
      this.cameras.remove(this.uiCam, true);
      this.uiCam = null;
    }
    for (const p of this.pickups) {
      try {
        this.matter.world.remove(p.body);
        p.sprite.destroy();
      } catch {
        /* ignore */
      }
    }
    this.pickups = [];
    for (const prop of this.props) {
      try {
        if (prop.sprite.scene) prop.sprite.destroy();
      } catch {
        /* ignore */
      }
    }
    this.props = [];
    this.pauseOverlay?.destroy(true);
    audioBus.stopEngine();
  }
}
