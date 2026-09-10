export type EngineKind =
  | 'buggy'
  | 'jeep'
  | 'monster'
  | 'diesel'
  | 'bus'
  | 'sedan'
  | 'racer'
  | 'tractor'
  | 'bike'
  | 'crawler';

export interface EngineVoice {
  kind: EngineKind;
  pulses: number;
  pulseHz: number;
  thumpHz: number;
  burstSec: number;
  grit: number;
  rumble: number;
  idleRate: number;
  revScale: number;
  maxRate: number;
  filterBase: number;
  filterOpen: number;
  volume: number;
}

const VOICES: Record<string, EngineVoice> = {
  trail_buggy: {
    kind: 'buggy',
    pulses: 2,
    pulseHz: 11,
    thumpHz: 92,
    burstSec: 0.04,
    grit: 0.22,
    rumble: 0.12,
    idleRate: 0.9,
    revScale: 1.5,
    maxRate: 2.4,
    filterBase: 780,
    filterOpen: 1400,
    volume: 0.14,
  },
  ridge_jeep: {
    kind: 'jeep',
    pulses: 4,
    pulseHz: 9,
    thumpHz: 68,
    burstSec: 0.055,
    grit: 0.32,
    rumble: 0.28,
    idleRate: 0.72,
    revScale: 1.15,
    maxRate: 2.0,
    filterBase: 520,
    filterOpen: 900,
    volume: 0.16,
  },
  monster_mash: {
    kind: 'monster',
    pulses: 4,
    pulseHz: 6.5,
    thumpHz: 48,
    burstSec: 0.07,
    grit: 0.42,
    rumble: 0.4,
    idleRate: 0.58,
    revScale: 0.9,
    maxRate: 1.55,
    filterBase: 340,
    filterOpen: 700,
    volume: 0.2,
  },
  thunder_truck: {
    kind: 'diesel',
    pulses: 6,
    pulseHz: 8,
    thumpHz: 55,
    burstSec: 0.05,
    grit: 0.38,
    rumble: 0.35,
    idleRate: 0.64,
    revScale: 1.0,
    maxRate: 1.8,
    filterBase: 380,
    filterOpen: 780,
    volume: 0.18,
  },
  school_bus: {
    kind: 'bus',
    pulses: 6,
    pulseHz: 6,
    thumpHz: 42,
    burstSec: 0.08,
    grit: 0.3,
    rumble: 0.45,
    idleRate: 0.52,
    revScale: 0.75,
    maxRate: 1.35,
    filterBase: 280,
    filterOpen: 560,
    volume: 0.17,
  },
  patrol_cruiser: {
    kind: 'sedan',
    pulses: 4,
    pulseHz: 13,
    thumpHz: 110,
    burstSec: 0.032,
    grit: 0.14,
    rumble: 0.1,
    idleRate: 0.95,
    revScale: 1.7,
    maxRate: 2.7,
    filterBase: 980,
    filterOpen: 1800,
    volume: 0.12,
  },
  arrow_racer: {
    kind: 'racer',
    pulses: 4,
    pulseHz: 18,
    thumpHz: 160,
    burstSec: 0.022,
    grit: 0.1,
    rumble: 0.06,
    idleRate: 1.15,
    revScale: 2.1,
    maxRate: 3.2,
    filterBase: 1400,
    filterOpen: 2400,
    volume: 0.11,
  },
  farm_tractor: {
    kind: 'tractor',
    pulses: 1,
    pulseHz: 4.2,
    thumpHz: 38,
    burstSec: 0.11,
    grit: 0.48,
    rumble: 0.35,
    idleRate: 0.48,
    revScale: 0.55,
    maxRate: 1.05,
    filterBase: 240,
    filterOpen: 480,
    volume: 0.2,
  },
  dune_bike: {
    kind: 'bike',
    pulses: 1,
    pulseHz: 16,
    thumpHz: 190,
    burstSec: 0.028,
    grit: 0.28,
    rumble: 0.05,
    idleRate: 1.05,
    revScale: 2.0,
    maxRate: 3.4,
    filterBase: 1600,
    filterOpen: 2800,
    volume: 0.12,
  },
  iron_crawler: {
    kind: 'crawler',
    pulses: 4,
    pulseHz: 5.2,
    thumpHz: 36,
    burstSec: 0.09,
    grit: 0.4,
    rumble: 0.5,
    idleRate: 0.5,
    revScale: 0.65,
    maxRate: 1.2,
    filterBase: 220,
    filterOpen: 420,
    volume: 0.19,
  },
};

export function engineVoiceFor(vehicleId: string): EngineVoice {
  return VOICES[vehicleId] ?? VOICES.trail_buggy;
}
