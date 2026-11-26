import type { SaveData } from './SaveSystem';

export interface TrophyDef {
  id: string;
  title: string;
  desc: string;
  reward: number;
  check: (s: SaveData) => { current: number; target: number };
}

export const TROPHIES: TrophyDef[] = [
  {
    id: 'dist_1k',
    title: 'Road Tripper',
    desc: 'Drive 1,000m total',
    reward: 200,
    check: (s) => ({ current: Math.floor(s.totalDistance ?? 0), target: 1000 }),
  },
  {
    id: 'dist_5k',
    title: 'Hill Explorer',
    desc: 'Drive 5,000m total',
    reward: 500,
    check: (s) => ({ current: Math.floor(s.totalDistance ?? 0), target: 5000 }),
  },
  {
    id: 'dist_15k',
    title: 'Marathon Rider',
    desc: 'Drive 15,000m total',
    reward: 1200,
    check: (s) => ({ current: Math.floor(s.totalDistance ?? 0), target: 15000 }),
  },
  {
    id: 'flips_10',
    title: 'Acrobat',
    desc: 'Land 10 total flips',
    reward: 250,
    check: (s) => ({ current: s.totalFlips ?? 0, target: 10 }),
  },
  {
    id: 'flips_40',
    title: 'Stunt Legend',
    desc: 'Land 40 total flips',
    reward: 750,
    check: (s) => ({ current: s.totalFlips ?? 0, target: 40 }),
  },
  {
    id: 'crates_15',
    title: 'Wrecking Ball',
    desc: 'Smash 15 crates',
    reward: 250,
    check: (s) => ({ current: s.totalCrates ?? 0, target: 15 }),
  },
  {
    id: 'crates_60',
    title: 'Demolition Pro',
    desc: 'Smash 60 crates',
    reward: 700,
    check: (s) => ({ current: s.totalCrates ?? 0, target: 60 }),
  },
  {
    id: 'cup_1',
    title: 'Cup Winner',
    desc: 'Win 1 AI Rival Cup',
    reward: 400,
    check: (s) => ({ current: s.cupsWon ?? 0, target: 1 }),
  },
  {
    id: 'cup_4',
    title: 'Grand Champion',
    desc: 'Win 4 AI Rival Cups',
    reward: 1500,
    check: (s) => ({ current: s.cupsWon ?? 0, target: 4 }),
  },
  {
    id: 'paints_3',
    title: 'Custom Style',
    desc: 'Own 3 Paint themes',
    reward: 300,
    check: (s) => ({ current: (s.ownedPaints ?? ['stock']).length, target: 3 }),
  },
  {
    id: 'parts_2',
    title: 'Master Mechanic',
    desc: 'Own 2 Tuning Parts',
    reward: 450,
    check: (s) => ({
      current: Math.max(0, (s.ownedParts ?? ['none']).length - 1),
      target: 2,
    }),
  },
  {
    id: 'runs_15',
    title: 'Dedicated Driver',
    desc: 'Complete 15 runs',
    reward: 350,
    check: (s) => ({ current: s.runs ?? 0, target: 15 }),
  },
];

const RANK_TITLES = [
  'Rookie',
  'Cruiser',
  'Climber',
  'Drifter',
  'Stuntman',
  'Racer',
  'Pro Driver',
  'Champion',
  'Master',
  'Legend',
];

export function getDriverRank(xp = 0): {
  level: number;
  title: string;
  intoLevel: number;
  needed: number;
  pct: number;
} {
  let lvl = 1;
  let rem = Math.max(0, Math.floor(xp));
  let need = 250;
  while (lvl < 20 && rem >= need) {
    rem -= need;
    lvl += 1;
    need = Math.round(250 + (lvl - 1) * 140);
  }
  const titleIdx = Math.min(RANK_TITLES.length - 1, Math.floor((lvl - 1) / 2));
  return {
    level: lvl,
    title: RANK_TITLES[titleIdx],
    intoLevel: rem,
    needed: need,
    pct: lvl >= 20 ? 1 : Math.min(1, rem / need),
  };
}

export function countClaimableTrophies(save: SaveData): number {
  const claimed = new Set(save.claimedTrophies ?? []);
  let n = 0;
  for (const t of TROPHIES) {
    if (claimed.has(t.id)) continue;
    const { current, target } = t.check(save);
    if (current >= target) n++;
  }
  return n;
}
