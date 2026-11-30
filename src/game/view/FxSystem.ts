import Phaser from 'phaser';
import type { QualitySettings } from './quality';
import { FX_DEPTH } from './theme';

type BurstName = 'sparks' | 'dots' | 'debris' | 'smoke' | 'dust' | 'embers' | 'leaves';

export interface FxSettings {
  shake: number;
  reducedMotion: boolean;
}

interface PoolItem<T> {
  item: T;
  busy: boolean;
}

class Pool<T extends Phaser.GameObjects.GameObject & { setVisible(v: boolean): unknown; setActive(v: boolean): unknown }> {
  private readonly items: PoolItem<T>[] = [];

  public constructor(private readonly factory: () => T, private readonly max: number) {}

  public acquire(): T | null {
    for (const entry of this.items) {
      if (!entry.busy) {
        entry.busy = true;
        entry.item.setActive(true);
        entry.item.setVisible(true);
        return entry.item;
      }
    }
    if (this.items.length >= this.max) {
      return null;
    }
    const item = this.factory();
    this.items.push({ item, busy: true });
    return item;
  }

  public release(item: T): void {
    const entry = this.items.find((e) => e.item === item);
    if (entry) {
      entry.busy = false;
      item.setActive(false);
      item.setVisible(false);
    }
  }

  public releaseAll(): void {
    for (const entry of this.items) {
      entry.busy = false;
      entry.item.setActive(false);
      entry.item.setVisible(false);
    }
  }

  public destroy(): void {
    for (const entry of this.items) {
      entry.item.destroy();
    }
    this.items.length = 0;
  }
}

/**
 * All transient visual effects. Everything is pooled and every emitter is
 * capped, so long matches cannot grow memory or particle counts unbounded.
 */
export class FxSystem {
  private readonly emitters = new Map<BurstName, Phaser.GameObjects.Particles.ParticleEmitter>();

  private readonly images: Pool<Phaser.GameObjects.Image>;

  private readonly texts: Pool<Phaser.GameObjects.Text>;

  private readonly graphics: Pool<Phaser.GameObjects.Graphics>;

  public constructor(
    private readonly scene: Phaser.Scene,
    private quality: QualitySettings,
    public settings: FxSettings,
  ) {
    const max = quality.maxParticlesPerEmitter;
    const common = { emitting: false, maxParticles: max };
    this.addEmitter('sparks', 'fx_spark', {
      ...common, lifespan: { min: 220, max: 480 }, speed: { min: 120, max: 380 }, scale: { start: 0.55, end: 0 },
      gravityY: 420, blendMode: Phaser.BlendModes.ADD,
    });
    this.addEmitter('dots', 'fx_dot', {
      ...common, lifespan: { min: 350, max: 850 }, speed: { min: 40, max: 220 }, scale: { start: 0.7, end: 0 },
      alpha: { start: 1, end: 0 }, blendMode: Phaser.BlendModes.ADD,
    });
    this.addEmitter('debris', 'fx_shard', {
      ...common, lifespan: { min: 500, max: 900 }, speed: { min: 140, max: 420 }, scale: { start: 0.5, end: 0.25 },
      rotate: { min: 0, max: 360 }, gravityY: 1100, angle: { min: 200, max: 340 },
    });
    this.addEmitter('smoke', 'fx_smoke', {
      ...common, lifespan: { min: 900, max: 1700 }, speed: { min: 15, max: 70 }, scale: { start: 0.6, end: 2.0 },
      alpha: { start: 0.55, end: 0 }, gravityY: -50, rotate: { min: 0, max: 360 },
    });
    this.addEmitter('dust', 'fx_smoke', {
      ...common, lifespan: { min: 450, max: 850 }, speed: { min: 30, max: 110 }, scale: { start: 0.25, end: 0.9 },
      alpha: { start: 0.5, end: 0 }, angle: { min: 180, max: 360 }, gravityY: 30,
    });
    this.addEmitter('embers', 'fx_hard', {
      ...common, lifespan: { min: 700, max: 1400 }, speed: { min: 30, max: 140 }, scale: { start: 0.5, end: 0 },
      gravityY: -80, blendMode: Phaser.BlendModes.ADD,
    });
    this.addEmitter('leaves', 'fx_leaf', {
      ...common, lifespan: { min: 900, max: 1500 }, speed: { min: 60, max: 200 }, scale: { start: 0.9, end: 0.6 },
      rotate: { min: 0, max: 360 }, gravityY: 180,
    });

    this.images = new Pool(() => scene.add.image(0, 0, 'fx_dot').setDepth(FX_DEPTH.fx).setVisible(false), 160);
    this.texts = new Pool(
      () =>
        scene.add
          .text(0, 0, '', { fontFamily: 'Cinzel, Georgia, serif', fontSize: '26px', fontStyle: 'bold', color: '#ffe08a', stroke: '#1b1208', strokeThickness: 5 })
          .setOrigin(0.5)
          .setDepth(FX_DEPTH.overlay)
          .setVisible(false),
      40,
    );
    this.graphics = new Pool(() => scene.add.graphics().setDepth(FX_DEPTH.fx).setVisible(false), 24);
  }

