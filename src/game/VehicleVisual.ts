import Phaser from 'phaser';
import type { VehicleDef } from '../data/vehicles';

export type VehicleArtStyle =
  | 'bike'
  | 'truck'
  | 'monster'
  | 'racer'
  | 'bus'
  | 'tractor'
  | 'buggy'
  | 'cyber'
  | 'dozer';

export interface PaintOverride {
  color: number;
  accent: number;
}

/** Shared garage + race look so the selected vehicle matches in play. */
export function createVehicleArt(
  scene: Phaser.Scene,
  def: VehicleDef,
  x: number,
  y: number,
  scale = 1,
  paintOverride?: PaintOverride,
): { body: Phaser.GameObjects.Container; wheels: Phaser.GameObjects.Container[] } {
  const effectiveDef = paintOverride
    ? { ...def, color: paintOverride.color, accent: paintOverride.accent }
    : def;
  def = effectiveDef;
  const w = def.chassisWidth;
  const h = def.chassisHeight;
  const wx = def.wheelBase / 2;
  const wr = def.wheelRadius;
  const style = vehicleStyle(def);
  const chunky =
    style === 'monster' ||
    style === 'truck' ||
    style === 'buggy' ||
    style === 'tractor' ||
    style === 'bus' ||
    style === 'cyber' ||
    style === 'dozer';

  const parts: Phaser.GameObjects.GameObject[] = [];
  const bodyGfx = scene.add.graphics();

  // Soft ground shadow under the chassis
  bodyGfx.fillStyle(0x000000, 0.22);
  bodyGfx.fillEllipse(0, h * 0.55 + wr * 0.15, w * 0.95, 12);

  // Suspension arms + fender arches so wheels read as cleanly attached
  if (chunky) {
    const archY = h * 0.14;
    const armY = h * 0.34;
    bodyGfx.lineStyle(4, 0x2a2a2a, 1);
    bodyGfx.lineBetween(-wx * 0.82, armY, -wx, armY + wr * 0.32);
    bodyGfx.lineBetween(wx * 0.82, armY, wx, armY + wr * 0.32);
    bodyGfx.fillStyle(0x1c1c1c, 0.85);
    bodyGfx.fillEllipse(-wx, archY + wr * 0.08, wr * 1.38, wr * 0.76);
    bodyGfx.fillEllipse(wx, archY + wr * 0.08, wr * 1.38, wr * 0.76);
    bodyGfx.fillStyle(def.color, 1);
    bodyGfx.fillEllipse(-wx, archY, wr * 1.24, wr * 0.46);
    bodyGfx.fillEllipse(wx, archY, wr * 1.24, wr * 0.46);
  }

  bodyGfx.fillStyle(def.color, 1);
  if (style === 'bike') {
    bodyGfx.fillRoundedRect(-w * 0.45, -h * 0.4, w * 0.9, h * 0.82, 6);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillRect(-w * 0.1, -h * 1.2, 6, h * 1.05);
    bodyGfx.fillRoundedRect(-w * 0.35, -h * 0.9, w * 0.35, h * 0.45, 4);
  } else if (style === 'monster') {
    // Lifted bed + stout cab (monster truck silhouette)
    bodyGfx.fillRoundedRect(-w / 2, -h * 0.12, w, h * 0.74, 8);
    bodyGfx.fillStyle(0x222222, 1);
    bodyGfx.fillRoundedRect(-w * 0.48, h * 0.42, w * 0.96, h * 0.2, 4);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillRoundedRect(-w * 0.28, -h * 1.15, w * 0.56, h * 1.02, 7);
    bodyGfx.fillStyle(0xa8dcff, 0.95);
    bodyGfx.fillRoundedRect(-w * 0.2, -h * 1.05, w * 0.4, h * 0.42, 4);
    bodyGfx.fillStyle(0xff5722, 1);
    bodyGfx.fillTriangle(-w * 0.48, h * 0.05, -w * 0.12, -h * 0.25, -w * 0.12, h * 0.3);
    // Roll bar
    bodyGfx.lineStyle(5, 0xeeeeee, 1);
    bodyGfx.strokeRoundedRect(-w * 0.22, -h * 1.35, w * 0.44, h * 0.4, 4);
  } else if (style === 'truck') {
    bodyGfx.fillRoundedRect(-w / 2, -h * 0.18, w, h * 0.76, 7);
    bodyGfx.fillStyle(0x2a2a2a, 1);
    bodyGfx.fillRoundedRect(-w * 0.45, h * 0.38, w * 0.9, h * 0.22, 3);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillRoundedRect(-w * 0.12, -h * 1.2, w * 0.52, h * 1.0, 6);
    bodyGfx.fillStyle(0xa8dcff, 0.95);
    bodyGfx.fillRoundedRect(-w * 0.05, -h * 1.1, w * 0.38, h * 0.48, 4);
  } else if (style === 'bus') {
    // Shorter, thicker bus — not a tall rubber strip
    bodyGfx.fillRoundedRect(-w / 2, -h * 0.42, w, h * 1.0, 8);
    bodyGfx.fillStyle(def.accent, 1);
    for (let i = 0; i < 4; i++) {
      bodyGfx.fillRoundedRect(-w * 0.4 + i * w * 0.2, -h * 0.22, w * 0.12, h * 0.4, 2);
    }
    bodyGfx.fillStyle(0xa8dcff, 0.9);
    bodyGfx.fillRoundedRect(w * 0.28, -h * 0.22, w * 0.16, h * 0.4, 3);
  } else if (style === 'tractor') {
    bodyGfx.fillRoundedRect(-w * 0.35, -h * 0.18, w * 0.7, h * 0.76, 6);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillRoundedRect(-w * 0.15, -h * 1.15, w * 0.4, h * 0.9, 5);
    bodyGfx.fillStyle(0xa8dcff, 0.9);
    bodyGfx.fillRoundedRect(-w * 0.08, -h * 1.05, w * 0.28, h * 0.4, 3);
  } else if (style === 'cyber') {
    // Angular wedge Cyber Truck with glowing neon trim
    bodyGfx.fillPoints(
      [
        new Phaser.Math.Vector2(-w / 2, h * 0.56),
        new Phaser.Math.Vector2(-w * 0.46, -h * 0.2),
        new Phaser.Math.Vector2(w * 0.02, -h * 1.15),
        new Phaser.Math.Vector2(w * 0.48, -h * 0.15),
        new Phaser.Math.Vector2(w / 2, h * 0.56),
      ],
      true,
    );
    bodyGfx.lineStyle(3, def.accent, 1);
    bodyGfx.lineBetween(-w * 0.45, 0, w * 0.46, 0);
    bodyGfx.fillStyle(0x80deea, 0.85);
    bodyGfx.fillPoints(
      [
        new Phaser.Math.Vector2(-w * 0.25, -h * 0.25),
        new Phaser.Math.Vector2(w * 0.02, -h * 0.95),
        new Phaser.Math.Vector2(w * 0.34, -h * 0.25),
      ],
      true,
    );
  } else if (style === 'dozer') {
    // Heavy armored bulldozer body + front steel plow blade
    bodyGfx.fillRoundedRect(-w / 2, -h * 0.18, w * 0.92, h * 0.76, 6);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillRoundedRect(-w * 0.3, -h * 1.15, w * 0.48, h * 0.95, 5);
    bodyGfx.fillStyle(0xa8dcff, 0.9);
    bodyGfx.fillRoundedRect(-w * 0.22, -h * 1.02, w * 0.34, h * 0.45, 3);
    // Steel front plow
    bodyGfx.fillStyle(0xb0bec5, 1);
    bodyGfx.fillPoints(
      [
        new Phaser.Math.Vector2(w * 0.42, h * 0.72),
        new Phaser.Math.Vector2(w * 0.64, h * 0.72),
        new Phaser.Math.Vector2(w * 0.56, -h * 0.35),
        new Phaser.Math.Vector2(w * 0.42, -h * 0.1),
      ],
      true,
    );
    bodyGfx.lineStyle(3, 0x37474f, 1);
    bodyGfx.lineBetween(w * 0.56, -h * 0.35, w * 0.64, h * 0.72);
  } else if (style === 'racer') {
    bodyGfx.fillRoundedRect(-w / 2, -h * 0.18, w, h * 0.74, 10);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillTriangle(-w * 0.1, -h * 0.85, w * 0.45, -h * 0.05, -w * 0.05, -h * 0.05);
    bodyGfx.fillStyle(0xa8dcff, 0.9);
    bodyGfx.fillRoundedRect(-w * 0.2, -h * 0.75, w * 0.35, h * 0.4, 3);
  } else {
    // Default buggy / lifted SUV look
    bodyGfx.fillRoundedRect(-w / 2, -h * 0.14, w, h * 0.74, 8);
    bodyGfx.fillStyle(0xffffff, 0.15);
    bodyGfx.fillRoundedRect(-w / 2 + 4, -h * 0.08, w - 8, h * 0.22, 4);
    bodyGfx.fillStyle(def.accent, 1);
    bodyGfx.fillRoundedRect(-w * 0.28, -h * 1.05, w * 0.52, h * 0.85, 6);
    bodyGfx.fillStyle(0xa8dcff, 0.95);
    bodyGfx.fillRoundedRect(-w * 0.22, -h * 0.95, w * 0.38, h * 0.42, 4);
  }

  // Patrol light bar
  if (def.id === 'patrol_cruiser') {
    bodyGfx.fillStyle(0xff1744, 1);
    bodyGfx.fillRect(-14, -h * 1.15, 12, 6);
    bodyGfx.fillStyle(0x2979ff, 1);
    bodyGfx.fillRect(2, -h * 1.15, 12, 6);
  }

  // Headlights / taillights
  bodyGfx.fillStyle(0xfff4b0, 1);
  bodyGfx.fillRoundedRect(w / 2 - 11, -2, 10, 9, 2);
  bodyGfx.fillStyle(0xff4d4d, 1);
  bodyGfx.fillRoundedRect(-w / 2, -2, 8, 9, 2);

  parts.push(bodyGfx);

  const headY =
    style === 'bike'
      ? -h * 1.45
      : style === 'truck' || style === 'monster'
        ? -h * 1.35
        : style === 'bus'
          ? -h * 0.28
          : -h * 1.2;
  const headX =
    style === 'bike' ? -w * 0.15 : style === 'bus' ? w * 0.24 : -w * 0.04;
  const headR = style === 'bus' ? 6 : 9;
  const head = scene.add.circle(headX, headY, headR, 0xffe0b0);
  head.setStrokeStyle(2, 0xd4a574);
  parts.push(head);

  const body = scene.add.container(x, y, parts).setDepth(20).setScale(scale);

  const makeWheel = (): Phaser.GameObjects.Container => {
    const g = scene.add.graphics();
    const rim =
      style === 'truck' || style === 'monster' || style === 'tractor' || style === 'buggy'
        ? 0x4a4a4a
        : 0xd8d8d8;
    const tireW = style === 'monster' ? 7 : chunky ? 5 : 4;
    // Thick tire
    g.fillStyle(0x0d0d0d, 1);
    g.fillCircle(0, 0, wr);
    g.lineStyle(tireW, 0x2b2b2b, 1);
    g.strokeCircle(0, 0, wr - 2);
    // Tread notches
    g.lineStyle(2, 0x3a3a3a, 1);
    const treads = style === 'monster' ? 10 : 8;
    for (let i = 0; i < treads; i++) {
      const a = (i / treads) * Math.PI * 2;
      g.lineBetween(
        Math.cos(a) * (wr - 3),
        Math.sin(a) * (wr - 3),
        Math.cos(a) * wr,
        Math.sin(a) * wr,
      );
    }
    g.fillStyle(rim, 1);
    g.fillCircle(0, 0, wr * (style === 'monster' ? 0.42 : 0.48));
    g.fillStyle(0x666666, 1);
    g.fillCircle(0, 0, wr * 0.22);
    g.fillStyle(0x222222, 1);
    g.fillCircle(0, 0, wr * 0.1);
    g.lineStyle(2, 0xaaaaaa, 1);
    const spokes = style === 'monster' ? 6 : 5;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      g.lineBetween(
        0,
        0,
        Math.cos(a) * wr * 0.4,
        Math.sin(a) * wr * 0.4,
      );
    }
    return scene.add.container(0, 0, [g]).setDepth(21).setScale(scale);
  };

  const wheels = [makeWheel(), makeWheel()];
  wheels[0].setPosition(x - wx * scale, y + (h * 0.45 + wr * 0.15) * scale);
  wheels[1].setPosition(x + wx * scale, y + (h * 0.45 + wr * 0.15) * scale);

  return { body, wheels };
}

export function vehicleStyle(def: VehicleDef): VehicleArtStyle {
  if (def.id === 'dune_bike') return 'bike';
  if (def.id === 'monster_mash') return 'monster';
  if (def.id === 'school_bus') return 'bus';
  if (def.id === 'farm_tractor') return 'tractor';
  if (def.id === 'cyber_truck') return 'cyber';
  if (def.id === 'mega_dozer') return 'dozer';
  if (def.id === 'thunder_truck' || def.id === 'iron_crawler') return 'truck';
  if (def.id === 'arrow_racer' || def.id === 'patrol_cruiser') return 'racer';
  return 'buggy';
}
