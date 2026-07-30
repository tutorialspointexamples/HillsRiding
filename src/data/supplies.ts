import type { DifficultyId } from './difficulty';

/** Extra start fuel per equipped fuel can. */
export const FUEL_CAN_BONUS = 40;

/** Max cans you can take into one race. */
export const MAX_EQUIPPED_CANS = 3;

/** Base coin cost to buy one fuel can (scaled by difficulty). */
const BASE_CAN_COST = 120;

export function fuelCanCost(difficulty: DifficultyId): number {
  switch (difficulty) {
    case 'easy':
      return BASE_CAN_COST;
    case 'normal':
      return Math.floor(BASE_CAN_COST * 1.15);
    case 'hard':
      return Math.floor(BASE_CAN_COST * 1.4);
    case 'expert':
      return Math.floor(BASE_CAN_COST * 1.65);
    default:
      return BASE_CAN_COST;
  }
}

export function clampEquipped(owned: number, equipped: number): number {
  return Math.max(0, Math.min(MAX_EQUIPPED_CANS, owned, equipped));
}