  public setQuality(quality: QualitySettings): void {
    this.quality = quality;
    for (const emitter of this.emitters.values()) {
      emitter.maxParticles = quality.maxParticlesPerEmitter;
    }
  }

  private addEmitter(name: BurstName, texture: string, config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig): void {
    const emitter = this.scene.add.particles(0, 0, texture, config);
    emitter.setDepth(name === 'smoke' || name === 'dust' ? FX_DEPTH.fx - 5 : FX_DEPTH.fx);
    this.emitters.set(name, emitter);
  }

  public burst(name: BurstName, x: number, y: number, count: number, tint = 0xffffff, speedScale = 1): void {
    const emitter = this.emitters.get(name);
    if (!emitter) {
      return;
    }
    const scaled = Math.max(1, Math.round(count * this.quality.particleScale));
    emitter.setParticleTint(tint);
    if (speedScale !== 1) {
      const base: Record<BurstName, [number, number]> = {
        sparks: [120, 380], dots: [40, 220], debris: [140, 420], smoke: [15, 70], dust: [30, 110], embers: [30, 140], leaves: [60, 200],
      };
      const [min, max] = base[name];
      emitter.setParticleSpeed(min * speedScale, max * speedScale);
    }
    emitter.explode(scaled, x, y);
    if (speedScale !== 1) {
      const base: Record<BurstName, [number, number]> = {
        sparks: [120, 380], dots: [40, 220], debris: [140, 420], smoke: [15, 70], dust: [30, 110], embers: [30, 140], leaves: [60, 200],
      };
      const [min, max] = base[name];
      emitter.setParticleSpeed(min, max);
    }
  }

  /** A short-lived sprite (flash, ring, slash...) animated by a tween. */
  public flash(
    texture: string,
    x: number,
    y: number,
    options: {
      tint?: number;
      scaleFrom?: number;
      scaleTo?: number;
      alphaFrom?: number;
      duration?: number;
      rotation?: number;
      add?: boolean;
      flipX?: boolean;
      depth?: number;
      scaleY?: number;
      ease?: string;
    } = {},
  ): void {
    const image = this.images.acquire();
    if (!image) {
      return;
    }
    const scaleFrom = options.scaleFrom ?? 0.4;
    const yScale = options.scaleY ?? 1;
    image
      .setTexture(texture)
      .setPosition(x, y)
      .setTint(options.tint ?? 0xffffff)
      .setAlpha(options.alphaFrom ?? 1)
      .setScale(scaleFrom * (options.flipX ? -1 : 1), scaleFrom * yScale)
      .setRotation(options.rotation ?? 0)
      .setBlendMode(options.add === false ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD)
      .setDepth(options.depth ?? FX_DEPTH.fx);
    const scaleTo = options.scaleTo ?? 1.2;
    this.scene.tweens.add({
      targets: image,
      scaleX: scaleTo * (options.flipX ? -1 : 1),
      scaleY: scaleTo * yScale,
      alpha: 0,
      duration: options.duration ?? 300,
      ease: options.ease ?? 'Cubic.easeOut',
      onComplete: () => this.images.release(image),
    });
  }

  public hit(x: number, y: number, tint: number, heavy = false): void {
    this.burst('sparks', x, y, heavy ? 10 : 5, tint);
    this.flash('fx_glow', x, y, { tint, scaleFrom: 0.2, scaleTo: heavy ? 0.9 : 0.55, duration: heavy ? 220 : 150 });
  }

  public slash(x: number, y: number, facing: number, tint: number, big = false): void {
    this.flash('fx_slash', x + facing * 14, y, {
      tint,
      scaleFrom: big ? 0.65 : 0.45,
      scaleTo: big ? 1.0 : 0.72,
      duration: 180,
      flipX: facing < 0,
      rotation: facing > 0 ? -0.25 : 0.25,
      alphaFrom: 0.9,
    });
  }

