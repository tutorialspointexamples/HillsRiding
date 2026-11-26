import Phaser from 'phaser';
import { Capacitor } from '@capacitor/core';
import { getSaveSync } from '../systems/SaveSystem';
import { HUD_COLUMN_H, HUD_COLUMN_W } from './HudOverlay';
import { getPedalLayout, getUiLayout } from './layout';

/**
 * Touch + keyboard controls.
 * Auto-drive follows save.autoDrive (default ON).
 * Pedals sit above the bottom ad banner and scale for phone/tablet.
 */
export class PedalControls {
  gas = false;
  brake = false;
  jump = false;
  nitro = false;

  /** Always accelerate unless braking. */
  autoGas: boolean;

  private jumpQueued = false;
  private touchGas = false;
  private touchBrake = false;
  private touchJump = false;
  private touchNitro = false;
  private nitroAvailable = true;

  /** Active pointer ids per action. */
  private gasIds = new Set<number>();
  private brakeIds = new Set<number>();
  private jumpIds = new Set<number>();
  private nitroIds = new Set<number>();
  private downY = new Map<number, number>();
  private downX = new Map<number, number>();

  private gasBtn: Phaser.GameObjects.Container;
  private brakeBtn: Phaser.GameObjects.Container;
  private jumpBtn: Phaser.GameObjects.Container;
  private nitroBtn: Phaser.GameObjects.Container;
  private hint: Phaser.GameObjects.Text;

  private keys: {
    gas: Phaser.Input.Keyboard.Key;
    brake: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
    shift: Phaser.Input.Keyboard.Key;
    n: Phaser.Input.Keyboard.Key;
  } | null = null;
  private prevJumpKey = false;

  private readonly onDown: (p: Phaser.Input.Pointer) => void;
  private readonly onUp: (p: Phaser.Input.Pointer) => void;
  private readonly onMove: (p: Phaser.Input.Pointer) => void;
  private readonly onCancel: (p: Phaser.Input.Pointer) => void;
  private readonly onGameOut: () => void;
  private readonly onWindowBlur: () => void;
  private readonly onVisibilityChange: () => void;

  constructor(private scene: Phaser.Scene) {
    this.autoGas = getSaveSync().autoDrive === true;

    scene.input.addPointer(4);
    scene.input.setTopOnly(false);

    const L = getPedalLayout(scene);

    this.brakeBtn = this.makeVisual(
      L.brakeX,
      L.brakeY,
      L.btnR,
      0xc62828,
      'BRAKE',
    );
    this.gasBtn = this.makeVisual(L.gasX, L.gasY, L.btnR, 0x2e7d32, 'GAS');
    this.jumpBtn = this.makeVisual(
      L.jumpX,
      L.jumpY,
      L.jumpR,
      0x1565c0,
      'JUMP',
    );
    this.nitroBtn = this.makeVisual(
      L.nitroX,
      L.nitroY,
      L.nitroR,
      0xf57c00,
      'NITRO',
    );

    const touchOnly =
      Capacitor.isNativePlatform() ||
      (typeof window !== 'undefined' && 'ontouchstart' in window);
    this.hint = scene.add
      .text(
        scene.scale.width / 2,
        L.hintY,
        touchOnly
          ? this.autoGas
            ? 'Auto-drive ON · Hold BRAKE · Tap NITRO or JUMP'
            : 'Hold GAS / BRAKE · Tap NITRO or JUMP'
          : this.autoGas
            ? 'Auto-drive ON · Hold LEFT brake · NITRO (Shift) · JUMP (Space)'
            : 'GAS / BRAKE · NITRO (Shift) · JUMP (Space)',
        {
          fontFamily: 'Arial',
          fontSize: `${Math.max(11, Math.round(scene.scale.height * 0.018))}px`,
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 3,
          align: 'center',
          wordWrap: { width: scene.scale.width * 0.7 },
        },
      )
      .setOrigin(0.5, 1)
      .setScrollFactor(0)
      .setDepth(121)
      .setAlpha(0.85);
    const hint = this.hint;
    this.scene.time.delayedCall(4200, () => {
      this.scene.tweens.add({
        targets: hint,
        alpha: 0,
        duration: 600,
      });
    });

    if (scene.input.keyboard) {
      this.keys = {
        gas: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
        brake: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
        d: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        a: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        up: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
        w: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        space: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
        shift: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
        n: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.N),
      };
    }

