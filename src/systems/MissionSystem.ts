export type MissionKind =
  | 'distance'
  | 'flips'
  | 'crates'
  | 'combo'
  | 'stage_distance'
  | 'nitro_sec';

export interface MissionState {
  id: string;
  kind: MissionKind;
  label: string;
  target: number;
  progress: number;
  reward: number;
  stageId?: string;
}

export interface RunMissionStats {
  distance: number;
  flips: number;
  cratesSmashed: number;
  maxCombo: number;
  nitroUsedSec: number;
  stageId: string;
}

export interface MissionUpdateResult {
  completed: MissionState[];
  totalReward: number;
}

const DAILY_REWARDS = [200, 350, 500, 700, 900, 1200, 1500];

const MISSION_TEMPLATES: Omit<MissionState, 'id' | 'progress'>[] = [
  { kind: 'distance', label: 'Drive 500m total', target: 500, reward: 160 },
  { kind: 'distance', label: 'Drive 1,200m total', target: 1200, reward: 320 },
  { kind: 'flips', label: 'Land 3 Flips', target: 3, reward: 200 },
  { kind: 'flips', label: 'Land 6 Flips', target: 6, reward: 360 },
  { kind: 'crates', label: 'Smash 5 Crates', target: 5, reward: 180 },
  { kind: 'crates', label: 'Smash 12 Crates', target: 12, reward: 340 },
  { kind: 'combo', label: 'Hit a x3 Stunt Combo', target: 3, reward: 220 },
  { kind: 'combo', label: 'Hit a x4 Stunt Combo', target: 4, reward: 350 },
  { kind: 'nitro_sec', label: 'Boost with Nitro for 6s', target: 6, reward: 190 },
  {
    kind: 'stage_distance',
    label: 'Drive 300m on Arctic Glacier',
    target: 300,
    reward: 260,
    stageId: 'arctic_glacier',
  },
  {
    kind: 'stage_distance',
    label: 'Drive 300m on Volcano Canyon',
    target: 300,
    reward: 280,
    stageId: 'volcano_canyon',
  },
  {
    kind: 'stage_distance',
    label: 'Drive 400m on Highway',
    target: 400,
    reward: 240,
    stageId: 'highway',
  },
];

let uidCounter = 1;

function pickMission(excludeLabels: Set<string>): MissionState {
  const pool = MISSION_TEMPLATES.filter((t) => !excludeLabels.has(t.label));
  const list = pool.length > 0 ? pool : MISSION_TEMPLATES;
  const tpl = list[Math.floor(Math.random() * list.length)];
  return {
    ...tpl,
    id: `m_${Date.now()}_${uidCounter++}`,
    progress: 0,
  };
}

export function ensureActiveMissions(current?: MissionState[]): MissionState[] {
  const out = Array.isArray(current) ? current.slice(0, 3) : [];
  const used = new Set(out.map((m) => m.label));
  while (out.length < 3) {
    const m = pickMission(used);
    used.add(m.label);
    out.push(m);
  }
  return out;
}

/** Advances active missions from a completed run, auto-claims rewards, and rotates completed ones. */
export function applyRunToMissions(
  missions: MissionState[],
  stats: RunMissionStats,
): { next: MissionState[]; result: MissionUpdateResult } {
  const completed: MissionState[] = [];
  let totalReward = 0;
  const remaining: MissionState[] = [];

  for (const m of ensureActiveMissions(missions)) {
    let nextProg = m.progress;
    if (m.kind === 'distance') {
      nextProg += Math.floor(stats.distance);
    } else if (m.kind === 'flips') {
      nextProg += stats.flips;
    } else if (m.kind === 'crates') {
      nextProg += stats.cratesSmashed;
    } else if (m.kind === 'combo') {
      nextProg = Math.max(nextProg, stats.maxCombo);
    } else if (m.kind === 'nitro_sec') {
      nextProg += Math.round(stats.nitroUsedSec);
    } else if (m.kind === 'stage_distance' && stats.stageId === m.stageId) {
      nextProg += Math.floor(stats.distance);
    }

    if (nextProg >= m.target) {
      completed.push({ ...m, progress: m.target });
      totalReward += m.reward;
    } else {
      remaining.push({ ...m, progress: nextProg });
    }
  }

  const used = new Set(remaining.map((m) => m.label));
  for (const c of completed) used.add(c.label);
  while (remaining.length < 3) {
    const fresh = pickMission(used);
    used.add(fresh.label);
    remaining.push(fresh);
  }

  return {
    next: remaining,
    result: { completed, totalReward },
  };
}

export function todayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function canClaimDaily(lastClaimDate?: string): boolean {
  return lastClaimDate !== todayKey();
}

export function nextDailyReward(currentStreak = 0): {
  day: number;
  coins: number;
} {
  const idx = Math.max(0, currentStreak) % DAILY_REWARDS.length;
  return { day: idx + 1, coins: DAILY_REWARDS[idx] };
}
