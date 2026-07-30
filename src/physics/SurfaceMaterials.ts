import type { StageDef } from '../data/stages';

/** Toggled by RaceScene from difficulty.enableGaps */
let terrainGapsEnabled = false;

export function setTerrainGapsEnabled(enabled: boolean): void {
  terrainGapsEnabled = enabled;
}

/** World Y of the driving surface (top of dirt). */
export function sampleHeight(stage: StageDef, x: number): number {
  const baseY = 500;
  const a = stage.amplitude * 1.0;
  const f = stage.frequency;

  if (x < 450) return baseY;

  const blendStart = 450;
  const blendEnd = 850;

  let y =
    Math.sin(x * f) * a +
    Math.sin(x * f * 2.05 + 1.1) * a * 0.38 +
    Math.sin(x * f * 0.4 + 3.7) * a * 0.48;

  y += Math.sin(x * 0.032 + 2) * stage.roughness * 0.3;
  y += Math.sin(x * 0.075) * stage.roughness * 0.12;

  const wall = Math.sin(x * f * 0.5 + 0.5);
  if (wall > 0.78) y -= (wall - 0.78) * a * 1.35;

  if (stage.id === 'highway') {
    const seg = Math.floor(x / 560);
    if (seg % 3 === 2) y = Math.min(y, -10 + Math.sin(x * 0.012) * 7);
    if (seg % 4 === 3) {
      const local = ((x % 560) + 560) % 560;
      if (local > 200 && local < 340) {
        y -= Math.sin(((local - 200) / 140) * Math.PI) * 28;
      }
    }
  }

  if (stage.id === 'cave_run') {
    y += Math.abs(Math.sin(x * 0.017)) * 26;
  }

  if (stage.id === 'lunar_ridge') {
    y += Math.sin(x * 0.0012) * 50;
  }

  if (x < blendEnd) {
    const t = (x - blendStart) / (blendEnd - blendStart);
    const s = t * t * (3 - 2 * t);
    y *= s;
  }

  if (isTerrainGap(stage, x)) return 2000;

  return baseY + y;
}

export function isTerrainGap(
  stage: StageDef,
  x: number,
  enabled: boolean = terrainGapsEnabled,
): boolean {
  if (!enabled || stage.id !== 'highway' || x < 1000) return false;
  const seg = Math.floor(x / 560);
  if (seg % 4 !== 3) return false;
  const local = ((x % 560) + 560) % 560;
  return local > 240 && local < 310;
}

export function surfaceFrictionAt(stage: StageDef, _x: number): number {
  return stage.surfaceFriction;
}

export function sampleSlope(stage: StageDef, x: number): number {
  const d = 6;
  const y1 = sampleHeight(stage, x - d);
  const y2 = sampleHeight(stage, x + d);
  return Math.atan2(y2 - y1, d * 2);
}
