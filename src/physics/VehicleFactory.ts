import Phaser from 'phaser';
import type { VehicleDef } from '../data/vehicles';
import type { VehicleProgress } from '../systems/SaveSystem';
import {
  awdUnlocked,
  awdTorqueShare,
  engineMult,
  tiresMult,
  suspensionMult,
} from '../data/upgrades';
import { createVehicleArt } from '../game/VehicleVisual';

export interface VehicleRuntime {
  chassis: MatterJS.BodyType;
  def: VehicleDef;
  progress: VehicleProgress;
  visual: Phaser.GameObjects.Container;
  wheelSprites: Phaser.GameObjects.Container[];
  wheelOffsets: { x: number; y: number }[];
  wheelSpin: number[];
  grounded: boolean[];
  axleDrop: number;
}

export const CAT_VEHICLE = 0x0002;
export const CAT_GROUND = 0x0001;
export const CAT_PICKUP = 0x0008;

export function createVehicle(
  scene: Phaser.Scene,
  def: VehicleDef,
  progress: VehicleProgress,
  x: number,
  surfaceY: number,
): VehicleRuntime {
  const matter = scene.matter;
  const wx = def.wheelBase / 2;
  const axleDrop = def.chassisHeight * 0.35 + 8;
  const chassisY = surfaceY - def.wheelRadius - axleDrop;

  const chassis = matter.add.rectangle(
    x,
    chassisY,
    def.chassisWidth * 0.7,
    Math.max(14, def.chassisHeight * 0.5),
    {
      label: 'chassis',
      density: 0.002 * def.mass,
      friction: 0,
      frictionAir: 0,
      restitution: 0,
      ignoreGravity: true,
      collisionFilter: {
        category: CAT_VEHICLE,
        mask: 0,
      },
    },
  ) as MatterJS.BodyType;

  matter.body.setInertia(chassis, Infinity);

  matter.body.setVelocity(chassis, { x: 0, y: 0 });
  matter.body.setAngularVelocity(chassis, 0);
  matter.body.setAngle(chassis, 0);

  const art = createVehicleArt(scene, def, x, chassisY, 1);
  // Race positions wheels each frame — clear garage preview offsets
  art.wheels[0].setPosition(x, chassisY);
  art.wheels[1].setPosition(x, chassisY);

  return {
    chassis,
    def,
    progress,
    visual: art.body,
    wheelSprites: art.wheels,
    wheelOffsets: [
      { x: -wx, y: axleDrop },
      { x: wx, y: axleDrop },
    ],
    wheelSpin: [0, 0],
    grounded: [true, true],
    axleDrop,
  };
}

export function syncVehicleVisuals(
  v: VehicleRuntime,
  heightAt: (x: number) => number,
): void {
  const c = v.chassis;
  v.visual.setPosition(c.position.x, c.position.y);
  v.visual.setRotation(c.angle);

  const cos = Math.cos(c.angle);
  const sin = Math.sin(c.angle);

  for (let i = 0; i < 2; i++) {
    const off = v.wheelOffsets[i];
    let wx = c.position.x + off.x * cos - off.y * sin;
    let wy = c.position.y + off.x * sin + off.y * cos;

    const ground = heightAt(wx);
    const targetY = ground - v.def.wheelRadius;
    if (v.grounded[i] || wy > targetY - 8) {
      wy = targetY;
    }

    v.wheelSprites[i].setPosition(wx, wy);
    v.wheelSprites[i].setRotation(v.wheelSpin[i]);
  }
}

export function destroyVehicle(scene: Phaser.Scene, v: VehicleRuntime): void {
  scene.matter.world.remove(v.chassis);
  v.visual.destroy(true);
  v.wheelSprites.forEach((w) => w.destroy(true));
}

export function computeDriveStats(def: VehicleDef, progress: VehicleProgress) {
  const eng = engineMult(progress.engine);
  const sus = suspensionMult(progress.suspension);
  const tireF = def.baseFriction * tiresMult(progress.tires);
  const nativeAwd = def.drive === 'awd';
  const hasAwd = nativeAwd || awdUnlocked(progress.awd);
  const share = hasAwd
    ? nativeAwd
      ? 0.5 + awdTorqueShare(progress.awd) * 0.5
      : awdTorqueShare(progress.awd)
    : 0;
  const layout = def.drive === 'fwd' ? 1.05 : def.drive === 'awd' ? 1.12 : 1;
  return {
    accel: (2.6 + def.baseTorque * 11) * eng.torque * layout,
    maxSpeed: (4.6 + def.maxSpeed * 6.5) * eng.speed,
    reverseSpeed: (def.drive === 'rwd' ? 2.8 : 2.3) * eng.speed,
    tireF,
    airControl: def.airControl * 1.15,
    downforce: def.downforce,
    stability: 0.12 + sus.damp * 0.07 + sus.stiff * 0.035,
    awdBonus: 1 + share * 0.38,
    damp: def.suspensionDamping * sus.damp,
    jumpPower: 11 + (1.2 - def.mass) * 2,
    climbAssist: 1.08 + (nativeAwd || hasAwd ? 0.18 : 0) + (progress.engine > 0 ? 0.1 : 0),
  };
}
