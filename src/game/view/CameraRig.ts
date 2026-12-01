import Phaser from 'phaser';
import { VIEW_WIDTH, WORLD_HEIGHT, WORLD_WIDTH } from '../constants/balance';

/** How far past either fortress the camera may look (the painted battlefield extends this far). */
export const CAMERA_MARGIN = 90;

const DRAG_THRESHOLD_PX = 9;
const KEY_PAN_SPEED = 1500;
const FOLLOW_SHARPNESS = 2.6;
const GLIDE_SHARPNESS = 7;
const INERTIA_DECAY = 4.2;

export type CameraFocus = 'free' | 'follow';

/**
 * Horizontal camera over the long battlefield: drag the field (with inertia), scroll the mouse wheel,
 * hold A/D or the arrow keys, jump from the lane map, or let it follow the front line.
 * Cinematic pans and zooms (opening sweep, fortress collapse) temporarily take over via `locked`.
 */
export class CameraRig {
  public focus: CameraFocus = 'free';

  /** Set while a cinematic drives the camera directly. */
  public locked = false;

  /** World x the camera should look at in follow mode (set every frame by the scene). */
  public followX: number | null = null;

  private centerX = VIEW_WIDTH / 2;

  private velocity = 0;

  private glideTo: number | null = null;

  private drag: { startX: number; startCenter: number; lastX: number; lastT: number; moved: boolean } | null = null;

  private suppressTapUntil = 0;

  private keys: Record<'left' | 'right' | 'a' | 'd', Phaser.Input.Keyboard.Key> | null = null;

  /** Whether player input may move the camera (no menu open, not paused on a dialog). */
  public inputEnabled = true;

