import Phaser from 'phaser';
import type { StageDef } from '../data/stages';
import {
  sampleHeight,
  surfaceFrictionAt,
  isTerrainGap,
  getBiomeSectionInfo,
} from './SurfaceMaterials';

const CHUNK_WIDTH = 280;
const SAMPLES = 28;
const LOOKAHEAD = 6;
const LOOKBEHIND = 2;
const GROUND_THICKNESS = 48;

interface Chunk {
  index: number;
  bodies: MatterJS.BodyType[];
  gfx: Phaser.GameObjects.Graphics;
  fillGfx: Phaser.GameObjects.Graphics;
}

export class TerrainGenerator {
  private chunks = new Map<number, Chunk>();
  private scene: Phaser.Scene;
  private stage: StageDef;
  private category: number;

  constructor(scene: Phaser.Scene, stage: StageDef, groundCategory: number) {
    this.scene = scene;
    this.stage = stage;
    this.category = groundCategory;
  }

  heightAt(x: number): number {
    return sampleHeight(this.stage, x);
  }

  frictionAt(x: number): number {
    return surfaceFrictionAt(this.stage, x);
  }

  update(cameraX: number): void {
    const center = Math.floor(cameraX / CHUNK_WIDTH);
    const needed = new Set<number>();
    for (let i = center - LOOKBEHIND; i <= center + LOOKAHEAD; i++) {
      if (i < 0) continue;
      needed.add(i);
      if (!this.chunks.has(i)) this.spawnChunk(i);
    }
    for (const [idx, chunk] of this.chunks) {
      if (!needed.has(idx)) this.destroyChunk(chunk);
    }
  }

  destroy(): void {
    for (const chunk of this.chunks.values()) this.destroyChunk(chunk);
    this.chunks.clear();
  }

  private spawnChunk(index: number): void {
    const matter = this.scene.matter;
    const startX = index * CHUNK_WIDTH;
    const points: { x: number; y: number }[] = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const x = startX + (i / SAMPLES) * CHUNK_WIDTH;
      points.push({ x, y: sampleHeight(this.stage, x) });
    }

    const bodies: MatterJS.BodyType[] = [];
    const friction = surfaceFrictionAt(this.stage, startX + CHUNK_WIDTH / 2);

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const midX = (a.x + b.x) / 2;
      if (
        isTerrainGap(this.stage, midX) ||
        isTerrainGap(this.stage, a.x) ||
        isTerrainGap(this.stage, b.x)
      ) {
        continue;
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.sqrt(dx * dx + dy * dy) + 0.5;
      const angle = Math.atan2(dy, dx);
      // Center the slab BELOW the surface so the TOP edge matches the visual ground
      const nx = -Math.sin(angle);
      const ny = Math.cos(angle);
      const cx = midX + nx * (GROUND_THICKNESS * 0.5);
      const cy = (a.y + b.y) / 2 + ny * (GROUND_THICKNESS * 0.5);

      const body = matter.add.rectangle(cx, cy, len, GROUND_THICKNESS, {
        isStatic: true,
        friction: Math.max(0.4, friction),
        frictionStatic: Math.max(0.5, friction * 1.2),
        restitution: 0,
        label: 'ground',
        angle,
        collisionFilter: { category: this.category, mask: 0xffff },
      }) as MatterJS.BodyType;
      bodies.push(body);
    }