  public explosion(x: number, y: number, radius: number, tint: number, smoke = true): void {
    const s = radius / 60;
    this.flash('fx_glow', x, y, { tint, scaleFrom: 0.3 * s, scaleTo: 1.6 * s, duration: 320 });
    this.flash('fx_ring', x, y, { tint, scaleFrom: 0.1 * s, scaleTo: 1.1 * s, duration: 380, scaleY: 0.45, alphaFrom: 0.8 });
    this.burst('sparks', x, y, Math.round(12 * s + 4), tint, 1.3);
    this.burst('embers', x, y, Math.round(8 * s + 2), tint);
    if (smoke) {
      this.burst('smoke', x, y, Math.round(5 * s + 2), 0x5d564f);
      this.burst('debris', x, y + 10, Math.round(6 * s + 2), 0x6b5a46);
    }
    this.shake(0.0025 * Math.min(3, s), 160);
  }

  public dust(x: number, y: number, count = 4, tint = 0xd8c6a0): void {
    this.burst('dust', x, y, count, tint);
  }

  public lightning(x1: number, y1: number, x2: number, y2: number, color: number, width = 3, duration = 180): void {
    const g = this.graphics.acquire();
    if (!g) {
      return;
    }
    g.clear();
    g.setAlpha(1).setBlendMode(Phaser.BlendModes.ADD);
    const segments = 7;
    const points: Array<[number, number]> = [[x1, y1]];
    for (let i = 1; i < segments; i += 1) {
      const t = i / segments;
      const jitter = 18 * Math.sin(t * Math.PI);
      points.push([x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter, y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter * 1.5]);
    }
    points.push([x2, y2]);
    for (const [w, a, c] of [[width * 3, 0.35, color], [width, 1, 0xffffff]] as Array<[number, number, number]>) {
      g.lineStyle(w, c, a);
      g.beginPath();
      g.moveTo(points[0]![0], points[0]![1]);
      for (const [px, py] of points.slice(1)) {
        g.lineTo(px, py);
      }
      g.strokePath();
    }
    this.scene.tweens.add({ targets: g, alpha: 0, duration, onComplete: () => this.graphics.release(g) });
  }

  public beam(x1: number, y1: number, x2: number, y2: number, color: number, width = 10, duration = 260): void {
    const g = this.graphics.acquire();
    if (!g) {
      return;
    }
    g.clear();
    g.setAlpha(1).setBlendMode(Phaser.BlendModes.ADD);
    g.lineStyle(width * 2.4, color, 0.35);
    g.lineBetween(x1, y1, x2, y2);
    g.lineStyle(width, color, 0.9);
    g.lineBetween(x1, y1, x2, y2);
    g.lineStyle(width * 0.35, 0xffffff, 1);
    g.lineBetween(x1, y1, x2, y2);
    this.scene.tweens.add({ targets: g, alpha: 0, duration, ease: 'Quad.easeIn', onComplete: () => this.graphics.release(g) });
  }

  public popup(x: number, y: number, text: string, color = '#ffe08a', size = 26): void {
    const t = this.texts.acquire();
    if (!t) {
      return;
    }
    t.setText(text).setPosition(x, y).setAlpha(1).setScale(0.6).setColor(color).setFontSize(size);
    this.scene.tweens.add({
      targets: t,
      y: y - 46,
      scale: 1,
      duration: 260,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.scene.tweens.add({ targets: t, y: y - 70, alpha: 0, duration: 520, delay: 280, onComplete: () => this.texts.release(t) });
      },
    });
  }

  /** Drawn ground decal (ellipse ring) used for telegraphs and auras. Caller owns lifetime via returned handle. */
  public acquireGraphics(): Phaser.GameObjects.Graphics | null {
    return this.graphics.acquire();
  }

  public releaseGraphics(g: Phaser.GameObjects.Graphics): void {
    this.graphics.release(g);
  }

  public shake(intensity: number, duration: number): void {
    const scale = this.settings.reducedMotion ? this.settings.shake * 0.25 : this.settings.shake;
    if (scale <= 0.01) {
      return;
    }
    this.scene.cameras.main.shake(duration, intensity * scale, false);
  }

  public reset(): void {
    this.images.releaseAll();
    this.texts.releaseAll();
    this.graphics.releaseAll();
    for (const emitter of this.emitters.values()) {
      emitter.killAll();
    }
  }

  public destroy(): void {
    this.images.destroy();
    this.texts.destroy();
    this.graphics.destroy();
    for (const emitter of this.emitters.values()) {
      emitter.destroy();
    }
    this.emitters.clear();
  }
}
