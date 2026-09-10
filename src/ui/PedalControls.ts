import Phaser from 'phaser';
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

  /** Always accelerate unless braking. */
  autoGas: boolean;

  private jumpQueued = false;
  private touchGas = false;
  private touchBrake = false;
  private touchJump = false;

  /** Active pointer ids per action. */
  private gasIds = new Set<number>();
  private brakeIds = new Set<number>();
  private jumpIds = new Set<number>();
  private downY = new Map<number, number>();
  private downX = new Map<number, number>();

  private gasBtn: Phaser.GameObjects.Container;
  private brakeBtn: Phaser.GameObjects.Container;
  private jumpBtn: Phaser.GameObjects.Container;
  private hint: Phaser.GameObjects.Text;

  private keys: {
    gas: Phaser.Input.Keyboard.Key;
    brake: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
  } | null = null;
  private prevJumpKey = false;

  private readonly onDown: (p: Phaser.Input.Pointer) => void;
  private readonly onUp: (p: Phaser.Input.Pointer) => void;
  private readonly onMove: (p: Phaser.Input.Pointer) => void;

  constructor(private scene: Phaser.Scene) {
    this.autoGas = getSaveSync().autoDrive !== false;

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

    this.hint = scene.add
      .text(
        scene.scale.width / 2,
        L.hintY,
        this.autoGas
          ? 'Auto-drive ON · Hold LEFT brake · Swipe UP / JUMP'
          : 'Auto-drive OFF · Hold GAS · Hold BRAKE · JUMP',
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
      };
    }

    this.onDown = (p) => this.handleDown(p);
    this.onUp = (p) => this.handleUp(p);
    this.onMove = (p) => this.handleMove(p);
    scene.input.on('pointerdown', this.onDown);
    scene.input.on('pointerup', this.onUp);
    scene.input.on('pointerupoutside', this.onUp);
    scene.input.on('pointermove', this.onMove);
  }

  update(): void {
    this.autoGas = getSaveSync().autoDrive !== false;

    this.touchGas = this.gasIds.size > 0;
    this.touchBrake = this.brakeIds.size > 0;
    this.touchJump = this.jumpIds.size > 0;

    let gas = this.touchGas || (this.autoGas && !this.touchBrake);
    let brake = this.touchBrake;
    let jumpHeld = this.touchJump;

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
    }

    if (brake) gas = false;

    this.gas = gas;
    this.brake = brake;
    this.jump = this.jumpQueued;
    this.jumpQueued = false;

    this.setActive(this.gasBtn, this.gas);
    this.setActive(this.brakeBtn, this.brake);
    this.setActive(this.jumpBtn, jumpHeld);
  }

  consumeJump(): boolean {
    return this.jump;
  }

  clearInputs(): void {
    this.gasIds.clear();
    this.brakeIds.clear();
    this.jumpIds.clear();
    this.downY.clear();
    this.downX.clear();
    this.touchGas = false;
    this.touchBrake = false;
    this.touchJump = false;
    this.jumpQueued = false;
    this.gas = false;
    this.brake = false;
    this.jump = false;
    this.setActive(this.gasBtn, false);
    this.setActive(this.brakeBtn, false);
    this.setActive(this.jumpBtn, false);
  }

  destroy(): void {
    this.scene.input.off('pointerdown', this.onDown);
    this.scene.input.off('pointerup', this.onUp);
    this.scene.input.off('pointerupoutside', this.onUp);
    this.scene.input.off('pointermove', this.onMove);
    if (this.keys && this.scene.input.keyboard) {
      Object.values(this.keys).forEach((k) =>
        this.scene.input.keyboard!.removeKey(k),
      );
    }
    this.keys = null;
    this.gasBtn.destroy(true);
    this.brakeBtn.destroy(true);
    this.jumpBtn.destroy(true);
    this.hint.destroy();
  }

  private isHudCorner(x: number, y: number): boolean {
    const ui = getUiLayout(this.scene);
    return (
      x > ui.contentRight - HUD_COLUMN_W &&
      y < ui.contentTop + HUD_COLUMN_H
    );
  }

  private classify(x: number, y: number): 'gas' | 'brake' | 'jump' | 'none' {
    const w = this.scene.scale.width;
    const h = this.scene.scale.height;
    if (this.isHudCorner(x, y)) return 'none';

    const L = getPedalLayout(this.scene);
    const hitJump = L.jumpR + 32;
    const jdx = x - L.jumpX;
    const jdy = y - L.jumpY;
    if (jdx * jdx + jdy * jdy <= hitJump * hitJump) return 'jump';

    if (y > h - getPedalLayout(this.scene).bottom) return 'none';

    if (y < h * 0.32) {
      if (x > w * 0.22 && x < w * 0.78) return 'jump';
      return 'none';
    }

    if (x < w * 0.42) return 'brake';
    if (x > w * 0.58) return 'gas';
    return 'jump';
  }

  private assign(id: number, kind: 'gas' | 'brake' | 'jump' | 'none'): void {
    this.gasIds.delete(id);
    this.brakeIds.delete(id);
    this.jumpIds.delete(id);
    if (kind === 'gas') this.gasIds.add(id);
    else if (kind === 'brake') this.brakeIds.add(id);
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
    const x = p.x;
    const y = p.y;
    const startY = this.downY.get(p.id);
    if (startY !== undefined && startY - y > 36) {
      this.jumpQueued = true;
    }
    if (startY === undefined || Math.abs(startY - y) < 55) {
      const kind = this.classify(x, y);
      if (kind === 'gas' || kind === 'brake') this.assign(p.id, kind);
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
    const bg = this.scene.add.circle(0, 0, r, color, 0.82);
    bg.setStrokeStyle(5, 0xffffff, 0.95);
    const inner = this.scene.add.circle(0, 0, r * 0.72, 0xffffff, 0.12);
    const text = this.scene.add
      .text(0, 0, label, {
        fontFamily: 'Arial Black, Arial',
        fontSize: `${Math.max(12, Math.floor(r * 0.26))}px`,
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
    bg.setAlpha(active ? 1 : 0.72);
    btn.setScale(active ? 1.1 : 1);
  }
}
