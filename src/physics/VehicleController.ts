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

  setInputs(gas: boolean, brake: boolean, jump = false): void {
    if (this.isSettling()) {
      this.gas = false;
      this.brake = false;
      this.jumpRequest = false;
      return;
    }
    this.gas = gas;
    this.brake = brake;
    if (jump) this.jumpRequest = true;
  }

  markGrounded(): void {
    this.airborne = false;
  }

  isGrounded(): boolean {
    return !this.airborne && !this._overGap;
  }

  isSettling(): boolean {
    return this.now < this.settleMs;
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
    if (this.jumpCooldown > 0) this.jumpCooldown -= deltaSec;

    const v = this.vehicle;
    const stats = computeDriveStats(v.def, v.progress);
    const body = v.chassis;
    const x = body.position.x;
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
    const grip = Math.max(0.28, stats.tireF * surfaceFriction) * stats.awdBonus;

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
      const maxSpd = stats.maxSpeed * grip * (1 - climb * diff.climbSpeedCut);

      const slopeForce =
        Math.sin(slope) * stage.gravityY * 15 * diff.slopeGravityMult;
      this.speedAlong += slopeForce * deltaSec * 60;
      if (this.speedAlong < 0 && braking === 0) this.speedAlong = 0;

      if (throttle === 0 && braking === 0 && this.speedAlong < 0.6) {
        this.speedAlong *= Math.pow(0.06, deltaSec);
        if (this.speedAlong < 0.08) this.speedAlong = 0;
      }

      if (throttle > 0) {
        const climbFactor =
          (1 - climb * diff.climbPowerCut) *
          (climb > 0.2 ? stats.climbAssist : 1);
        this.speedAlong +=
          (maxSpd - this.speedAlong) *
          Math.min(1, stats.accel * 0.95 * grip * climbFactor * deltaSec);
        if (climb > 0.2) {
          this.speedAlong += stats.accel * grip * climb * 0.38 * deltaSec * 45;
        }
        if (this.speedAlong > maxSpd) this.speedAlong = maxSpd;

        if (climb > 0.32) {
          this.tipBack += climb * throttle * 0.55 * diff.tipMult * deltaSec * 60;
        }
      } else if (braking > 0) {
        if (this.speedAlong > 0.25) {
          this.speedAlong *= Math.pow(0.035, deltaSec);
        } else {
          this.speedAlong -= stats.accel * 0.4 * grip * deltaSec * 32;
          const rev = -stats.reverseSpeed * grip * 0.6;
          if (this.speedAlong < rev) this.speedAlong = rev;
        }
        this.tipBack *= Math.pow(0.05, deltaSec);
      } else {
        this.tipBack *= Math.pow(0.16, deltaSec);
      }

      if (climb < 0.25 || throttle === 0) {
        this.tipBack *= Math.pow(0.1, deltaSec);
      }
      this.tipBack = Math.max(0, Math.min(diff.tipMax, this.tipBack));

      if (this.tipBack > diff.tipMax * 0.82 && climb > 0.38) {
        this.speedAlong *= 0.5;
        this.tipBack = diff.tipMax * 0.45;
      }

      if (
        diff.id !== 'easy' &&
        this.tipBack > diff.tipMax * 0.92 &&
        climb > 0.5
      ) {
        this.launchIntoAir(slope - this.tipBack);
        this.airVx *= 0.4;
        this.airVy = -1.5;
        this.matterBody.setAngle(body, slope - this.tipBack);
        this.tipBack = 0;
      }

      let newX = x + Math.cos(slope) * this.speedAlong * deltaSec * 60;
      if (newX < this.minX) {
        newX = this.minX;
        if (this.speedAlong < 0) this.speedAlong = 0;
      }

      const newSlope = sampleSlope(stage, newX);
      const blendAngle = slope + (newSlope - slope) * 0.65 - this.tipBack;
      const leaveGround =
        this.speedAlong > 6.2 &&
        newSlope - slope < -0.14 &&
        Math.sin(slope) < -0.1;

      if (leaveGround || isTerrainGap(stage, newX, gaps)) {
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

      this.airVy += stage.gravityY * 980 * 0.038 * deltaSec;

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
        const tip =
          stats.airControl * (throttle - braking) * 2.4 * diff.airTipMult;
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
    this.airVy =
      Math.sin(slope) * this.speedAlong - Math.max(0, this.speedAlong) * 0.06;
    this.vehicle.grounded[0] = false;
    this.vehicle.grounded[1] = false;
  }

  speed(): number {
    if (this.airborne) return Math.hypot(this.airVx, this.airVy);
    return Math.abs(this.speedAlong);
  }
}