  public constructor(private readonly scene: Phaser.Scene) {
    const input = scene.input;
    input.on(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
    input.on(Phaser.Input.Events.POINTER_WHEEL, this.onWheel, this);
    if (input.keyboard) {
      const K = Phaser.Input.Keyboard.KeyCodes;
      this.keys = {
        left: input.keyboard.addKey(K.LEFT, false),
        right: input.keyboard.addKey(K.RIGHT, false),
        a: input.keyboard.addKey(K.A, false),
        d: input.keyboard.addKey(K.D, false),
      };
    }
  }

  public destroy(): void {
    const input = this.scene.input;
    input.off(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    input.off(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    input.off(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
    input.off(Phaser.Input.Events.POINTER_WHEEL, this.onWheel, this);
  }

  /** True right after a drag ended, so the release is not treated as a tap (e.g. aiming a Chrono Strike). */
  public consumeTap(): boolean {
    return this.scene.time.now < this.suppressTapUntil;
  }

  public get isDragging(): boolean {
    return this.drag?.moved === true;
  }

  /** World x at the centre of the view. */
  public get center(): number {
    return this.centerX;
  }

  /** Width of the view in world pixels at the current zoom. */
  public get viewWidth(): number {
    const camera = this.scene.cameras.main;
    return camera.width / camera.zoom;
  }

  public setCenter(x: number): void {
    this.centerX = this.clamp(x);
    this.velocity = 0;
    this.glideTo = null;
    this.apply();
  }

  /** Smoothly travel to a world x (lane map clicks, Home/End). Breaks follow mode. */
  public jumpTo(x: number, keepFocus = false): void {
    this.glideTo = this.clamp(x);
    this.velocity = 0;
    if (!keepFocus) {
      this.focus = 'free';
    }
  }

  public setFocus(focus: CameraFocus): void {
    this.focus = focus;
    this.glideTo = null;
  }

  public update(deltaMs: number): void {
    const camera = this.scene.cameras.main;
    if (this.locked || camera.panEffect.isRunning) {
      this.centerX = camera.midPoint.x;
      return;
    }
    const dt = Math.min(0.1, deltaMs / 1000);
    let keyDir = 0;
    if (this.keys && this.inputEnabled) {
      if (this.keys.left.isDown || this.keys.a.isDown) keyDir -= 1;
      if (this.keys.right.isDown || this.keys.d.isDown) keyDir += 1;
    }
    if (this.drag?.moved) {
      // Position is set directly in onMove.
    } else if (keyDir !== 0) {
      this.focus = 'free';
      this.glideTo = null;
      this.velocity = keyDir * KEY_PAN_SPEED;
      this.centerX += this.velocity * dt;
    } else if (this.glideTo !== null) {
      const t = 1 - Math.exp(-GLIDE_SHARPNESS * dt);
      this.centerX += (this.glideTo - this.centerX) * t;
      if (Math.abs(this.glideTo - this.centerX) < 1.5) {
        this.centerX = this.glideTo;
        this.glideTo = null;
      }
    } else if (this.focus === 'follow' && this.followX !== null) {
      const t = 1 - Math.exp(-FOLLOW_SHARPNESS * dt);
      this.centerX += (this.clamp(this.followX) - this.centerX) * t;
    } else if (Math.abs(this.velocity) > 4) {
      this.centerX += this.velocity * dt;
      this.velocity *= Math.exp(-INERTIA_DECAY * dt);
    } else {
      this.velocity = 0;
    }
    if (keyDir === 0 && !this.drag?.moved && this.glideTo === null && this.focus === 'free' && Math.abs(this.velocity) <= 4) {
      this.velocity = 0;
    }
    const clamped = this.clamp(this.centerX);
    if (clamped !== this.centerX) {
      this.velocity = 0;
    }
    this.centerX = clamped;
    this.apply();
  }

  private apply(): void {
    const camera = this.scene.cameras.main;
    camera.centerOn(this.centerX, WORLD_HEIGHT / 2 + (camera.midPoint.y - WORLD_HEIGHT / 2));
  }

  private clamp(x: number): number {
    const half = this.viewWidth / 2;
    const min = -CAMERA_MARGIN + half;
    const max = WORLD_WIDTH + CAMERA_MARGIN - half;
    return min > max ? WORLD_WIDTH / 2 : Phaser.Math.Clamp(x, min, max);
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    if (!this.inputEnabled || this.locked || pointer.rightButtonDown() || pointer.middleButtonDown()) {
      return;
    }
    this.drag = { startX: pointer.x, startCenter: this.centerX, lastX: pointer.x, lastT: this.scene.time.now, moved: false };
    this.velocity = 0;
    this.glideTo = null;
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag || !pointer.isDown) {
      return;
    }
    const zoom = this.scene.cameras.main.zoom;
    const dx = pointer.x - drag.startX;
    if (!drag.moved && Math.abs(dx) > DRAG_THRESHOLD_PX * Math.max(0.5, zoom)) {
      drag.moved = true;
      this.focus = 'free';
    }
    if (!drag.moved) {
      return;
    }
    const now = this.scene.time.now;
    const dtMs = Math.max(1, now - drag.lastT);
    const instant = (-(pointer.x - drag.lastX) / zoom) / (dtMs / 1000);
    this.velocity = this.velocity * 0.6 + instant * 0.4;
    drag.lastX = pointer.x;
    drag.lastT = now;
    this.centerX = this.clamp(drag.startCenter - dx / zoom);
    this.apply();
  }

  private onUp(): void {
    const drag = this.drag;
    this.drag = null;
    if (drag?.moved) {
      this.suppressTapUntil = this.scene.time.now + 60;
      this.velocity = Phaser.Math.Clamp(this.velocity, -4200, 4200);
    }
  }

  private onWheel(_pointer: Phaser.Input.Pointer, _over: unknown, deltaX: number, deltaY: number): void {
    if (!this.inputEnabled || this.locked) {
      return;
    }
    const delta = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
    this.focus = 'free';
    this.glideTo = null;
    this.velocity = 0;
    this.centerX = this.clamp(this.centerX + delta * 1.4);
    this.apply();
  }
}
