import type { VehicleRuntime } from './VehicleFactory';
import { computeDriveStats } from './VehicleFactory';
import type { StageDef } from '../data/stages';
import type { DifficultyDef } from '../data/difficulty';
import { getDifficulty } from '../data/difficulty';
import { sampleSlope, isTerrainGap } from './SurfaceMaterials';

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class VehicleController {
  gas = false;
  brake = false;
  nitro = false;
  private jumpRequest = false;
  now = 0;
  private settleMs = 600;
  private speedAlong = 0;
  private airborne = false;
  private airVx = 0;
  private airVy = 0;
  private tipBack = 0;
  private _overGap = false;
  private jumpCooldown = 0;
  private airMs = 0;
  /** True while airborne from an intentional JUMP (not gap / tip). */
  private fromJump = false;
  minX = 120;
  difficulty: DifficultyDef = getDifficulty('normal');
  lastClimb = 0;
  crashedLanding = false;
  /** Alignment error (rad) recorded on the most recent landing. */
  lastLandingAlignErr = 1;
  /** True for one frame after landing from a non-trivial jump/air. */
  justLanded = false;
  lastLandingAirSec = 0;
  /** Tuning Part: Turbo Wing (+35% air spin & softer fall). */
  turboWing = false;
  /** Daily Event modifier: +30% traction & speed. */
  superGrip = false;
  /** Holds player on the start grid during Cup/Boss 3-2-1-GO countdown. */
  raceHold = false;
  /** Active slipstream drafting behind a rival vehicle (+18% speed & accel). */
  drafting = false;

  constructor(
    private vehicle: VehicleRuntime,
    private matterBody: {
      setAngle: (body: MatterJS.BodyType, angle: number) => void;
      setAngularVelocity: (body: MatterJS.BodyType, v: number) => void;
      setVelocity: (body: MatterJS.BodyType, v: { x: number; y: number }) => void;
      setPosition: (body: MatterJS.BodyType, pos: { x: number; y: number }) => void;
    },
  ) {}

  setDifficulty(d: DifficultyDef): void {
    this.difficulty = d;
  }

  setInputs(gas: boolean, brake: boolean, jump = false, nitro = false): void {
    if (this.isSettling()) {
      this.gas = false;
      this.brake = false;
      this.nitro = false;
      this.jumpRequest = false;
      return;
    }
    this.gas = gas;
    this.brake = brake;
    this.nitro = nitro;
    if (jump) this.jumpRequest = true;
  }

  getTipBack(): number {
    return this.tipBack;
  }

  isFromJump(): boolean {
    return this.fromJump;
  }

  /** Instant forward speed surge (boost pad, perfect landing, etc.). */
  applyBoost(impulse: number): void {
    const stats = computeDriveStats(this.vehicle.def, this.vehicle.progress);
    const cap = Math.min(11.8, stats.maxSpeed * 1.28);
    if (!this.airborne) {
      this.speedAlong = Math.min(cap, Math.max(this.speedAlong, 2.2) + impulse * 0.72);
    } else {
      this.airVx = Math.min(cap, this.airVx + impulse * 0.55);
    }
  }

  /** Brief slowdown from mud pits or slow boulder hits. */
  applySlowdown(factor: number): void {
    if (!this.airborne) {
      const f = Number.isFinite(factor) ? Math.max(0.3, Math.min(1, factor)) : 0.72;
      this.speedAlong *= f;
    }
  }

  /** Launch off a track kicker ramp — modest controlled hop without giant auto-jumps. */
  launchFromRamp(power: number, rampAngle: number): void {
    if (this.airborne) return;
    const cappedPower = Math.min(power, 4.0);
    const baseSpd = Math.max(this.speedAlong, 4.5);
    this.airborne = true;
    this.fromJump = true;
    this.airMs = 0;
    this.tipBack = 0;
    this.airVx = Math.cos(rampAngle) * Math.min(11.5, baseSpd + cappedPower * 0.25);
    this.airVy = Math.max(-4.2, Math.sin(rampAngle) * baseSpd * 0.35 - cappedPower);
    const body = this.vehicle.chassis;
    this.matterBody.setPosition(body, {
      x: body.position.x,
      y: body.position.y - 10,
    });
    this.matterBody.setAngle(body, rampAngle);
    this.matterBody.setAngularVelocity(body, 0);
    this.vehicle.grounded[0] = false;
    this.vehicle.grounded[1] = false;
  }

  /** Crash Shield rescue: bounce upright and keep rolling safely. */
  rescueFromCrash(heightAt: (x: number) => number, stage: StageDef): void {
    const body = this.vehicle.chassis;
    const x = Math.max(this.minX, body.position.x);
    const slope = sampleSlope(stage, x);
    this.crashedLanding = false;
    this.tipBack = 0;
    this.airborne = true;
    this.fromJump = true;
    this.airMs = 0;
    this.airVx = Math.max(3.5, this.speedAlong * 0.65);
    this.airVy = -6.5;
    const y = Math.min(body.position.y, this.rideHeight(heightAt, x) - 24);
    this.matterBody.setPosition(body, { x, y });
    this.matterBody.setAngle(body, slope);
    this.matterBody.setAngularVelocity(body, 0);
    this.vehicle.grounded[0] = false;
    this.vehicle.grounded[1] = false;
  }

  markGrounded(): void {
    this.airborne = false;
  }

  isGrounded(): boolean {
    return !this.airborne && !this._overGap;
  }

  isSettling(): boolean {
    return this.raceHold || this.now < this.settleMs;
  }

  isInverted(): boolean {
    return Math.abs(wrapAngle(this.vehicle.chassis.angle)) > 2.0;
  }

  update(
    deltaSec: number,
    surfaceFriction: number,
    heightAt: (x: number) => number,
    stage: StageDef,
  ): void {
    this.now += deltaSec * 1000;
    this.justLanded = false;
    if (this.jumpCooldown > 0) this.jumpCooldown -= deltaSec;

    const v = this.vehicle;
    const stats = computeDriveStats(v.def, v.progress);
    const body = v.chassis;
    // Recover cleanly if Matter.js or a bad frame ever produced NaN/Infinity
    if (!Number.isFinite(this.speedAlong)) this.speedAlong = 0;
    if (!Number.isFinite(this.airVx)) this.airVx = 0;
    if (!Number.isFinite(this.airVy)) this.airVy = 0;
    const x = Number.isFinite(body.position.x) ? body.position.x : this.minX;
    const diff = this.difficulty;
    const gaps = diff.enableGaps;

    this._overGap = isTerrainGap(stage, x, gaps);

    if (this.isSettling()) {
      this.tipBack = 0;
      this.pinToGround(heightAt, Math.max(this.minX, body.position.x), 0);
      this.speedAlong = 0;
      this.airborne = false;
      this.fromJump = false;
      this.airVx = 0;
      this.airVy = 0;
      this.jumpRequest = false;
      v.grounded[0] = true;
      v.grounded[1] = true;
      return;
    }

    const slope = sampleSlope(stage, x);
    const throttle = this.gas ? 1 : 0;
    const braking = this.brake ? 1 : 0;
    const grip =
      Math.max(0.28, stats.tireF * surfaceFriction) *
      stats.awdBonus *
      (this.superGrip ? 1.3 : 1);

    if (this.jumpRequest && this.isGrounded() && this.jumpCooldown <= 0) {
      this.jumpRequest = false;
      this.jumpCooldown = 0.3;
      this.doJump(slope, stats.jumpPower);
    } else {
      this.jumpRequest = false;
    }

    if (this._overGap && !this.airborne) {
      this.launchIntoAir(slope);
    }

    if (!this.airborne) {
      const climb = Math.max(0, -Math.sin(slope));
      this.lastClimb = climb;
      const boosting = this.nitro && braking === 0;
      const draftSpeedMult = this.drafting && braking === 0 ? 1.12 : 1;
      const draftAccelMult = this.drafting && braking === 0 ? 1.18 : 1;
      const speedMult = (boosting ? 1.24 : 1) * draftSpeedMult;
      const accelMult = (boosting ? 1.38 : 1) * draftAccelMult;
      const climbCut = boosting ? diff.climbSpeedCut * 0.55 : diff.climbSpeedCut;
      // Cap grip's effect on top speed so tire/4WD upgrades improve traction & hill climb
      // without multiplying top speed by 2x-3.8x.
      const speedGrip = Math.min(1.08, grip);
      const maxSpd = Math.min(
        11.8,
        stats.maxSpeed * speedMult * speedGrip * (1 - climb * climbCut),
      );

      const slopeForce =
        Math.sin(slope) *
        stage.gravityY *
        13 *
        diff.slopeGravityMult *
        (climb > 0 && (throttle > 0 || boosting) ? 0.38 : 1);
      this.speedAlong += slopeForce * deltaSec * 60;
      if (this.speedAlong < 0 && braking === 0) this.speedAlong = 0;

      if (throttle === 0 && !boosting && braking === 0) {
        // Smooth rolling drag when coasting with Auto-Drive OFF
        this.speedAlong *= Math.pow(this.speedAlong < 0.8 ? 0.08 : 0.45, deltaSec);
        if (this.speedAlong < 0.08) this.speedAlong = 0;
      }

      if (throttle > 0 || boosting) {
        const climbFactor =
          (1 - climb * (boosting ? diff.climbPowerCut * 0.55 : diff.climbPowerCut)) *
          (climb > 0.2 ? stats.climbAssist : 1);
        this.speedAlong +=
          (maxSpd - this.speedAlong) *
          Math.min(1, stats.accel * accelMult * 0.85 * Math.min(1.35, grip) * climbFactor * deltaSec);
        if (climb > 0.2) {
          this.speedAlong +=
            stats.accel * accelMult * Math.min(1.35, grip) * climb * 0.42 * deltaSec * 45;
        }
        // Guarantee a steady crawl so stock vehicles never deadlock at 0 on steep/icy hills
        const minClimbSpd = Math.max(1.35, maxSpd * 0.36);
        const effectiveCap = Math.max(maxSpd, minClimbSpd);
        if (this.speedAlong < minClimbSpd) {
          this.speedAlong = Math.min(
            minClimbSpd,
            this.speedAlong + 4.0 * deltaSec,
          );
        }
        if (this.speedAlong > effectiveCap) this.speedAlong = effectiveCap;

        if (climb > 0.32) {
          const effThrottle = boosting ? 1 : throttle;
          this.tipBack += climb * effThrottle * 0.32 * diff.tipMult * deltaSec * 60;
        }
      } else if (braking > 0) {
        if (this.speedAlong > 0.25) {
          this.speedAlong *= Math.pow(0.035, deltaSec);
        } else {
          this.speedAlong -= stats.accel * 0.4 * Math.min(1.3, grip) * deltaSec * 32;
          const rev = -stats.reverseSpeed * Math.min(1.1, grip) * 0.6;
          if (this.speedAlong < rev) this.speedAlong = rev;
        }
        this.tipBack *= Math.pow(0.04, deltaSec);
      } else {
        this.tipBack *= Math.pow(0.12, deltaSec);
      }

      // Prevent runaway downhill speeds even while coasting
      const downhillCap = Math.min(11.8, stats.maxSpeed * (boosting ? 1.32 : 1.25));
      if (this.speedAlong > downhillCap) {
        this.speedAlong =
          this.speedAlong + (downhillCap - this.speedAlong) * Math.min(1, deltaSec * 4);
      }

      if (climb < 0.25 || throttle === 0) {
        this.tipBack *= Math.pow(0.08, deltaSec);
      }
      // Keep trucks looking planted — never tip near-vertical on hills.
      const tipCap = Math.min(diff.tipMax, 0.45);
      this.tipBack = Math.max(0, Math.min(tipCap, this.tipBack));

      if (this.tipBack > tipCap * 0.82 && climb > 0.38 && this.speedAlong > 3.0) {
        this.speedAlong *= 0.65;
        this.tipBack = tipCap * 0.4;
      }

      let newX = x + Math.cos(slope) * this.speedAlong * deltaSec * 60;
      if (newX < this.minX) {
        newX = this.minX;
        if (this.speedAlong < 0) this.speedAlong = 0;
      }

      const newSlope = sampleSlope(stage, newX);
      // Stronger slope blend = smoother hill tracking, wheels stay planted like AI rivals.
      const blendAngle = slope + (newSlope - slope) * 0.82 - this.tipBack;

      if (isTerrainGap(stage, newX, gaps)) {
        this.pinToGround(heightAt, newX, blendAngle);
        this.launchIntoAir(newSlope);
        this.tipBack = 0;
      } else {
        this.pinToGround(heightAt, newX, blendAngle);
        v.grounded[0] = true;
        v.grounded[1] = true;
      }

      const spin = this.speedAlong * 0.11;
      v.wheelSpin[0] += spin;
      v.wheelSpin[1] += spin;
    } else {
      v.grounded[0] = false;
      v.grounded[1] = false;
      this.airMs += deltaSec * 1000;
      this.lastClimb = 0;

      const gravScale = this.turboWing && this.airVy > 0 ? 0.84 : 1;
      this.airVy += stage.gravityY * 980 * 0.038 * gravScale * deltaSec;
      if (this.nitro && braking === 0) {
        this.airVx = Math.min(
          stats.maxSpeed * 1.45,
          this.airVx + 0.18 * deltaSec * 60,
        );
      }

      let nx = body.position.x + this.airVx * deltaSec * 60;
      const ny = body.position.y + this.airVy * deltaSec * 60;
      if (nx < this.minX) {
        nx = this.minX;
        this.airVx = Math.max(0, this.airVx);
      }

      // Jump flights: gently level to the slope under the car (no free tip).
      if (this.fromJump) {
        const target = sampleSlope(stage, nx);
        const cur = wrapAngle(body.angle);
        const err = wrapAngle(target - cur);
        // Soft blend — avoid large angle snaps that can lock physics
        const blend = Math.min(0.35, 3.2 * deltaSec);
        this.matterBody.setAngle(body, cur + err * blend);
        this.matterBody.setAngularVelocity(body, 0);
      } else {
        const wingMult = this.turboWing ? 1.35 : 1;
        const tip =
          stats.airControl * wingMult * (throttle - braking) * 2.4 * diff.airTipMult;
        this.matterBody.setAngle(body, body.angle + tip * deltaSec * 60);
        this.matterBody.setAngularVelocity(body, tip);
      }

      this.matterBody.setPosition(body, { x: nx, y: ny });
      this.matterBody.setVelocity(body, { x: this.airVx, y: this.airVy });

      const landY = this.rideHeight(heightAt, nx);
      // Require falling (or enough air time) so we don't instantly re-land
      const falling = this.airVy >= -0.15;
      const minAir = this.fromJump ? 140 : 120;
      if (
        this.airMs > minAir &&
        falling &&
        !isTerrainGap(stage, nx, gaps) &&
        Number.isFinite(landY) &&
        ny >= landY - 2
      ) {
        this.landOnGround(heightAt, stage, nx, stats.maxSpeed);
      }

      v.wheelSpin[0] += (-throttle + braking) * 0.25;
      v.wheelSpin[1] += (-throttle + braking) * 0.25;
    }
  }

  /** Settle onto the surface under x — jumps always land upright. */
  private landOnGround(
    heightAt: (x: number) => number,
    stage: StageDef,
    nx: number,
    maxSpeed: number,
  ): void {
    const landSlope = sampleSlope(stage, nx);
    const landAngle = wrapAngle(this.vehicle.chassis.angle);
    const alignErr = Math.abs(wrapAngle(landAngle - landSlope));
    const wasJump = this.fromJump;
    const airSec = this.airMs / 1000;

    this.lastLandingAlignErr = alignErr;
    this.lastLandingAirSec = airSec;
    this.justLanded = airSec >= 0.3;

    this.airborne = false;
    this.airMs = 0;
    this.fromJump = false;
    this.tipBack = 0;

    this.speedAlong =
      this.airVx * Math.cos(landSlope) + this.airVy * Math.sin(landSlope);

    if (wasJump) {
      // Intentional jump: always plant upright on the slope
      if (!Number.isFinite(this.speedAlong) || this.speedAlong < 0) {
        this.speedAlong = 0;
      }
      this.speedAlong = Math.min(maxSpeed, this.speedAlong * 0.92);
      this.pinToGround(heightAt, Math.max(this.minX, nx), landSlope);
    } else {
      const diff = this.difficulty;
      if (alignErr > diff.crashLandAngle) {
        this.crashedLanding = true;
        this.speedAlong = 0;
      } else if (alignErr > 1.2) {
        this.speedAlong *= 0.35;
        this.tipBack = Math.min(diff.tipMax * 0.6, alignErr * 0.5);
      } else {
        this.speedAlong = Math.max(
          0,
          Math.min(maxSpeed, this.speedAlong * 0.9),
        );
      }
      this.pinToGround(
        heightAt,
        Math.max(this.minX, nx),
        landSlope - this.tipBack * 0.3,
      );
      if (this.isInverted()) this.speedAlong = 0;
    }

    this.vehicle.grounded[0] = true;
    this.vehicle.grounded[1] = true;
  }

  private doJump(slope: number, jumpPower: number): void {
    const boost = jumpPower * 0.85 + Math.max(0, this.speedAlong) * 0.12;
    this.airborne = true;
    this.fromJump = true;
    this.airMs = 0;
    this.tipBack = 0;
    this.airVx = Math.cos(slope) * Math.max(0, this.speedAlong);
    const body = this.vehicle.chassis;
    // Lift clear of the ground so we don't instantly re-collide
    this.matterBody.setPosition(body, {
      x: body.position.x,
      y: body.position.y - 18,
    });
    // Keep chassis aligned to takeoff slope for a clean arc
    this.matterBody.setAngle(body, slope);
    this.matterBody.setAngularVelocity(body, 0);
    this.airVy = Math.sin(slope) * this.speedAlong - boost;
    this.vehicle.grounded[0] = false;
    this.vehicle.grounded[1] = false;
  }

  private rideHeight(heightAt: (x: number) => number, x: number): number {
    const v = this.vehicle;
    return heightAt(x) - v.def.wheelRadius - v.axleDrop;
  }

  private pinToGround(
    heightAt: (x: number) => number,
    x: number,
    angle: number,
  ): void {
    const body = this.vehicle.chassis;
    const y = this.rideHeight(heightAt, x);
    this.matterBody.setPosition(body, { x, y });
    this.matterBody.setAngle(body, angle);
    this.matterBody.setAngularVelocity(body, 0);
    this.matterBody.setVelocity(body, {
      x: Math.cos(angle) * this.speedAlong,
      y: Math.sin(angle) * this.speedAlong,
    });
  }

  private launchIntoAir(slope: number): void {
    this.airborne = true;
    this.fromJump = false;
    this.airMs = 0;
    this.airVx = Math.cos(slope) * this.speedAlong;
    // Cap upward launch velocity so gaps never cause giant uncommanded jumps
    this.airVy = Math.max(-1.8, Math.sin(slope) * this.speedAlong * 0.5);
    this.vehicle.grounded[0] = false;
    this.vehicle.grounded[1] = false;
  }

  speed(): number {
    if (this.airborne) return Math.hypot(this.airVx, this.airVy);
    return Math.abs(this.speedAlong);
  }
}
