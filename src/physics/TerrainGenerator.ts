import Phaser from 'phaser';
import type { StageDef } from '../data/stages';
import { sampleHeight, surfaceFrictionAt, isTerrainGap } from './SurfaceMaterials';

const CHUNK_WIDTH = 280;
const SAMPLES = 28;
const LOOKAHEAD = 5;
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
      if (isTerrainGap(this.stage, midX) || isTerrainGap(this.stage, a.x) || isTerrainGap(this.stage, b.x)) {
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
    this.drawChunk(gfx, fillGfx, points);
    this.chunks.set(index, { index, bodies, gfx, fillGfx });
  }

  private drawChunk(
    line: Phaser.GameObjects.Graphics,
    fill: Phaser.GameObjects.Graphics,
    points: { x: number; y: number }[],
  ): void {
    const deep = 1100;
    // Dirt body — skip gap segments so voids read clearly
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
      fill.fillStyle(this.stage.groundDeep, 1);
      fill.beginPath();
      fill.moveTo(run[0].x, run[0].y);
      for (const p of run) fill.lineTo(p.x, p.y);
      fill.lineTo(run[run.length - 1].x, deep);
      fill.lineTo(run[0].x, deep);
      fill.closePath();
      fill.fillPath();

      const band = 18;
      fill.fillStyle(this.stage.groundTop, 1);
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
      fill.fillStyle(this.stage.groundDeep, 0.55);
      for (let i = 0; i < run.length - 1; i++) {
        const a = run[i];
        const b = run[i + 1];
        fill.beginPath();
        fill.moveTo(a.x, a.y + band);
        fill.lineTo(b.x, b.y + band);
        fill.lineTo(b.x, b.y + band + 28);
        fill.lineTo(a.x, a.y + band + 28);
        fill.closePath();
        fill.fillPath();
      }

      line.lineStyle(4, this.stage.accent, 0.9);
      line.beginPath();
      line.moveTo(run[0].x, run[0].y);
      for (const p of run) line.lineTo(p.x, p.y);
      line.strokePath();
    }

    line.lineStyle(2, this.stage.accent, 0.45);
    for (let i = 0; i < points.length; i += 2) {
      const p = points[i];
      if (isTerrainGap(this.stage, p.x)) continue;
      const h = 6 + ((i * 13) % 7);
      line.beginPath();
      line.moveTo(p.x, p.y);
      line.lineTo(p.x - 2, p.y - h);
      line.strokePath();
    }
  }

  private destroyChunk(chunk: Chunk): void {
    for (const b of chunk.bodies) this.scene.matter.world.remove(b);
    chunk.gfx.destroy();
    chunk.fillGfx.destroy();
    this.chunks.delete(chunk.index);
  }
}
