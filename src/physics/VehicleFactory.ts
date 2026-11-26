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
import { createVehicleArt, type PaintOverride } from '../game/VehicleVisual';
import { getPaint } from '../data/paints';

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

  const paint = getPaint(progress.paintId);
  const paintOverride: PaintOverride | undefined =
    paint.color !== null && paint.accent !== null
      ? { color: paint.color, accent: paint.accent }
      : undefined;
  const art = createVehicleArt(scene, def, x, chassisY, 1, paintOverride);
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

/** Max visual suspension travel (px) so wheels never clip up into the cab. */
const WHEEL_SUSP_UP = 4;
const WHEEL_SUSP_DOWN = 6;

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
    // Rigid axle world position — wheels stay under the chassis.
    const axleX = c.position.x + off.x * cos - off.y * sin;
    const axleY = c.position.y + off.x * sin + off.y * cos;

    let wx = axleX;
    let wy = axleY;

    // Grounded: gentle suspension travel toward terrain without jamming into body.
    if (v.grounded[i]) {
      const targetY = heightAt(axleX) - v.def.wheelRadius;
      const dy = Math.max(
        -WHEEL_SUSP_UP,
        Math.min(WHEEL_SUSP_DOWN, targetY - axleY),
      );
      wy = axleY + dy;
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
    accel: (2.1 + def.baseTorque * 8.5) * (1 + (eng.torque - 1) * 0.55) * layout,
    maxSpeed: (3.8 + def.maxSpeed * 4.4) * (1 + (eng.speed - 1) * 0.65),
    reverseSpeed: (def.drive === 'rwd' ? 2.4 : 2.1) * (1 + (eng.speed - 1) * 0.5),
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
