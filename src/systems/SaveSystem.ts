import { Preferences } from '@capacitor/preferences';
import { VEHICLES } from '../data/vehicles';
import { STAGES } from '../data/stages';
import type { UpgradeKind } from '../data/upgrades';
import type { DifficultyId } from '../data/difficulty';
import type { TuningPartId } from '../data/parts';
import type { ExhaustTrailId } from '../data/trails';
import { ensureActiveMissions, type MissionState } from './MissionSystem';

export interface GhostSample {
  t: number;
  x: number;
  y: number;
  a: number;
}

export interface VehicleProgress {
  owned: boolean;
  engine: number;
  tires: number;
  suspension: number;
  awd: number;
  nitro: number;
  paintId?: string;
  partId?: TuningPartId;
  trailId?: ExhaustTrailId;
}

export interface SaveData {
  coins: number;
  selectedVehicleId: string;
  selectedStageId: string;
  difficulty: DifficultyId;
  vehicles: Record<string, VehicleProgress>;
  ownedStages: string[];
  ownedPaints: string[];
  ownedParts: string[];
  ownedTrails: string[];
  bestDistance: Record<string, number>;
  bestGhost: Record<string, GhostSample[]>;
  missions: MissionState[];
  dailyStreak: number;
  lastDailyClaim: string;
  dailyEventClaimed: Record<string, string[]>;
  bossesDefeated: string[];
  xp: number;
  totalFlips: number;
  totalCrates: number;
  cupsWon: number;
  cupTrophies: Record<string, number>;
  claimedTrophies: string[];
  muted: boolean;
  musicMuted: boolean;
  /** Mobile auto-accelerate (default off). */
  autoDrive: boolean;
  /** One-time migration flag to default existing saves to Auto-Drive OFF in v30. */
  autoDriveDefaultV30?: boolean;
  tutorialDone: boolean;
  totalDistance: number;
  runs: number;
}

function defaultVehicles(): Record<string, VehicleProgress> {
  const out: Record<string, VehicleProgress> = {};
  for (const v of VEHICLES) {
    out[v.id] = {
      owned: true,
      engine: 0,
      tires: 0,
      suspension: 0,
      awd: 0,
      nitro: 0,
      paintId: 'stock',
      partId: 'none',
      trailId: 'classic',
    };
  }
  return out;
}

export function createDefaultSave(): SaveData {
  return {
    coins: 500,
    selectedVehicleId: 'trail_buggy',
    selectedStageId: 'green_hills',
    difficulty: 'normal',
    vehicles: defaultVehicles(),
    ownedStages: STAGES.map((s) => s.id),
    ownedPaints: ['stock'],
    ownedParts: ['none'],
    ownedTrails: ['classic'],
    bestDistance: {},
    bestGhost: {},
    missions: ensureActiveMissions(),
    dailyStreak: 0,
    lastDailyClaim: '',
    dailyEventClaimed: {},
    bossesDefeated: [],
    xp: 0,
    totalFlips: 0,
    totalCrates: 0,
    cupsWon: 0,
    cupTrophies: {},
    claimedTrophies: [],
    muted: false,
    musicMuted: false,
    autoDrive: false,
    autoDriveDefaultV30: true,
    tutorialDone: false,
    totalDistance: 0,
    runs: 0,
  };
}

const SAVE_KEY = 'hills_riding_save_v2';

let cache: SaveData | null = null;
let useNative = true;
let prefWriteChain: Promise<void> = Promise.resolve();

function saveScore(s: SaveData): number {
  return (s.coins ?? 0) + (s.totalDistance ?? 0) + (s.runs ?? 0) * 100;
}

export async function loadSave(): Promise<SaveData> {
  if (cache) return cache;
  let pref: SaveData | null = null;
  let local: SaveData | null = null;
  try {
    const { value } = await Preferences.get({ key: SAVE_KEY });
    if (value) pref = migrate(JSON.parse(value) as SaveData);
  } catch {
    useNative = false;
  }
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) local = migrate(JSON.parse(raw) as SaveData);
  } catch {
    /* ignore */
  }
  if (pref && local) {
    cache = saveScore(local) >= saveScore(pref) ? local : pref;
  } else {
    cache = pref ?? local ?? createDefaultSave();
  }
  // Keep both backends in sync with the chosen save
  void saveGame(cache);
  return cache;
}

