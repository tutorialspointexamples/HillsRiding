export type TuningPartId = 'none' | 'turbo_wing' | 'magnet_core' | 'fuel_saver';

export interface TuningPartDef {
  id: TuningPartId;
  name: string;
  short: string;
  blurb: string;
  cost: number;
  color: number;
}

export const TUNING_PARTS: TuningPartDef[] = [
  {
    id: 'none',
    name: 'Stock Setup',
    short: 'NONE',
    blurb: 'Standard factory balance.',
    cost: 0,
    color: 0x546e7a,
  },
  {
    id: 'turbo_wing',
    name: 'Turbo Wing',
    short: 'WING',
    blurb: '+35% air spin & softer landings.',
    cost: 600,
    color: 0x29b6f6,
  },
  {
    id: 'magnet_core',
    name: 'Magnet Core',
    short: 'MAGNET',
    blurb: 'Passive 130px coin magnet pull.',
    cost: 750,
    color: 0xff4081,
  },
  {
    id: 'fuel_saver',
    name: 'Fuel Saver',
    short: 'ECO',
    blurb: '-22% fuel burn on all stages.',
    cost: 650,
    color: 0x66bb6a,
  },
];

export function getTuningPart(id?: string): TuningPartDef {
  return TUNING_PARTS.find((p) => p.id === id) ?? TUNING_PARTS[0];
}
