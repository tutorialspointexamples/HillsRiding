import Phaser from 'phaser';
import type { StageDef } from '../data/stages';

export function drawSkyBackground(scene: Phaser.Scene, stage: StageDef): void {
  const w = Math.max(scene.scale.width * 4, 4000);
  const h = scene.scale.height * 2.2;

  const sky = scene.add.graphics().setScrollFactor(0).setDepth(-20);
  sky.fillGradientStyle(stage.skyTop, stage.skyTop, stage.skyBottom, stage.skyBottom, 1);
  sky.fillRect(0, 0, scene.scale.width + 2, scene.scale.height + 2);

  // Soft sun / moon
  const orb = scene.add.graphics().setScrollFactor(0.05).setDepth(-15);
  if (stage.id === 'lunar_ridge' || stage.id === 'cave_run') {
    orb.fillStyle(0xf0f0ff, 0.9);
    orb.fillCircle(220, 110, 36);
    orb.fillStyle(stage.skyTop, 1);
    orb.fillCircle(232, 100, 28);
  } else {
    orb.fillStyle(0xfff3b0, 0.28);
    orb.fillCircle(1080, 90, 96);
    orb.fillStyle(0xffe08a, 0.9);
    orb.fillCircle(1080, 90, 48);
    orb.fillStyle(0xfff6c8, 0.4);
    orb.fillCircle(1080, 90, 70);
  }

  // Clouds
  if (stage.id !== 'cave_run' && stage.id !== 'lunar_ridge') {
    const clouds = scene.add.graphics().setScrollFactor(0.12).setDepth(-12);
    clouds.fillStyle(0xffffff, 0.35);
    for (let i = 0; i < 8; i++) {
      const cx = 80 + i * 420 + (i % 2) * 60;
      const cy = 70 + (i % 3) * 35;
      clouds.fillEllipse(cx, cy, 120, 36);
      clouds.fillEllipse(cx + 40, cy + 6, 90, 28);
      clouds.fillEllipse(cx - 35, cy + 8, 80, 24);
    }
  }

  if (stage.id === 'lunar_ridge') {
    const stars = scene.add.graphics().setScrollFactor(0.08).setDepth(-14);
    stars.fillStyle(0xffffff, 0.85);
    for (let i = 0; i < 80; i++) {
      stars.fillCircle(Math.random() * w, Math.random() * 280, Math.random() * 1.8 + 0.4);
    }
  }

  const far = scene.add.graphics().setScrollFactor(0.28).setDepth(-8);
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

  const mid = scene.add.graphics().setScrollFactor(0.45).setDepth(-6);
  mid.fillStyle(stage.accent, 0.4);
  mid.beginPath();
  mid.moveTo(-200, 700);
  for (let x = -200; x < w; x += 24) {
    const y = 360 + Math.sin(x * 0.01 + 1) * 40 + Math.sin(x * 0.004) * 55;
    mid.lineTo(x, y);
  }
  mid.lineTo(w, 1000);
  mid.lineTo(-200, 1000);
  mid.closePath();
  mid.fillPath();

  const props = scene.add.graphics().setScrollFactor(0.45).setDepth(-5);
  const seed = (n: number) => {
    const x = Math.sin(n * 127.1 + stage.amplitude) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let i = 0; i < 18; i++) {
    const px = 120 + i * 220 + seed(i) * 40;
    const py = 390 + Math.sin(i * 0.7) * 18;
    if (seed(i + 3) > 0.45) {
      props.fillStyle(stage.groundDeep, 0.55);
      props.fillEllipse(px, py + 8, 18 + seed(i + 1) * 10, 10);
    } else {
      props.fillStyle(stage.groundTop, 0.7);
      props.fillCircle(px, py, 8 + seed(i + 2) * 6);
      props.fillCircle(px - 8, py + 4, 6);
      props.fillCircle(px + 9, py + 3, 7);
    }
  }

  void h;
}