export function getSaveSync(): SaveData {
  if (!cache) cache = createDefaultSave();
  return cache;
}

export async function saveGame(data?: SaveData): Promise<void> {
  const d = data ?? cache ?? createDefaultSave();
  cache = d;
  const json = JSON.stringify(d);
  try {
    localStorage.setItem(SAVE_KEY, json);
  } catch {
    /* ignore */
  }
  if (useNative) {
    prefWriteChain = prefWriteChain
      .then(() => Preferences.set({ key: SAVE_KEY, value: json }))
      .catch(() => {
        useNative = false;
      });
    await prefWriteChain;
  }
}

export async function resetSave(): Promise<void> {
  cache = createDefaultSave();
  await saveGame(cache);
}

function migrate(data: SaveData): SaveData {
  const base = createDefaultSave();
  const vehicles = { ...base.vehicles, ...data.vehicles };
  for (const v of VEHICLES) {
    if (!vehicles[v.id]) {
      vehicles[v.id] = {
        owned: true,
        engine: 0,
        tires: 0,
        suspension: 0,
        awd: 0,
        nitro: 0,
        paintId: 'stock',
        partId: 'none',
      };
    } else {
      vehicles[v.id].owned = true;
      vehicles[v.id].nitro = vehicles[v.id].nitro ?? 0;
      vehicles[v.id].paintId = vehicles[v.id].paintId ?? 'stock';
      vehicles[v.id].partId = vehicles[v.id].partId ?? 'none';
      vehicles[v.id].trailId = vehicles[v.id].trailId ?? 'classic';
    }
  }
  const validIds = new Set(STAGES.map((s) => s.id));
  // All stages stay unlocked (same policy as vehicles).
  const owned = new Set(STAGES.map((s) => s.id));
  const best = data.bestDistance ?? {};
  // Carry old stage records toward Green Hills unlock progress
  if (!best.green_hills) {
    best.green_hills = Math.max(
      best.green_hills ?? 0,
      best.frost_pass ?? 0,
      best.dust_dunes ?? 0,
    );
  }
  let selectedStageId = data.selectedStageId ?? base.selectedStageId;
  if (!validIds.has(selectedStageId)) selectedStageId = base.selectedStageId;
  const ownedPaints = Array.isArray(data.ownedPaints)
    ? Array.from(new Set(['stock', ...data.ownedPaints]))
    : ['stock'];
  const ownedParts = Array.isArray(data.ownedParts)
    ? Array.from(new Set(['none', ...data.ownedParts]))
    : ['none'];
  const ownedTrails = Array.isArray(data.ownedTrails)
    ? Array.from(new Set(['classic', ...data.ownedTrails]))
    : ['classic'];
  return {
    ...base,
    ...data,
    difficulty: data.difficulty ?? base.difficulty,
    selectedStageId,
    vehicles,
    ownedStages: [...owned],
    ownedPaints,
    ownedParts,
    ownedTrails,
    bestDistance: best,
    bestGhost: data.bestGhost ?? {},
    missions: ensureActiveMissions(data.missions),
    dailyStreak: data.dailyStreak ?? 0,
    lastDailyClaim: data.lastDailyClaim ?? '',
    dailyEventClaimed: data.dailyEventClaimed ?? {},
    bossesDefeated: Array.isArray(data.bossesDefeated) ? data.bossesDefeated : [],
    xp: data.xp ?? 0,
    totalFlips: data.totalFlips ?? 0,
    totalCrates: data.totalCrates ?? 0,
    cupsWon: data.cupsWon ?? 0,
    cupTrophies: data.cupTrophies ?? {},
    claimedTrophies: Array.isArray(data.claimedTrophies) ? data.claimedTrophies : [],
    autoDrive: data.autoDriveDefaultV30 ? data.autoDrive === true : false,
    autoDriveDefaultV30: true,
  };
}

export function getUpgradeLevel(vehicleId: string, kind: UpgradeKind): number {
  const v = getSaveSync().vehicles[vehicleId];
  if (!v) return 0;
  return v[kind];
}

export function setSelected(vehicleId: string, stageId: string): void {
  const s = getSaveSync();
  s.selectedVehicleId = vehicleId;
  s.selectedStageId = stageId;
  void saveGame(s);
}
