export type DifficultyId = 'easy' | 'normal' | 'hard' | 'expert';

export interface DifficultyDef {
  id: DifficultyId;
  label: string;
  /** Shown under the difficulty button. */
  blurb: string;
  /** Coin reward multiplier at end of run. */
  coinMult: number;
  /** Multiplies stage fuel drain. */
  fuelDrainMult: number;
  /** Multiplies starting fuel. */
  fuelStartMult: number;
  /** Slope gravity strength multiplier. */
  slopeGravityMult: number;
  /** How fast wheelies build when flooring gas uphill. */
  tipMult: number;
  /** Max tip-back before traction loss. */
  tipMax: number;
  /** Seconds upside-down before Flipped! */
  flipFailSec: number;
  /** Max speed while inverted to count as flip fail. */
  flipSpeedMax: number;
  /** Climb speed penalty (higher = steeper feels harder). */
  climbSpeedCut: number;
  /** Climb torque factor penalty. */
  climbPowerCut: number;
  /** Bad landing angle (rad) that causes Crash! */
  crashLandAngle: number;
  /** Enable highway void gaps. */
  enableGaps: boolean;
  /** Seconds nearly stopped on a steep climb → Stalled! (0 = off). */
  stallFailSec: number;
  /** Seconds out of fuel before end. */
  fuelEmptySec: number;
  /** Air control sensitivity. */
  airTipMult: number;
}

export const DIFFICULTIES: DifficultyDef[] = [
  {
    id: 'easy',
    label: 'EASY',
    blurb: 'Forgiving. Learn the controls.',
    coinMult: 0.85,
    fuelDrainMult: 0.7,
    fuelStartMult: 1.25,
    slopeGravityMult: 0.7,
    tipMult: 0.35,
    tipMax: 0.4,
    flipFailSec: 1.6,
    flipSpeedMax: 2.2,
    climbSpeedCut: 0.18,
    climbPowerCut: 0.18,
    crashLandAngle: 2.6,
    enableGaps: false,
    stallFailSec: 0,
    fuelEmptySec: 1.6,
    airTipMult: 0.85,
  },
  {
    id: 'normal',
    label: 'NORMAL',
    blurb: 'Balanced challenge.',
    coinMult: 1,
    fuelDrainMult: 1,
    fuelStartMult: 1,
    slopeGravityMult: 1,
    tipMult: 0.45,
    tipMax: 0.42,
    flipFailSec: 1.1,
    flipSpeedMax: 3.2,
    climbSpeedCut: 0.28,
    climbPowerCut: 0.28,
    crashLandAngle: 2.2,
    enableGaps: false,
    stallFailSec: 4.5,
    fuelEmptySec: 1.2,
    airTipMult: 1,
  },
  {
    id: 'hard',
    label: 'HARD',
    blurb: 'Tougher hills — earn coins, buy fuel cans.',
    coinMult: 1.45,
    fuelDrainMult: 1.12,
    fuelStartMult: 0.95,
    slopeGravityMult: 1.2,
    tipMult: 0.55,
    tipMax: 0.45,
    flipFailSec: 0.8,
    flipSpeedMax: 4,
    climbSpeedCut: 0.35,
    climbPowerCut: 0.36,
    crashLandAngle: 1.75,
    enableGaps: true,
    stallFailSec: 3.0,
    fuelEmptySec: 1.0,
    airTipMult: 1.15,
  },
  {
    id: 'expert',
    label: 'EXPERT',
    blurb: 'Strict fails — stock fuel cans to go far.',
    coinMult: 1.9,
    fuelDrainMult: 1.22,
    fuelStartMult: 0.9,
    slopeGravityMult: 1.35,
    tipMult: 0.65,
    tipMax: 0.48,
    flipFailSec: 0.55,
    flipSpeedMax: 5,
    climbSpeedCut: 0.4,
    climbPowerCut: 0.42,
    crashLandAngle: 1.45,
    enableGaps: true,
    stallFailSec: 2.2,
    fuelEmptySec: 0.85,
    airTipMult: 1.25,
  },
];

export function getDifficulty(id: string | undefined): DifficultyDef {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];
}

export function nextDifficultyId(id: DifficultyId): DifficultyId {
  const i = DIFFICULTIES.findIndex((d) => d.id === id);
  return DIFFICULTIES[(i + 1) % DIFFICULTIES.length].id;
}
