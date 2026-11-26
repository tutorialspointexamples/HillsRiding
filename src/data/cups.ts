export interface CupRivalDef {
  name: string;
  vehicleId: string;
  color: number;
  accent: number;
  baseSpeed: number;
}

export interface CupDef {
  id: string;
  name: string;
  tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'DIAMOND';
  tierColor: number;
  finishMeters: number;
  prizeCoins: number;
  stages: string[];
  rivals: CupRivalDef[];
}

export const CUPS: CupDef[] = [
  {
    id: 'bronze_cup',
    name: 'Bronze Cup',
    tier: 'BRONZE',
    tierColor: 0xcd7f32,
    finishMeters: 5200,
    prizeCoins: 450,
    stages: ['green_hills', 'highway', 'arctic_glacier'],
    rivals: [
      {
        name: 'ROOKIE',
        vehicleId: 'trail_buggy',
        color: 0xff7043,
        accent: 0xffcc80,
        baseSpeed: 5.4,
      },
      {
        name: 'SCOUT',
        vehicleId: 'ridge_jeep',
        color: 0x26a69a,
        accent: 0xb2dfdb,
        baseSpeed: 6.1,
      },
    ],
  },
  {
    id: 'silver_cup',
    name: 'Silver Cup',
    tier: 'SILVER',
    tierColor: 0xcfd8dc,
    finishMeters: 5800,
    prizeCoins: 850,
    stages: ['highway', 'cave_run', 'arctic_glacier'],
    rivals: [
      {
        name: 'ACE',
        vehicleId: 'monster_mash',
        color: 0xab47bc,
        accent: 0xe1bee7,
        baseSpeed: 6.4,
      },
      {
        name: 'BLITZ',
        vehicleId: 'patrol_cruiser',
        color: 0x42a5f5,
        accent: 0xbbdefb,
        baseSpeed: 7.0,
      },
    ],
  },
  {
    id: 'gold_cup',
    name: 'Gold Cup',
    tier: 'GOLD',
    tierColor: 0xffd54f,
    finishMeters: 6500,
    prizeCoins: 1400,
    stages: ['arctic_glacier', 'lunar_ridge', 'volcano_canyon'],
    rivals: [
      {
        name: 'NITRO',
        vehicleId: 'cyber_truck',
        color: 0x00e5ff,
        accent: 0xffffff,
        baseSpeed: 7.2,
      },
      {
        name: 'TITAN',
        vehicleId: 'mega_dozer',
        color: 0xffca28,
        accent: 0x4e342e,
        baseSpeed: 7.7,
      },
    ],
  },
  {
    id: 'diamond_cup',
    name: 'Diamond Cup',
    tier: 'DIAMOND',
    tierColor: 0x80deea,
    finishMeters: 7200,
    prizeCoins: 2200,
    stages: ['volcano_canyon', 'lunar_ridge', 'highway'],
    rivals: [
      {
        name: 'APEX',
        vehicleId: 'cyber_truck',
        color: 0xff1744,
        accent: 0xff8a80,
        baseSpeed: 7.9,
      },
      {
        name: 'LEGEND',
        vehicleId: 'monster_mash',
        color: 0x76ff03,
        accent: 0x1b5e20,
        baseSpeed: 8.4,
      },
    ],
  },
];

export function getCup(id: string): CupDef {
  return CUPS.find((c) => c.id === id) ?? CUPS[0];
}

export interface BossDuelDef {
  id: string;
  name: string;
  stageId: string;
  finishMeters: number;
  bountyCoins: number;
  unlockPaintId?: string;
  rival: CupRivalDef;
}

export const BOSS_DUELS: BossDuelDef[] = [
  {
    id: 'iron_king',
    name: 'IRON KING',
    stageId: 'highway',
    finishMeters: 5500,
    bountyCoins: 1200,
    unlockPaintId: 'stealth',
    rival: {
      name: 'IRON KING',
      vehicleId: 'mega_dozer',
      color: 0x37474f,
      accent: 0xffab00,
      baseSpeed: 7.4,
    },
  },
  {
    id: 'frost_phantom',
    name: 'FROST PHANTOM',
    stageId: 'arctic_glacier',
    finishMeters: 6200,
    bountyCoins: 1800,
    unlockPaintId: 'frost_neon',
    rival: {
      name: 'FROST PHANTOM',
      vehicleId: 'cyber_truck',
      color: 0x0288d1,
      accent: 0xe0f7fa,
      baseSpeed: 7.9,
    },
  },
  {
    id: 'magma_lord',
    name: 'MAGMA LORD',
    stageId: 'volcano_canyon',
    finishMeters: 7000,
    bountyCoins: 2500,
    unlockPaintId: 'magma_gold',
    rival: {
      name: 'MAGMA LORD',
      vehicleId: 'monster_mash',
      color: 0xbf360c,
      accent: 0xffd54f,
      baseSpeed: 8.3,
    },
  },
];

export function getBossDuel(id: string): BossDuelDef {
  return BOSS_DUELS.find((b) => b.id === id) ?? BOSS_DUELS[0];
}
