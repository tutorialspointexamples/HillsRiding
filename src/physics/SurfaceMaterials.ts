import type { StageDef } from '../data/stages';

/** Toggled by RaceScene from difficulty.enableGaps */
let terrainGapsEnabled = false;

export function setTerrainGapsEnabled(enabled: boolean): void {
  terrainGapsEnabled = enabled;
}

const SECTION_LEN = 960; // 120m per procedural path section
const BLEND_MARGIN = 150; // smooth Hermite transition across section seams

export type SectionStyle =
  | 'flat'
  | 'rolling'
  | 'viaduct'
  | 'bridge_jump'
  | 'crater'
  | 'double_crater'
  | 'ice_pipe'
  | 'glacier_steps'
  | 'cavern_steps'
  | 'chasm'
  | 'volcano_cone'
  | 'caldera'
  | 'whoops'
  | 'switchback'
  | 'tabletop';

export interface BiomeSectionInfo {
  index: number;
  style: SectionStyle;
  difficulty: number;
  icy: boolean;
  elevated: boolean;
}

/** Deterministic integer hash (0..1) — infinite non-repeating procedural variety. */
function hash01(seed: number, idx: number, salt: number): number {
  let h = (seed ^ Math.imul(idx + 374761393, 668265263) ^ Math.imul(salt + 1442695041, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function stageSeed(id: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Continuous difficulty curve: 0 at start → 1 at 6 km+ (smoothly escalating forever). */
export function difficultyAt(x: number): number {
  if (x <= 450) return 0;
  return Math.max(0, Math.min(1, (x - 450) / 48000));
}

function pickSectionStyle(stageId: string, secIdx: number, diff: number): SectionStyle {
  const r = hash01(stageSeed(stageId), secIdx, 11);
  // First 2 sections are always welcoming & readable
  if (secIdx <= 1) {
    if (stageId === 'highway') return 'flat';
    if (stageId === 'lunar_ridge') return 'crater';
    return 'rolling';
  }

  let pool: SectionStyle[];
  switch (stageId) {
    case 'highway':
      if (diff < 0.25) pool = ['flat', 'viaduct', 'rolling'];
      else if (diff < 0.6) pool = ['viaduct', 'flat', 'bridge_jump', 'tabletop'];
      else pool = ['viaduct', 'bridge_jump', 'tabletop', 'whoops', 'switchback'];
      break;
    case 'cave_run':
      if (diff < 0.25) pool = ['rolling', 'cavern_steps'];
      else if (diff < 0.6) pool = ['cavern_steps', 'chasm', 'whoops', 'rolling'];
      else pool = ['cavern_steps', 'chasm', 'switchback', 'whoops', 'tabletop'];
      break;
    case 'lunar_ridge':
      if (diff < 0.25) pool = ['flat', 'crater', 'rolling'];
      else if (diff < 0.6) pool = ['crater', 'double_crater', 'tabletop'];
      else pool = ['double_crater', 'crater', 'tabletop', 'bridge_jump', 'chasm'];
      break;
    case 'arctic_glacier':
      if (diff < 0.25) pool = ['rolling', 'ice_pipe', 'flat'];
      else if (diff < 0.6) pool = ['ice_pipe', 'glacier_steps', 'rolling', 'tabletop'];
      else pool = ['ice_pipe', 'glacier_steps', 'switchback', 'chasm', 'whoops'];
      break;
    case 'volcano_canyon':
      if (diff < 0.25) pool = ['rolling', 'volcano_cone'];
      else if (diff < 0.6) pool = ['volcano_cone', 'caldera', 'tabletop', 'chasm'];
      else pool = ['caldera', 'volcano_cone', 'switchback', 'bridge_jump', 'whoops'];
      break;
    default: // green_hills
      if (diff < 0.25) pool = ['rolling', 'flat', 'tabletop'];
      else if (diff < 0.6) pool = ['rolling', 'whoops', 'tabletop', 'switchback'];
      else pool = ['switchback', 'whoops', 'tabletop', 'chasm', 'rolling'];
      break;
  }

  return pool[Math.floor(r * pool.length) % pool.length];
}

export function getBiomeSectionInfo(stage: StageDef, x: number): BiomeSectionInfo {
  const secIdx = Math.max(0, Math.floor(Math.max(0, x - 450) / SECTION_LEN));
  const diff = difficultyAt(x);
  const style = pickSectionStyle(stage.id, secIdx, diff);
  return {
    index: secIdx,
    style,
    difficulty: diff,
    icy: stage.id === 'arctic_glacier' && (style === 'ice_pipe' || style === 'flat'),
    elevated: stage.id === 'highway' && (style === 'viaduct' || style === 'bridge_jump'),
  };
}

/** Evaluate height offset (relative to baseY = 500) for one deterministic section. */
function evalSectionHeight(stage: StageDef, secIdx: number, x: number): number {
  const seed = stageSeed(stage.id);
  const secStart = 450 + secIdx * SECTION_LEN;
  const u = Math.max(0, Math.min(1, (x - secStart) / SECTION_LEN)); // 0..1 across section
  const diff = difficultyAt(secStart + SECTION_LEN * 0.5);
  const style = pickSectionStyle(stage.id, secIdx, diff);

  // Progressive amplitude: starts gentle (~0.52x) and ramps smoothly to challenging (~1.25x)
  const progScale = 0.52 + diff * 0.72 + hash01(seed, secIdx, 23) * 0.16;
  const a = stage.amplitude * progScale;
  const phase = hash01(seed, secIdx, 37) * Math.PI * 2;
  const subPhase = hash01(seed, secIdx, 53) * Math.PI * 2;
  const rough = stage.roughness * (0.2 + diff * 0.35);

  let y = 0;

  switch (style) {
    case 'flat': {
      // Smooth fast straightaway with subtle undulations
      y = Math.sin(u * Math.PI * 2 + phase) * Math.min(26, a * 0.25);
      break;
    }
    case 'rolling': {
      // Classic varied hills with seeded asymmetry
      const waves = 1.5 + Math.floor(hash01(seed, secIdx, 71) * 2) * 0.5;
      y =
        Math.sin(u * Math.PI * 2 * waves + phase) * a * 0.65 +
        Math.sin(u * Math.PI * 4 + subPhase) * a * 0.22;
      break;
    }
    case 'viaduct': {
      // Elevated highway bridge deck with smooth approach/exit ramps
      const rampUp = smoothstep(u / 0.22);
      const rampDn = 1 - smoothstep((u - 0.78) / 0.22);
      const deck = Math.min(rampUp, rampDn);
      y = -deck * (48 + diff * 46) + Math.sin(u * Math.PI * 6) * 5;
      break;
    }
    case 'bridge_jump': {
      // High-speed overpass ramp cresting into a dip
      const arch = Math.sin(u * Math.PI);
      const kicker = u > 0.38 && u < 0.62 ? Math.sin(((u - 0.38) / 0.24) * Math.PI) * (32 + diff * 26) : 0;
      y = -arch * (34 + diff * 34) - kicker;
      break;
    }
    case 'crater': {
      // Smooth parabolic lunar crater bowl with raised rim lips
      const d = (u - 0.5) * 2; // -1..1
      const bowl = Math.max(0, 1 - d * d);
      const rim = Math.exp(-Math.pow((Math.abs(d) - 0.82) * 6, 2));
      y = bowl * (a * 0.85) - rim * (a * 0.38);
      break;
    }
    case 'double_crater': {
      // Twin crater bowls separated by a sharp launch spine
      const c1 = Math.max(0, 1 - Math.pow((u - 0.27) / 0.22, 2));
      const c2 = Math.max(0, 1 - Math.pow((u - 0.73) / 0.22, 2));
      const spine = Math.exp(-Math.pow((u - 0.5) * 9, 2));
      y = (c1 + c2) * (a * 0.78) - spine * (a * 0.55);
      break;
    }
    case 'ice_pipe': {
      // Smooth glazed-ice U-shaped valley / half-pipe
      const dip = Math.sin(u * Math.PI);
      y = dip * dip * (a * 0.92) - Math.sin(u * Math.PI * 2) * (a * 0.18);
      break;
    }
    case 'glacier_steps': {
      // Stepped frozen ice shelves ascending then plunging
      const tri = 1 - Math.abs(u * 2 - 1);
      const steps = Math.floor(tri * 4) / 4 + smoothstep((tri * 4) % 1) / 4;
      y = -steps * (a * 0.95) + Math.sin(u * Math.PI * 8) * 6;
      break;
    }
    case 'cavern_steps': {
      // Terraced rocky mine ledges & stalagmite undulations
      const terrace = Math.sin(u * Math.PI * 2 + phase) * 0.55 + Math.sin(u * Math.PI * 6) * 0.2;
      y = terrace * a * 0.85 + Math.abs(Math.sin(u * Math.PI * 5 + subPhase)) * (16 + diff * 18);
      break;
    }
    case 'chasm': {
      // Deep valley plunge with steep climb-out
      const valley = Math.sin(u * Math.PI);
      y = Math.pow(valley, 1.5) * (a * 1.05) + Math.sin(u * Math.PI * 5) * (a * 0.14);
      break;
    }
    case 'volcano_cone': {
      // Dramatic twin-cone volcanic ridge
      const p1 = Math.exp(-Math.pow((u - 0.34) * 6.5, 2));
      const p2 = Math.exp(-Math.pow((u - 0.7) * 7.2, 2));
      y = -(p1 * 0.9 + p2 * 1.05) * a + Math.sin(u * Math.PI * 6) * 8;
      break;
    }
    case 'caldera': {
      // Towering rim → sunken lava bowl → steep exit rim
      const rimL = Math.exp(-Math.pow((u - 0.2) * 8, 2));
      const rimR = Math.exp(-Math.pow((u - 0.8) * 8, 2));
      const pit = Math.exp(-Math.pow((u - 0.5) * 4.5, 2));
      y = -(rimL + rimR) * (a * 0.78) + pit * (a * 0.72);
      break;
    }
    case 'whoops': {
      // Rhythmic rapid dirt/ice rollers (3.5–5 bumps)
      const count = 3.5 + Math.floor(diff * 2);
      const env = Math.sin(u * Math.PI);
      y = Math.sin(u * Math.PI * 2 * count) * env * (a * 0.46);
      break;
    }
    case 'switchback': {
      // Long steep climb into a fast technical descent
      const peak = Math.sin(u * Math.PI);
      const skew = Math.sin(u * Math.PI * 2);
      y = -peak * (a * 0.95) - skew * (a * 0.32);
      break;
    }
    case 'tabletop': {
      // Flat elevated stunt plateau with crisp launch/landing faces
      const up = smoothstep(u / 0.28);
      const dn = 1 - smoothstep((u - 0.72) / 0.28);
      const plateau = Math.min(up, dn);
      y = -plateau * (a * 0.76) + Math.sin(u * Math.PI * 4) * (a * 0.08);
      break;
    }
  }

  // Subtle biome surface micro-texture (kept smooth so wheels never jitter)
  if (rough > 0) {
    y += Math.sin(x * 0.026 + phase) * rough * 0.45;
  }

  return y;
}

/** Continuous road height without the void-gap sentinel (used for smooth slopes). */
function sampleRoadHeight(stage: StageDef, x: number): number {
  const baseY = 500;
  if (x < 450) return baseY;

  const relX = x - 450;
  const secIdx = Math.floor(relX / SECTION_LEN);
  const localX = relX - secIdx * SECTION_LEN;

  let y = evalSectionHeight(stage, secIdx, x);

  // Smooth Hermite cross-fade across section boundaries so seams are always seamless
  if (localX < BLEND_MARGIN && secIdx > 0) {
    const t = smoothstep((localX + BLEND_MARGIN) / (BLEND_MARGIN * 2));
    const prevY = evalSectionHeight(stage, secIdx - 1, x);
    y = prevY * (1 - t) + y * t;
  } else if (localX > SECTION_LEN - BLEND_MARGIN) {
    const t = smoothstep((localX - (SECTION_LEN - BLEND_MARGIN)) / (BLEND_MARGIN * 2));
    const nextY = evalSectionHeight(stage, secIdx + 1, x);
    y = y * (1 - t) + nextY * t;
  }

  // Smooth start-line blend from flat pad into first section
  const blendEnd = 850;
  if (x < blendEnd) {
    const s = smoothstep((x - 450) / (blendEnd - 450));
    y *= s;
  }

  return baseY + y;
}

/** World Y of the driving surface (top of dirt). */
export function sampleHeight(stage: StageDef, x: number): number {
  if (isTerrainGap(stage, x)) return 2000;
  return sampleRoadHeight(stage, x);
}

export function isTerrainGap(
  stage: StageDef,
  x: number,
  enabled: boolean = terrainGapsEnabled,
): boolean {
  if (!enabled || stage.id !== 'highway' || x < 1400) return false;
  const info = getBiomeSectionInfo(stage, x);
  if (info.style !== 'bridge_jump') return false;
  const local = ((x - 450) % SECTION_LEN + SECTION_LEN) % SECTION_LEN;
  // Clean jumpable gap right after the overpass kicker crest
  return local > 580 && local < 645;
}

export function surfaceFrictionAt(stage: StageDef, x: number): number {
  if (x < 450) return stage.surfaceFriction;
  const info = getBiomeSectionInfo(stage, x);
  if (stage.id === 'arctic_glacier') {
    return info.icy ? 0.58 : 0.86;
  }
  if (stage.id === 'highway') {
    return info.style === 'whoops' ? 0.94 : 1.12;
  }
  if (stage.id === 'cave_run') {
    return info.style === 'cavern_steps' ? 0.8 : 0.92;
  }
  if (stage.id === 'volcano_canyon') {
    return info.style === 'caldera' ? 0.88 : 0.98;
  }
  if (stage.id === 'lunar_ridge') {
    return info.style === 'crater' || info.style === 'double_crater' ? 0.76 : 0.84;
  }
  return stage.surfaceFriction;
}

export function sampleSlope(stage: StageDef, x: number): number {
  const d = 6;
  const y1 = sampleRoadHeight(stage, x - d);
  const y2 = sampleRoadHeight(stage, x + d);
  return Math.atan2(y2 - y1, d * 2);
}
