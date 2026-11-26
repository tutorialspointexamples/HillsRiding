export type UpgradeKind = 'engine' | 'tires' | 'suspension' | 'awd' | 'nitro';

export const MAX_UPGRADE_LEVEL = 12;

export const UPGRADE_BASE_COST: Record<UpgradeKind, number> = {
  engine: 80,
  tires: 70,
  suspension: 65,
  awd: 120,
  nitro: 95,
};

export const UPGRADE_LABELS: Record<UpgradeKind, string> = {
  engine: 'Engine',
  tires: 'Tires',
  suspension: 'Suspension',
  awd: '4WD',
  nitro: 'Nitro',
};

export function upgradeCost(kind: UpgradeKind, level: number): number {
  if (level >= MAX_UPGRADE_LEVEL) return Infinity;
  return Math.floor(UPGRADE_BASE_COST[kind] * Math.pow(1.55, level));
}

/** Multipliers from upgrade level (0 = stock). */
export function engineMult(level: number): { torque: number; speed: number } {
  return {
    torque: 1 + level * 0.12,
    speed: 1 + level * 0.06,
  };
}

export function tiresMult(level: number): number {
  return 1 + level * 0.1;
}

export function suspensionMult(level: number): { stiff: number; damp: number } {
  return {
    stiff: 1 + level * 0.08,
    damp: 1 + level * 0.1,
  };
}

export function awdUnlocked(level: number): boolean {
  return level > 0;
}

export function awdTorqueShare(level: number): number {
  return Math.min(1, 0.35 + level * 0.06);
}

/** Nitro Tank upgrade: increases starting charge, recharge gain, and lowers drain rate. */
export function nitroMult(level: number): {
  start: number;
  drainMult: number;
  gainMult: number;
} {
  return {
    start: Math.min(100, 40 + level * 5),
    drainMult: Math.max(0.55, 1 - level * 0.035),
    gainMult: 1 + level * 0.08,
  };
}
