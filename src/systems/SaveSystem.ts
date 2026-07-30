import { Preferences } from '@capacitor/preferences';
import { VEHICLES } from '../data/vehicles';
import { STAGES } from '../data/stages';
import type { UpgradeKind } from '../data/upgrades';
import type { DifficultyId } from '../data/difficulty';

export interface VehicleProgress {
  owned: boolean;
  engine: number;
  tires: number;
  suspension: number;
  awd: number;
}

export interface SaveData {
  coins: number;
  selectedVehicleId: string;
  selectedStageId: string;
  difficulty: DifficultyId;
  vehicles: Record<string, VehicleProgress>;
  ownedStages: string[];
  bestDistance: Record<string, number>;
  muted: boolean;
  musicMuted: boolean;
  /** Mobile auto-accelerate (default on). */
  autoDrive: boolean;
  tutorialDone: boolean;
  totalDistance: number;
  runs: number;
  /** Bought fuel cans in inventory. */
  fuelCans: number;
  /** How many cans to use on the next race (0–3). */
  fuelCansEquipped: number;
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
    ownedStages: STAGES.filter((s) => s.unlockCost === 0).map((s) => s.id),
    bestDistance: {},
    muted: false,
    musicMuted: false,
    autoDrive: true,
    tutorialDone: false,
    totalDistance: 0,
    runs: 0,
    fuelCans: 1,
    fuelCansEquipped: 0,
  };
}

const SAVE_KEY = 'hills_riding_save_v2';

let cache: SaveData | null = null;
let useNative = true;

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
    try {
      await Preferences.set({ key: SAVE_KEY, value: json });
    } catch {
      useNative = false;
    }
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
      };
    } else {
      vehicles[v.id].owned = true;
    }
  }
  const freeStages = STAGES.filter((s) => s.unlockCost === 0).map((s) => s.id);
  const validIds = new Set(STAGES.map((s) => s.id));
  const owned = new Set(
    [...(data.ownedStages ?? []), ...freeStages].filter((id) => validIds.has(id)),
  );
  const best = data.bestDistance ?? {};
  // Carry old stage records toward Green Hills unlock progress
  if (!best.green_hills) {
    best.green_hills = Math.max(
      best.green_hills ?? 0,
      best.frost_pass ?? 0,
      best.dust_dunes ?? 0,
    );
  }
  for (const stage of STAGES) {
    if (owned.has(stage.id)) continue;
    if (!stage.prevStageId) continue;
    const prevBest = best[stage.prevStageId] ?? 0;
    if (prevBest >= stage.unlockPrevDistance) owned.add(stage.id);
  }
  let selectedStageId = data.selectedStageId ?? base.selectedStageId;
  if (!validIds.has(selectedStageId)) selectedStageId = base.selectedStageId;
  return {
    ...base,
    ...data,
    difficulty: data.difficulty ?? base.difficulty,
    selectedStageId,
    vehicles,
    ownedStages: [...owned],
    bestDistance: best,
    autoDrive: data.autoDrive !== false,
    fuelCans: data.fuelCans != null ? Math.max(0, data.fuelCans) : 1,
    fuelCansEquipped: Math.max(
      0,
      Math.min(3, data.fuelCansEquipped ?? 0),
    ),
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
