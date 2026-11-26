import Phaser from 'phaser';
import type { StageDef } from '../data/stages';

export function drawSkyBackground(scene: Phaser.Scene, stage: StageDef): void {
  const w = Math.max(scene.scale.width * 4, 4800);
  const id = stage.id;

  const sky = scene.add.graphics().setScrollFactor(0).setDepth(-20);
  sky.fillGradientStyle(stage.skyTop, stage.skyTop, stage.skyBottom, stage.skyBottom, 1);
  // Oversized sky rect so zooming cameras.main out never reveals edges.
  sky.fillRect(
    -scene.scale.width,
    -scene.scale.height,
    scene.scale.width * 3,
    scene.scale.height * 3,
  );

  // Biome celestial / atmospheric backdrop
  const orb = scene.add.graphics().setScrollFactor(0.05).setDepth(-15);
  if (id === 'lunar_ridge') {
    // Starfield + Earth rising in deep space
    const stars = scene.add.graphics().setScrollFactor(0.06).setDepth(-16);
    stars.fillStyle(0xffffff, 0.88);
    for (let i = 0; i < 110; i++) {
      const sx = ((i * 197 + 43) % w);
      const sy = ((i * 89 + 17) % 340) - 60;
      stars.fillCircle(sx, sy, (i % 3 === 0 ? 2.0 : 1.1));
    }
    orb.fillStyle(0x1e88e5, 0.92);
    orb.fillCircle(880, 95, 44);
    orb.fillStyle(0x66bb6a, 0.85);
    orb.fillEllipse(868, 86, 26, 18);
    orb.fillEllipse(896, 108, 22, 14);
    orb.fillStyle(0xffffff, 0.35);
    orb.fillEllipse(880, 74, 42, 10);
  } else if (id === 'arctic_glacier') {
    // Pale winter sun + glowing Aurora Borealis ribbons
    orb.fillStyle(0xe0f7fa, 0.35);
    orb.fillCircle(960, 88, 56);
    orb.fillStyle(0xffffff, 0.85);
    orb.fillCircle(960, 88, 28);

    const aurora = scene.add.graphics().setScrollFactor(0.1).setDepth(-14);
    const ribbonCols = [0x00e676, 0x18ffff, 0xb388ff];
    ribbonCols.forEach((col, idx) => {
      aurora.lineStyle(18 - idx * 3, col, 0.16);
      aurora.beginPath();
      for (let x = -100; x < w; x += 48) {
        const y = 70 + idx * 24 + Math.sin(x * 0.004 + idx * 1.3) * 34;
        if (x === -100) aurora.moveTo(x, y);
        else aurora.lineTo(x, y);
      }
      aurora.strokePath();
    });
  } else if (id === 'volcano_canyon') {
    // Fiery volcanic haze sun + drifting ash clouds
    orb.fillStyle(0xff5722, 0.25);
    orb.fillCircle(920, 110, 110);
    orb.fillStyle(0xff9100, 0.55);
    orb.fillCircle(920, 110, 56);
    orb.fillStyle(0xffd54f, 0.85);
    orb.fillCircle(920, 110, 30);
  } else if (id === 'cave_run') {
    // Underground cavern glowing crystal ceiling specks (no outdoor sun/clouds)
    const specks = scene.add.graphics().setScrollFactor(0.1).setDepth(-14);
    for (let i = 0; i < 65; i++) {
      const sx = (i * 211 + 31) % w;
      const sy = (i * 67 + 20) % 240;
      specks.fillStyle(i % 2 === 0 ? 0xffb300 : 0xce93d8, 0.38);
      specks.fillCircle(sx, sy, 2 + (i % 3));
    }
  } else {
    // Green Hills / Highway bright sun + soft clouds
    orb.fillStyle(0xfff3b0, 0.28);
    orb.fillCircle(1040, 88, 90);
    orb.fillStyle(0xffe08a, 0.9);
    orb.fillCircle(1040, 88, 44);
    orb.fillStyle(0xfff6c8, 0.4);
    orb.fillCircle(1040, 88, 66);

    const clouds = scene.add.graphics().setScrollFactor(0.12).setDepth(-12);
    clouds.fillStyle(0xffffff, 0.35);
    for (let i = 0; i < 10; i++) {
      const cx = 80 + i * 420 + (i % 2) * 60;
      const cy = 65 + (i % 3) * 35;
      clouds.fillEllipse(cx, cy, 120, 36);
      clouds.fillEllipse(cx + 40, cy + 6, 90, 28);
      clouds.fillEllipse(cx - 35, cy + 8, 80, 24);
    }
  }

  // Far parallax layer — unique silhouette per biome
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(-8);
  if (id === 'highway') {
    // Distant city skyline towers + suspension bridge silhouettes
    far.fillStyle(0x3a5268, 0.52);
    for (let x = -100; x < w; x += 64) {
      const idx = Math.floor((x + 100) / 64);
      const bh = 90 + ((idx * 53) % 160);
      const bw = 36 + ((idx * 19) % 24);
      far.fillRect(x, 420 - bh, bw, bh + 500);
      // Lit windows
      far.fillStyle(0xffe082, 0.28);
      for (let wy = 420 - bh + 12; wy < 400; wy += 18) {
        far.fillRect(x + 6, wy, bw - 12, 4);
      }
      far.fillStyle(0x3a5268, 0.52);
    }
  } else if (id === 'cave_run') {
    // Deep cavern background stalagmite & stalactite columns
    far.fillStyle(0x281c30, 0.72);
    for (let x = -100; x < w; x += 180) {
      const idx = Math.floor((x + 100) / 180);
      const cw = 32 + ((idx * 23) % 34);
      far.fillRect(x, -120, cw, 1100);
      far.fillTriangle(x - 24, -120, x + cw + 24, -120, x + cw / 2, 160 + (idx % 3) * 40);
    }
  } else if (id === 'volcano_canyon') {
    // Towering volcanic cones with glowing crater tips
    far.fillStyle(0x3e1710, 0.72);
    far.beginPath();
    far.moveTo(-200, 900);
    for (let x = -200; x < w; x += 260) {
      const idx = Math.floor((x + 200) / 260);
      const peakY = 175 + (idx % 3) * 42;
      far.lineTo(x + 95, peakY);
      far.lineTo(x + 135, peakY + 12);
      far.lineTo(x + 165, peakY);
      far.lineTo(x + 260, 420);
    }
    far.lineTo(w, 900);
    far.closePath();
    far.fillPath();
    // Glowing lava vents at peaks
    far.fillStyle(0xff6d00, 0.45);
    for (let x = -200; x < w; x += 260) {
      const idx = Math.floor((x + 200) / 260);
      const peakY = 175 + (idx % 3) * 42;
      far.fillEllipse(x + 130, peakY + 4, 34, 10);
    }
  } else if (id === 'arctic_glacier') {
    // Sharp jagged alpine mountain peaks with white snow caps
    far.fillStyle(0x2c5777, 0.55);
    far.beginPath();
    far.moveTo(-200, 900);
    for (let x = -200; x < w; x += 160) {
      const idx = Math.floor((x + 200) / 160);
      const py = 190 + ((idx * 47) % 90);
      far.lineTo(x + 80, py);
      far.lineTo(x + 160, 390);
    }
    far.lineTo(w, 900);
    far.closePath();
    far.fillPath();
    far.fillStyle(0xe3f7ff, 0.55);
    for (let x = -200; x < w; x += 160) {
      const idx = Math.floor((x + 200) / 160);
      const py = 190 + ((idx * 47) % 90);
      far.fillTriangle(x + 80, py, x + 56, py + 48, x + 104, py + 48);
    }
  } else if (id === 'lunar_ridge') {
    // Angular stepped lunar mountain ridges
    far.fillStyle(0x2c2c42, 0.65);
    far.beginPath();
    far.moveTo(-200, 900);
    for (let x = -200; x < w; x += 120) {
      const idx = Math.floor((x + 200) / 120);
      const y = 260 + ((idx * 37) % 85);
      far.lineTo(x, y);
    }
    far.lineTo(w, 900);
    far.closePath();
    far.fillPath();
  } else {
    // Green Hills: soft layered rolling countryside hills
    far.fillStyle(stage.accent, 0.28);
    far.beginPath();
    far.moveTo(-200, 600);
    for (let x = -200; x < w; x += 30) {
      const y = 300 + Math.sin(x * 0.007) * 50 + Math.sin(x * 0.0025) * 70;
      far.lineTo(x, y);
    }
    far.lineTo(w, 900);
    far.lineTo(-200, 900);
    far.closePath();
    far.fillPath();
  }

  // Mid parallax layer
  const mid = scene.add.graphics().setScrollFactor(0.42).setDepth(-6);
  mid.fillStyle(stage.accent, id === 'highway' ? 0.22 : 0.36);
  mid.beginPath();
  mid.moveTo(-200, 700);
  for (let x = -200; x < w; x += 28) {
    const y =
      id === 'highway'
        ? 395 + Math.sin(x * 0.005) * 20
        : 365 + Math.sin(x * 0.01 + 1) * 38 + Math.sin(x * 0.004) * 50;
    mid.lineTo(x, y);
  }
  mid.lineTo(w, 1000);
  mid.lineTo(-200, 1000);
  mid.closePath();
  mid.fillPath();

  // Midground trees only on Green Hills & Arctic Glacier
  if (id === 'green_hills' || id === 'arctic_glacier') {
    const props = scene.add.graphics().setScrollFactor(0.42).setDepth(-5);
    for (let i = 0; i < 20; i++) {
      const px = 110 + i * 220 + ((i * 37) % 45);
      const py = 385 + Math.sin(i * 0.7) * 18;
      if (id === 'arctic_glacier') {
        props.fillStyle(0x2a607a, 0.72);
        props.fillTriangle(px, py - 26, px - 12, py + 8, px + 12, py + 8);
        props.fillStyle(0xe0f7fa, 0.75);
        props.fillTriangle(px, py - 26, px - 6, py - 8, px + 6, py - 8);
      } else {
        props.fillStyle(0x5d4037, 0.7);
        props.fillRect(px - 2, py + 4, 4, 14);
        props.fillStyle(stage.groundTop, 0.75);
        props.fillCircle(px, py - 2, 11);
        props.fillCircle(px - 8, py + 2, 7);
        props.fillCircle(px + 8, py + 2, 7);
      }
    }
  }
}
