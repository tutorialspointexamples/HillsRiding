import Phaser from 'phaser';
import type { VehicleDef } from '../data/vehicles';

export type VehicleArtStyle = 'bike' | 'truck' | 'monster' | 'racer' | 'bus' | 'tractor' | 'buggy';

/** Shared garage + race look so the selected vehicle matches in play. */
export function createVehicleArt(
  scene: Phaser.Scene,
  def: VehicleDef,
  x: number,
  y: number,
  scale = 1,
): { body: Phaser.GameObjects.Container; wheels: Phaser.GameObjects.Container[] } {
  const w = def.chassisWidth;
  const h = def.chassisHeight;
  const wx = def.wheelBase / 2;
  const style = vehicleStyle(def);

  const parts: Phaser.GameObjects.GameObject[] = [];
  const bodyGfx = scene.add.graphics();

  bodyGfx.fillStyle(0x000000, 0.2);
  bodyGfx.fillEllipse(0, h * 0.55, w * 0.9, 10);

  bodyGfx.fillStyle(def.color, 1);
  if (style === 'bike') {
    bodyGfx.fillRoundedRect(-w * 0.45, -h * 0.4, w * 0.9, h * 0.9, 6);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillRect(-w * 0.1, -h * 1.2, 6, h * 1.1);
    bodyGfx.fillRoundedRect(-w * 0.35, -h * 0.9, w * 0.35, h * 0.45, 4);
  } else if (style === 'monster') {
    bodyGfx.fillRoundedRect(-w / 2, -h * 0.2, w, h, 10);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillRoundedRect(-w * 0.25, -h * 1.2, w * 0.5, h * 0.95, 8);
    bodyGfx.fillStyle(0xa8dcff, 0.95);
    bodyGfx.fillRoundedRect(-w * 0.18, -h * 1.1, w * 0.36, h * 0.45, 4);
    // Flame stripe
    bodyGfx.fillStyle(0xff5722, 1);
    bodyGfx.fillTriangle(-w * 0.45, 0, -w * 0.1, -h * 0.35, -w * 0.1, h * 0.25);
  } else if (style === 'truck') {
    bodyGfx.fillRoundedRect(-w / 2, -h * 0.35, w, h * 1.1, 6);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillRoundedRect(-w * 0.15, -h * 1.35, w * 0.55, h * 1.05, 5);
    bodyGfx.fillStyle(0xa8dcff, 0.95);
    bodyGfx.fillRoundedRect(-w * 0.08, -h * 1.25, w * 0.4, h * 0.5, 4);
  } else if (style === 'bus') {
    bodyGfx.fillRoundedRect(-w / 2, -h * 0.6, w, h * 1.4, 8);
    bodyGfx.fillStyle(def.accent, 1);
    for (let i = 0; i < 4; i++) {
      bodyGfx.fillRect(-w * 0.4 + i * w * 0.2, -h * 0.35, w * 0.12, h * 0.45);
    }
    bodyGfx.fillStyle(0xa8dcff, 0.9);
    bodyGfx.fillRoundedRect(w * 0.28, -h * 0.35, w * 0.16, h * 0.45, 3);
  } else if (style === 'tractor') {
    bodyGfx.fillRoundedRect(-w * 0.35, -h * 0.3, w * 0.7, h, 6);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillRoundedRect(-w * 0.15, -h * 1.25, w * 0.4, h * 0.9, 5);
    bodyGfx.fillStyle(0xa8dcff, 0.9);
    bodyGfx.fillRoundedRect(-w * 0.08, -h * 1.15, w * 0.28, h * 0.4, 3);
  } else if (style === 'racer') {
    bodyGfx.fillRoundedRect(-w / 2, -h * 0.2, w, h * 0.85, 10);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillTriangle(-w * 0.1, -h * 0.9, w * 0.45, -h * 0.1, -w * 0.05, -h * 0.1);
    bodyGfx.fillStyle(0xa8dcff, 0.9);
    bodyGfx.fillRoundedRect(-w * 0.2, -h * 0.85, w * 0.35, h * 0.45, 3);
  } else {
    bodyGfx.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    bodyGfx.fillStyle(0xffffff, 0.2);
    bodyGfx.fillRoundedRect(-w / 2 + 4, -h / 2 + 2, w - 8, h * 0.28, 4);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillRoundedRect(-w * 0.28, -h * 1.15, w * 0.52, h * 0.85, 6);
    bodyGfx.fillStyle(0xa8dcff, 0.95);
    bodyGfx.fillRoundedRect(-w * 0.22, -h * 1.05, w * 0.38, h * 0.48, 4);
  }

  // Patrol light bar
  if (def.id === 'patrol_cruiser') {
    bodyGfx.fillStyle(0xff1744, 1);
    bodyGfx.fillRect(-14, -h * 1.25, 12, 6);
    bodyGfx.fillStyle(0x2979ff, 1);
    bodyGfx.fillRect(2, -h * 1.25, 12, 6);
  }

  bodyGfx.fillStyle(0xfff4b0, 1);
  bodyGfx.fillRoundedRect(w / 2 - 10, -3, 9, 8, 2);
  bodyGfx.fillStyle(0xff4d4d, 1);
  bodyGfx.fillRoundedRect(-w / 2, -3, 7, 8, 2);

  parts.push(bodyGfx);

  const headY =
    style === 'bike'
      ? -h * 1.45
      : style === 'truck' || style === 'monster'
        ? -h * 1.5
        : style === 'bus'
          ? -h * 1.1
          : -h * 1.32;
  const head = scene.add.circle(
    style === 'bike' ? -w * 0.15 : -w * 0.04,
    headY,
    9,
    0xffe0b0,
  );
  head.setStrokeStyle(2, 0xd4a574);
  parts.push(head);

  const body = scene.add.container(x, y, parts).setDepth(20).setScale(scale);

  const makeWheel = (): Phaser.GameObjects.Container => {
    const g = scene.add.graphics();
    const rim =
      style === 'truck' || style === 'monster' || style === 'tractor'
        ? 0x555555
        : 0xd8d8d8;
    g.fillStyle(0x111111, 1);
    g.fillCircle(0, 0, def.wheelRadius);
    g.lineStyle(style === 'monster' ? 6 : 4, 0x3a3a3a, 1);
    g.strokeCircle(0, 0, def.wheelRadius - 1);
    g.fillStyle(rim, 1);
    g.fillCircle(0, 0, def.wheelRadius * (style === 'monster' ? 0.4 : 0.48));
    g.fillStyle(0x444444, 1);
    g.fillCircle(0, 0, def.wheelRadius * 0.16);
    g.lineStyle(2, 0x999999, 1);
    const spokes = style === 'monster' ? 6 : 5;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      g.lineBetween(
        0,
        0,
        Math.cos(a) * def.wheelRadius * 0.42,
        Math.sin(a) * def.wheelRadius * 0.42,
      );
    }
    return scene.add.container(0, 0, [g]).setDepth(19).setScale(scale);
  };

  const wheels = [makeWheel(), makeWheel()];
  wheels[0].setPosition(x - wx * scale, y + (h * 0.5 + 8) * scale);
  wheels[1].setPosition(x + wx * scale, y + (h * 0.5 + 8) * scale);

  return { body, wheels };
}

export function vehicleStyle(def: VehicleDef): VehicleArtStyle {
  if (def.id === 'dune_bike') return 'bike';
  if (def.id === 'monster_mash') return 'monster';
  if (def.id === 'school_bus') return 'bus';
  if (def.id === 'farm_tractor') return 'tractor';
  if (def.id === 'thunder_truck' || def.id === 'iron_crawler') return 'truck';
  if (def.id === 'arrow_racer' || def.id === 'patrol_cruiser') return 'racer';
  return 'buggy';
}
