export interface StageDef {
  id: string;
  name: string;
  description: string;
  unlockCost: number;
  unlockPrevDistance: number;
  prevStageId: string | null;
  gravityY: number;
  surfaceFriction: number;
  amplitude: number;
  frequency: number;
  roughness: number;
  fuelSpacing: number;
  coinDensity: number;
  skyTop: number;
  skyBottom: number;
  groundTop: number;
  groundDeep: number;
  accent: number;
  fuelStart: number;
  fuelDrain: number;
}

export const STAGES: StageDef[] = [
  {
    id: 'green_hills',
    name: 'Green Hills',
    description: 'Build speed before the steeper climbs.',
    unlockCost: 0,
    unlockPrevDistance: 0,
    prevStageId: null,
    gravityY: 1.0,
    surfaceFriction: 1.0,
    amplitude: 115,
    frequency: 0.0044,
    roughness: 12,
    fuelSpacing: 480,
    coinDensity: 0.55,
    skyTop: 0x87ceeb,
    skyBottom: 0xc8e8a0,
    groundTop: 0x4a8c3f,
    groundDeep: 0x6b4a2e,
    accent: 0x2d5a27,
    fuelStart: 60,
    fuelDrain: 7.8,
  },
  {
    id: 'highway',
    name: 'Highway',
    description: 'Fast flats and bridge dips.',
    unlockCost: 1200,
    unlockPrevDistance: 120,
    prevStageId: 'green_hills',
    gravityY: 1.0,
    surfaceFriction: 1.08,
    amplitude: 38,
    frequency: 0.0026,
    roughness: 4,
    fuelSpacing: 520,
    coinDensity: 0.45,
    skyTop: 0x5a7a9a,
    skyBottom: 0x8aa0b0,
    groundTop: 0x4a4a4a,
    groundDeep: 0x2a2a2a,
    accent: 0xf0c040,
    fuelStart: 58,
    fuelDrain: 8.5,
  },
  {
    id: 'cave_run',
    name: 'Cave Run',
    description: 'Rocky climbs. Brake before drops.',
    unlockCost: 2000,
    unlockPrevDistance: 140,
    prevStageId: 'highway',
    gravityY: 1.05,
    surfaceFriction: 0.88,
    amplitude: 135,
    frequency: 0.0052,
    roughness: 22,
    fuelSpacing: 400,
    coinDensity: 0.62,
    skyTop: 0x1a1520,
    skyBottom: 0x3a2a40,
    groundTop: 0x5a4a3a,
    groundDeep: 0x2a2018,
    accent: 0xc08040,
    fuelStart: 62,
    fuelDrain: 7.6,
  },
  {
    id: 'lunar_ridge',
    name: 'Lunar Ridge',
    description: 'Low gravity. Watch your landings.',
    unlockCost: 3200,
    unlockPrevDistance: 160,
    prevStageId: 'cave_run',
    gravityY: 0.4,
    surfaceFriction: 0.78,
    amplitude: 140,
    frequency: 0.0035,
    roughness: 14,
    fuelSpacing: 480,
    coinDensity: 0.48,
    skyTop: 0x0a0a18,
    skyBottom: 0x1a1a30,
    groundTop: 0x8a8a9a,
    groundDeep: 0x4a4a55,
    accent: 0xc0c0d0,
    fuelStart: 64,
    fuelDrain: 6.4,
  },
  {
    id: 'arctic_glacier',
    name: 'Arctic Glacier',
    description: 'Slick ice & snowy ridges. Feather the throttle.',
    unlockCost: 4200,
    unlockPrevDistance: 180,
    prevStageId: 'lunar_ridge',
    gravityY: 1.0,
    surfaceFriction: 0.78,
    amplitude: 102,
    frequency: 0.004,
    roughness: 10,
    fuelSpacing: 460,
    coinDensity: 0.58,
    skyTop: 0x0b2545,
    skyBottom: 0x8be9fd,
    groundTop: 0xdff6ff,
    groundDeep: 0x5c8ead,
    accent: 0x80deea,
    fuelStart: 62,
    fuelDrain: 7.4,
  },
  {
    id: 'volcano_canyon',
    name: 'Volcano Canyon',
    description: 'Steep magma jumps & embers. Big air paradise.',
    unlockCost: 5500,
    unlockPrevDistance: 200,
    prevStageId: 'arctic_glacier',
    gravityY: 1.08,
    surfaceFriction: 0.96,
    amplitude: 150,
    frequency: 0.0048,
    roughness: 20,
    fuelSpacing: 440,
    coinDensity: 0.68,
    skyTop: 0x1b0b0e,
    skyBottom: 0x8b2500,
    groundTop: 0x4e342e,
    groundDeep: 0x26120e,
    accent: 0xff6d00,
    fuelStart: 64,
    fuelDrain: 7.9,
  },
];

export function getStage(id: string): StageDef {
  const s = STAGES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown stage: ${id}`);
  return s;
}

export function canUnlockStage(
  stage: StageDef,
  owned: string[],
  bestDistance: Record<string, number>,
  coins: number,
): { unlocked: boolean; reason: string } {
  if (owned.includes(stage.id) || stage.unlockCost === 0) {
    return { unlocked: true, reason: '' };
  }
  if (stage.prevStageId) {
    const best = bestDistance[stage.prevStageId] ?? 0;
    if (best >= stage.unlockPrevDistance) {
      return { unlocked: true, reason: 'distance' };
    }
  }
  if (coins >= stage.unlockCost) {
    return { unlocked: false, reason: 'buy' };
  }
  const prevName = stage.prevStageId
    ? STAGES.find((s) => s.id === stage.prevStageId)?.name ?? 'previous'
    : '';
  return {
    unlocked: false,
    reason: `Reach ${stage.unlockPrevDistance} m on ${prevName} · or ${stage.unlockCost} coins`,
  };
}