    this.onDown = (p) => this.handleDown(p);
    this.onUp = (p) => this.handleUp(p);
    this.onMove = (p) => this.handleMove(p);
    this.onCancel = (p) => this.handleUp(p);
    this.onGameOut = () => this.clearInputs();
    this.onWindowBlur = () => this.clearInputs();
    this.onVisibilityChange = () => {
      if (document.hidden) this.clearInputs();
    };
    scene.input.on('pointerdown', this.onDown);
    scene.input.on('pointerup', this.onUp);
    scene.input.on('pointerupoutside', this.onUp);
    scene.input.on('pointermove', this.onMove);
    scene.input.on('pointercancel', this.onCancel);
    scene.input.on('gameout', this.onGameOut);
    scene.events.on('pause', this.onGameOut);
    scene.events.on('resume', this.onGameOut);
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', this.onWindowBlur);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  setNitroAvailable(available: boolean): void {
    this.nitroAvailable = available;
  }

  update(): void {
    this.autoGas = getSaveSync().autoDrive === true;
    this.pruneStalePointers();

    this.touchGas = this.gasIds.size > 0;
    this.touchBrake = this.brakeIds.size > 0;
    this.touchJump = this.jumpIds.size > 0;
    this.touchNitro = this.nitroIds.size > 0;

    let gas = this.touchGas || (this.autoGas && !this.touchBrake);
    let brake = this.touchBrake;
    let jumpHeld = this.touchJump;
    let nitro = this.touchNitro;

    if (this.keys) {
      const keyGas = this.keys.gas.isDown || this.keys.d.isDown;
      const keyBrake = this.keys.brake.isDown || this.keys.a.isDown;
      gas = gas || keyGas || (this.autoGas && !keyBrake && !brake);
      brake = brake || keyBrake;
      const jumpKey =
        this.keys.up.isDown || this.keys.w.isDown || this.keys.space.isDown;
      if (jumpKey && !this.prevJumpKey) this.jumpQueued = true;
      this.prevJumpKey = jumpKey;
      jumpHeld = jumpHeld || jumpKey;
      nitro = nitro || this.keys.shift.isDown || this.keys.n.isDown;
    }

    if (brake) gas = false;

    this.gas = gas;
    this.brake = brake;
    this.jump = this.jumpQueued;
    this.nitro = nitro;
    this.jumpQueued = false;

    this.setActive(this.gasBtn, this.gas);
    this.setActive(this.brakeBtn, this.brake);
    this.setActive(this.jumpBtn, jumpHeld);
    this.setNitroVisual(this.nitro && this.nitroAvailable, this.nitroAvailable);
  }

  /** Drop any pointer IDs that Android WebView failed to deliver pointerup for. */
  private pruneStalePointers(): void {
    if (
      this.gasIds.size === 0 &&
      this.brakeIds.size === 0 &&
      this.jumpIds.size === 0 &&
      this.nitroIds.size === 0
    ) {
      return;
    }
    const mgr = this.scene.input?.manager;
    if (!mgr) return;
    const activeDown = new Set<number>();
    const pointers = (mgr as unknown as { pointers?: Phaser.Input.Pointer[] }).pointers ?? [];
    for (const p of pointers) {
      if (p && p.isDown) activeDown.add(p.id);
    }
    for (const set of [this.gasIds, this.brakeIds, this.jumpIds, this.nitroIds]) {
      for (const id of set) {
        if (!activeDown.has(id)) {
          set.delete(id);
          this.downY.delete(id);
          this.downX.delete(id);
        }
      }
    }
  }

  consumeJump(): boolean {
    return this.jump;
  }

  clearInputs(): void {
    this.gasIds.clear();
    this.brakeIds.clear();
    this.jumpIds.clear();
    this.nitroIds.clear();
    this.downY.clear();
    this.downX.clear();
    this.touchGas = false;
    this.touchBrake = false;
    this.touchJump = false;
    this.touchNitro = false;
    this.jumpQueued = false;
    this.gas = false;
    this.brake = false;
    this.jump = false;
    this.nitro = false;
    this.setActive(this.gasBtn, false);
    this.setActive(this.brakeBtn, false);
    this.setActive(this.jumpBtn, false);
    this.setNitroVisual(false, this.nitroAvailable);
  }

  destroy(): void {
    this.scene.input.off('pointerdown', this.onDown);
    this.scene.input.off('pointerup', this.onUp);
    this.scene.input.off('pointerupoutside', this.onUp);
    this.scene.input.off('pointermove', this.onMove);
    this.scene.input.off('pointercancel', this.onCancel);
    this.scene.input.off('gameout', this.onGameOut);
    this.scene.events.off('pause', this.onGameOut);
    this.scene.events.off('resume', this.onGameOut);
    if (typeof window !== 'undefined') {
      window.removeEventListener('blur', this.onWindowBlur);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.scene.input?.setTopOnly(true);
    if (this.keys && this.scene.input.keyboard) {
      Object.values(this.keys).forEach((k) =>
        this.scene.input.keyboard!.removeKey(k),
      );
    }
    this.keys = null;
    this.gasBtn.destroy(true);
    this.brakeBtn.destroy(true);
    this.jumpBtn.destroy(true);
    this.nitroBtn.destroy(true);
    this.hint.destroy();
  }

  private isHudCorner(x: number, y: number): boolean {
    const ui = getUiLayout(this.scene);
    return (
      x > ui.contentRight - HUD_COLUMN_W &&
      y < ui.contentTop + HUD_COLUMN_H
    );
  }

  private classify(
    x: number,
    y: number,
  ): 'gas' | 'brake' | 'jump' | 'nitro' | 'none' {
    const w = this.scene.scale.width;
    const h = this.scene.scale.height;
    if (this.isHudCorner(x, y)) return 'none';

    const L = getPedalLayout(this.scene);
    const gasR = L.btnR + 10;
    const brakeR = L.btnR + 10;
    const jumpR = L.jumpR + 12;
    const nitroR = L.nitroR + 12;
    const pedals: {
      kind: 'gas' | 'brake' | 'jump' | 'nitro';
      cx: number;
      cy: number;
      r: number;
    }[] = [
      { kind: 'gas', cx: L.gasX, cy: L.gasY, r: gasR },
      { kind: 'brake', cx: L.brakeX, cy: L.brakeY, r: brakeR },
      { kind: 'jump', cx: L.jumpX, cy: L.jumpY, r: jumpR },
      { kind: 'nitro', cx: L.nitroX, cy: L.nitroY, r: nitroR },
    ];

    // Nearest pedal wins — prevents GAS from swallowing JUMP or BRAKE swallowing NITRO.
    let best: 'gas' | 'brake' | 'jump' | 'nitro' | null = null;
    let bestDist = Infinity;
    for (const p of pedals) {
      const dx = x - p.cx;
      const dy = y - p.cy;
      const d2 = dx * dx + dy * dy;
      if (d2 <= p.r * p.r && d2 < bestDist) {
        bestDist = d2;
        best = p.kind;
      }
    }
    if (best) return best;

    // Banner strip under the pedals is not a control surface.
    if (y > h - L.bottom) return 'none';

    // Side fallback only outside all pedal circles.
    if (y > h * 0.45) {
      if (x < w * 0.42) return 'brake';
      if (x > w * 0.58) return 'gas';
    }
    return 'none';
  }

  private assign(
    id: number,
    kind: 'gas' | 'brake' | 'jump' | 'nitro' | 'none',
  ): void {
    this.gasIds.delete(id);
    this.brakeIds.delete(id);
    this.jumpIds.delete(id);
    this.nitroIds.delete(id);
    if (kind === 'gas') this.gasIds.add(id);
    else if (kind === 'brake') this.brakeIds.add(id);
    else if (kind === 'nitro') this.nitroIds.add(id);
    else if (kind === 'jump') {
      this.jumpIds.add(id);
      this.jumpQueued = true;
    }
  }

  private handleDown(p: Phaser.Input.Pointer): void {
    const x = p.x;
    const y = p.y;
    this.downX.set(p.id, x);
    this.downY.set(p.id, y);
    this.assign(p.id, this.classify(x, y));
  }

  private handleMove(p: Phaser.Input.Pointer): void {
    if (!p.isDown) return;
    // Ignore orphan moves (e.g. PLAY pointer still down when Race starts).
    if (!this.downY.has(p.id)) return;
    const x = p.x;
    const y = p.y;
    const startY = this.downY.get(p.id)!;
    if (startY - y > 36) {
      this.jumpQueued = true;
    }
    if (Math.abs(startY - y) < 55) {
      const kind = this.classify(x, y);
      if (kind === 'gas' || kind === 'brake' || kind === 'nitro') {
        this.assign(p.id, kind);
      }
    }
  }

  private handleUp(p: Phaser.Input.Pointer): void {
    const startY = this.downY.get(p.id);
    if (startY !== undefined && startY - p.y > 36) {
      this.jumpQueued = true;
    }
    this.gasIds.delete(p.id);
    this.brakeIds.delete(p.id);
    this.jumpIds.delete(p.id);
    this.nitroIds.delete(p.id);
    this.downY.delete(p.id);
    this.downX.delete(p.id);
  }

  private makeVisual(
    x: number,
    y: number,
    r: number,
    color: number,
    label: string,
  ): Phaser.GameObjects.Container {
    const bg = this.scene.add.circle(0, 0, r, color, 0.62);
    bg.setStrokeStyle(4, 0xffffff, 0.82);
    const inner = this.scene.add.circle(0, 0, r * 0.72, 0xffffff, 0.1);
    const text = this.scene.add
      .text(0, 0, label, {
        fontFamily: 'Arial Black, Arial',
        fontSize: `${Math.max(12, Math.floor(r * 0.25))}px`,
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    return this.scene.add
      .container(x, y, [bg, inner, text])
      .setScrollFactor(0)
      .setDepth(120);
  }

  private setActive(btn: Phaser.GameObjects.Container, active: boolean): void {
    const bg = btn.list[0] as Phaser.GameObjects.Arc;
    bg.setAlpha(active ? 0.95 : 0.58);
    btn.setScale(active ? 1.08 : 1);
  }

  getUiObjects(): Phaser.GameObjects.GameObject[] {
    return [this.brakeBtn, this.gasBtn, this.jumpBtn, this.nitroBtn, this.hint];
  }

  private setNitroVisual(active: boolean, available: boolean): void {
    const bg = this.nitroBtn.list[0] as Phaser.GameObjects.Arc;
    if (!available) {
      bg.setFillStyle(0x455a64, 0.38);
      this.nitroBtn.setScale(0.95);
    } else if (active) {
      bg.setFillStyle(0x00e5ff, 0.96);
      this.nitroBtn.setScale(1.12);
    } else {
      bg.setFillStyle(0xf57c00, 0.66);
      this.nitroBtn.setScale(1);
    }
  }
}
