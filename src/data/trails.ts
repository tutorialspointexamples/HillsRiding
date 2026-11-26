export type ExhaustTrailId = 'classic' | 'plasma' | 'toxic' | 'rainbow';

export interface ExhaustTrailDef {
  id: ExhaustTrailId;
  name: string;
  short: string;
  cost: number;
  tints: number[];
}

export const EXHAUST_TRAILS: ExhaustTrailDef[] = [
  {
    id: 'classic',
    name: 'Classic Fire',
    short: 'FIRE',
    cost: 0,
    tints: [0x00e5ff, 0xffab00, 0xff3d00],
  },
  {
    id: 'plasma',
    name: 'Plasma Cyan',
    short: 'PLASMA',
    cost: 400,
    tints: [0x00e5ff, 0x18ffff, 0xffffff],
  },
  {
    id: 'toxic',
    name: 'Toxic Lime',
    short: 'TOXIC',
    cost: 550,
    tints: [0x76ff03, 0xb2ff59, 0x00e676],
  },
  {
    id: 'rainbow',
    name: 'Prismatic',
    short: 'PRISM',
    cost: 900,
    tints: [0xff1744, 0xffd54f, 0x00e676, 0x00e5ff, 0xd500f9],
  },
];

export function getExhaustTrail(id?: string): ExhaustTrailDef {
  return EXHAUST_TRAILS.find((t) => t.id === id) ?? EXHAUST_TRAILS[0];
}
