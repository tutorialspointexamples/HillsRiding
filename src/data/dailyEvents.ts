import { STAGES } from './stages';
import { VEHICLES } from './vehicles';
import { todayKey } from '../systems/MissionSystem';

export type DailyModifierId =
  | 'low_gravity'
  | 'turbo_nitro'
  | 'double_coins'
  | 'super_grip';

export interface DailyModifierDef {
  id: DailyModifierId;
  name: string;
  short: string;
  blurb: string;
}

export const DAILY_MODIFIERS: DailyModifierDef[] = [
  {
    id: 'low_gravity',
    name: 'Low Gravity Stunts',
    short: 'LOW GRAV',
    blurb: '0.55x gravity — massive air & flips!',
  },
  {
    id: 'turbo_nitro',
    name: 'Turbo Nitro Madness',
    short: 'TURBO NOS',
    blurb: '3x nitro recharge & 0.35x drain!',
  },
  {
    id: 'double_coins',
    name: 'Double Coin Rush',
    short: '2X COINS',
    blurb: 'All coins, crates & stunts pay 2x!',
  },
  {
    id: 'super_grip',
    name: 'Super Grip Blitz',
    short: 'SUPER GRIP',
    blurb: '+30% traction & speed on every hill!',
  },
];

export interface DailyEventDef {
  dateKey: string;
  stageId: string;
  vehicleId: string;
  modifier: DailyModifierDef;
  tiers: { id: 'bronze' | 'silver' | 'gold'; meters: number; reward: number }[];
}

function hashDate(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getTodayEvent(): DailyEventDef {
  const key = todayKey();
  const h = hashDate(key);
  const stage = STAGES[h % STAGES.length];
  const vehicle = VEHICLES[Math.floor(h / 7) % VEHICLES.length];
  const modifier = DAILY_MODIFIERS[Math.floor(h / 19) % DAILY_MODIFIERS.length];
  return {
    dateKey: key,
    stageId: stage.id,
    vehicleId: vehicle.id,
    modifier,
    tiers: [
      { id: 'bronze', meters: 250, reward: 250 },
      { id: 'silver', meters: 500, reward: 500 },
      { id: 'gold', meters: 800, reward: 1000 },
    ],
  };
}