    const gfx = this.scene.add.graphics().setDepth(5);
    const fillGfx = this.scene.add.graphics().setDepth(4);
    this.drawChunk(index, gfx, fillGfx, points);
    this.chunks.set(index, { index, bodies, gfx, fillGfx });
  }

  private drawChunk(
    chunkIndex: number,
    line: Phaser.GameObjects.Graphics,
    fill: Phaser.GameObjects.Graphics,
    points: { x: number; y: number }[],
  ): void {
    const deep = 1200;
    const id = this.stage.id;
    const midX = points[Math.floor(points.length / 2)]?.x ?? chunkIndex * CHUNK_WIDTH;
    const secInfo = getBiomeSectionInfo(this.stage, midX);

    // Split around gap voids
    const solidRuns: { x: number; y: number }[][] = [[]];
    for (const p of points) {
      if (isTerrainGap(this.stage, p.x)) {
        if (solidRuns[solidRuns.length - 1].length) solidRuns.push([]);
        continue;
      }
      solidRuns[solidRuns.length - 1].push(p);
    }

    for (const run of solidRuns) {
      if (run.length < 2) continue;

      if (id === 'highway' && secInfo.elevated) {
        // Elevated concrete viaduct deck + vertical bridge pillars
        fill.fillStyle(0x3a3f47, 1);
        for (let i = 0; i < run.length - 1; i++) {
          const a = run[i];
          const b = run[i + 1];
          fill.beginPath();
          fill.moveTo(a.x, a.y);
          fill.lineTo(b.x, b.y);
          fill.lineTo(b.x, b.y + 34);
          fill.lineTo(a.x, a.y + 34);
          fill.closePath();
          fill.fillPath();
        }
        // Concrete support columns every ~140px
        const pMid = run[Math.floor(run.length / 2)];
        fill.fillStyle(0x525a65, 1);
        fill.fillRect(pMid.x - 10, pMid.y + 32, 20, deep - pMid.y);
        fill.fillStyle(0x6c7582, 0.7);
        fill.fillRect(pMid.x - 16, pMid.y + 28, 32, 10);
      } else {
        // Solid ground mass
        fill.fillStyle(this.stage.groundDeep, 1);
        fill.beginPath();
        fill.moveTo(run[0].x, run[0].y);
        for (const p of run) fill.lineTo(p.x, p.y);
        fill.lineTo(run[run.length - 1].x, deep);
        fill.lineTo(run[0].x, deep);
        fill.closePath();
        fill.fillPath();
      }

      // Top crust band
      const band = id === 'highway' ? 22 : id === 'arctic_glacier' ? 20 : 18;
      const topColor =
        id === 'arctic_glacier' && secInfo.icy ? 0xa7f3ff : this.stage.groundTop;
      fill.fillStyle(topColor, 1);
      for (let i = 0; i < run.length - 1; i++) {
        const a = run[i];
        const b = run[i + 1];
        fill.beginPath();
        fill.moveTo(a.x, a.y - 2);
        fill.lineTo(b.x, b.y - 2);
        fill.lineTo(b.x, b.y + band);
        fill.lineTo(a.x, a.y + band);
        fill.closePath();
        fill.fillPath();
      }

      // Sub-crust shadow stratum
      fill.fillStyle(this.stage.groundDeep, 0.55);
      for (let i = 0; i < run.length - 1; i++) {
        const a = run[i];
        const b = run[i + 1];
        fill.beginPath();
        fill.moveTo(a.x, a.y + band);
        fill.lineTo(b.x, b.y + band);
        fill.lineTo(b.x, b.y + band + 26);
        fill.lineTo(a.x, a.y + band + 26);
        fill.closePath();
        fill.fillPath();
      }

      // Crisp road-edge outline
      const edgeColor =
        id === 'highway'
          ? 0x202328
          : id === 'arctic_glacier' && secInfo.icy
            ? 0xe0fbff
            : this.stage.accent;
      line.lineStyle(4, edgeColor, 0.92);
      line.beginPath();
      line.moveTo(run[0].x, run[0].y);
      for (const p of run) line.lineTo(p.x, p.y);
      line.strokePath();
    }

    // Biome-specific surface details & landmarks
    this.drawBiomeDetails(chunkIndex, line, fill, points, secInfo.icy);
  }

  private drawBiomeDetails(
    chunkIndex: number,
    line: Phaser.GameObjects.Graphics,
    fill: Phaser.GameObjects.Graphics,
    points: { x: number; y: number }[],
    icy: boolean,
  ): void {
    const id = this.stage.id;

    if (id === 'green_hills') {
      // Grass blades + occasional wildflowers & wooden fence posts
      line.lineStyle(2, 0x2e6b27, 0.65);
      for (let i = 0; i < points.length; i += 2) {
        const p = points[i];
        const h = 6 + ((i * 13 + chunkIndex * 7) % 8);
        line.beginPath();
        line.moveTo(p.x, p.y);
        line.lineTo(p.x - 2, p.y - h);
        line.strokePath();
        if ((i + chunkIndex) % 7 === 0) {
          fill.fillStyle((i + chunkIndex) % 2 === 0 ? 0xffeb3b : 0xff80ab, 0.95);
          fill.fillCircle(p.x - 2, p.y - h - 2, 2.5);
        }
      }
      if (chunkIndex % 3 === 1 && points.length > 20) {
        // Rustic wooden roadside fence
        line.lineStyle(3, 0x6d4c41, 0.78);
        for (let i = 4; i <= 20; i += 8) {
          const p = points[i];
          line.lineBetween(p.x, p.y, p.x, p.y - 18);
        }
        line.lineStyle(2, 0x8d6e63, 0.78);
        line.lineBetween(points[4].x, points[4].y - 14, points[20].x, points[20].y - 14);
        line.lineBetween(points[4].x, points[4].y - 7, points[20].x, points[20].y - 7);
      }
    } else if (id === 'highway') {
      // Dashed yellow highway lane stripes + steel guardrail posts
      line.lineStyle(3, 0xffd54f, 0.92);
      for (let i = 1; i < points.length - 3; i += 4) {
        const a = points[i];
        const b = points[i + 2];
        if (isTerrainGap(this.stage, a.x) || isTerrainGap(this.stage, b.x)) continue;
        line.lineBetween(a.x, a.y + 10, b.x, b.y + 10);
      }
      line.lineStyle(2, 0xcfd8dc, 0.65);
      for (let i = 2; i < points.length; i += 6) {
        const p = points[i];
        if (isTerrainGap(this.stage, p.x)) continue;
        line.lineBetween(p.x, p.y, p.x, p.y - 11);
      }
    } else if (id === 'cave_run') {
      // Glowing amber/violet crystals embedded in cavern floor + hanging cavern ceiling!
      for (let i = 4; i < points.length - 2; i += 8) {
        const p = points[i];
        const col = (i + chunkIndex) % 2 === 0 ? 0xffb300 : 0xce93d8;
        fill.fillStyle(col, 0.85);
        fill.fillTriangle(p.x - 4, p.y + 26, p.x, p.y + 11, p.x + 4, p.y + 26);
        fill.fillStyle(0xffffff, 0.45);
        fill.fillTriangle(p.x - 1, p.y + 24, p.x, p.y + 14, p.x + 2, p.y + 24);
      }
      // Hanging cave ceiling rock & stalactites high above the track (always clear of jumps)
      fill.fillStyle(0x1b1422, 0.92);
      fill.beginPath();
      const firstX = points[0].x;
      const lastX = points[points.length - 1].x;
      fill.moveTo(firstX, -420);
      fill.lineTo(lastX, -420);
      for (let i = points.length - 1; i >= 0; i -= 2) {
        const p = points[i];
        const stal = ((i * 19 + chunkIndex * 31) % 38) + 14;
        const ceilY = Math.min(80, p.y - 380) + stal;
        fill.lineTo(p.x, ceilY);
      }
      fill.closePath();
      fill.fillPath();
    } else if (id === 'lunar_ridge') {
      // Dusty regolith craters & scattered moon stones
      for (let i = 3; i < points.length - 3; i += 7) {
        const p = points[i];
        const r = 6 + ((i * 11 + chunkIndex * 5) % 8);
        fill.fillStyle(0x3a3a48, 0.72);
        fill.fillEllipse(p.x, p.y + 26 + (i % 3) * 10, r * 2.2, r * 0.9);
        fill.fillStyle(0xb0b0c4, 0.65);
        fill.fillCircle(p.x + 12, p.y - 2, 2.5);
      }
      if (chunkIndex % 5 === 2 && points.length > 14) {
        const p = points[14];
        line.lineStyle(2, 0xe0e0e0, 0.8);
        line.lineBetween(p.x, p.y, p.x, p.y - 26);
        fill.fillStyle(0x29b6f6, 0.9);
        fill.fillRect(p.x, p.y - 26, 14, 9);
      }
    } else if (id === 'arctic_glacier') {
      // Diagonal ice-crystal striations & snow sparkles
      line.lineStyle(2, icy ? 0xffffff : 0xb2ebf2, icy ? 0.82 : 0.55);
      for (let i = 2; i < points.length - 2; i += 4) {
        const p = points[i];
        line.lineBetween(p.x, p.y + 3, p.x - 10, p.y + 18);
      }
      if (icy) {
        fill.fillStyle(0xffffff, 0.75);
        for (let i = 3; i < points.length; i += 6) {
          fill.fillCircle(points[i].x, points[i].y + 4, 2);
        }
      }
    } else if (id === 'volcano_canyon') {
      // Glowing magma veins beneath dark cracked basalt + sharp volcanic spires
      line.lineStyle(2.5, 0xff5722, 0.85);
      for (let i = 2; i < points.length - 3; i += 5) {
        const a = points[i];
        const b = points[i + 2];
        line.lineBetween(a.x, a.y + 22, b.x, b.y + 36);
        line.lineStyle(1.5, 0xffca28, 0.75);
        line.lineBetween(a.x + 2, a.y + 24, b.x - 2, b.y + 34);
        line.lineStyle(2.5, 0xff5722, 0.85);
      }
      for (let i = 5; i < points.length - 2; i += 9) {
        const p = points[i];
        fill.fillStyle(0x2d1612, 0.9);
        fill.fillTriangle(p.x - 5, p.y + 2, p.x, p.y - 11, p.x + 5, p.y + 2);
      }
    }
  }

  private destroyChunk(chunk: Chunk): void {
    for (const b of chunk.bodies) this.scene.matter.world.remove(b);
    chunk.gfx.destroy();
    chunk.fillGfx.destroy();
    this.chunks.delete(chunk.index);
  }
}
