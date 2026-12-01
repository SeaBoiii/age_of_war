import Phaser from 'phaser';
import type { MatchSim } from '../sim/MatchSim';
import { AGE_IDS, type AgeId, type Side } from '../types';
import { ENV_LAYERS, envLayerKey, envPropsKey, frameAnchor, getEnvManifest, type EnvLayerMeta, type EnvManifest } from './assets';
import type { QualitySettings } from './quality';
import { createFadedTexture } from './textures';
import { AGE_THEME, FX_DEPTH } from './theme';
import { VIEW_WIDTH, WORLD_WIDTH } from '../constants/balance';

const WORLD_CENTER_X = WORLD_WIDTH / 2;
/** Half-width (in layer texture fraction) of the crossfade where the two halves' scenery meet. */
const SEAM_FADE = 0.05;

/**
 * Each side's scenery is one painted panorama laid over its own half of the long lane. With parallax,
 * the right-hand copy sits further right the faster its layer scrolls, so both copies frame their
 * fortress exactly as the art was composed, and they meet with a crossfade mid-lane.
 */
function layerCopyX(side: Side, scroll: number): number {
  return VIEW_WIDTH / 2 + (side === 'ai' ? (WORLD_WIDTH - VIEW_WIDTH) * scroll : 0);
}

/** Texture fraction of a layer copy where the two halves meet (the seam, seen with the camera mid-lane). */
function seamFraction(side: Side, meta: EnvLayerMeta): number {
  const displayWidth = meta.width * meta.displayScale;
  const offset = ((WORLD_WIDTH - VIEW_WIDTH) / 2) * meta.scroll / displayWidth;
  return side === 'player' ? 0.5 + offset : 0.5 - offset;
}

interface SideScenery {
  age: AgeId;
  layers: Phaser.GameObjects.Image[];
  extras: Phaser.GameObjects.GameObject[];
  emitters: Phaser.GameObjects.Particles.ParticleEmitter[];
  spinners: Phaser.GameObjects.Image[];
}

interface Cloud {
  image: Phaser.GameObjects.Image;
  speed: number;
}

interface Bird {
  image: Phaser.GameObjects.Image;
  vx: number;
  phase: number;
  baseY: number;
}

export type BattlefieldVariant = 'dawn' | 'dusk' | 'moonlit' | 'tempest';

export class BattlefieldRenderer {
  private readonly sides: Partial<Record<Side, SideScenery>> = {};

  private clouds: Cloud[] = [];

  private birds: Bird[] = [];

  private props: Phaser.GameObjects.Image[] = [];

  private ambient: Phaser.GameObjects.Particles.ParticleEmitter[] = [];

  private rain: Phaser.GameObjects.Particles.ParticleEmitter | null = null;

  private vignette: Phaser.GameObjects.Image | null = null;

  private clock = 0;

  private variant: BattlefieldVariant = 'dawn';

  private colorMatrix: Phaser.FX.ColorMatrix | null = null;

  public constructor(
    private readonly scene: Phaser.Scene,
    private quality: QualitySettings,
  ) {}

  public setQuality(quality: QualitySettings, sim: MatchSim): void {
    this.quality = quality;
    this.rebuildDecor(sim);
    this.applyVariant(this.variant);
  }

  public setVariant(variant: BattlefieldVariant): void {
    this.variant = variant;
    this.applyVariant(variant);
  }

  private applyVariant(variant: BattlefieldVariant): void {
    const camera = this.scene.cameras.main;
    if (!this.quality.postFx || this.scene.game.renderer.type !== Phaser.WEBGL) {
      if (this.colorMatrix) {
        camera.postFX.remove(this.colorMatrix as unknown as Phaser.FX.Controller);
        this.colorMatrix = null;
      }
      return;
    }
    if (!this.colorMatrix) {
      this.colorMatrix = camera.postFX.addColorMatrix();
    }
    const cm = this.colorMatrix;
    cm.reset();
    switch (variant) {
      case 'dusk':
        cm.saturate(0.12, true);
        cm.multiply([1.08, 0, 0, 0, 0.02, 0, 0.88, 0, 0, 0, 0, 0, 0.78, 0, 0, 0, 0, 0, 1, 0], true);
        break;
      case 'moonlit':
        cm.multiply([0.62, 0, 0, 0, 0, 0, 0.72, 0, 0, 0.02, 0, 0, 1.0, 0, 0.06, 0, 0, 0, 1, 0], true);
        cm.saturate(-0.2, true);
        break;
      case 'tempest':
        cm.saturate(-0.35, true);
        cm.brightness(0.82, true);
        break;
      default:
        cm.saturate(0.08, true);
        break;
    }
    this.rain?.destroy();
    this.rain = null;
    if (variant === 'tempest') {
      this.rain = this.scene.add.particles(0, -40, 'fx_streak', {
        x: { min: -100, max: 2020 }, lifespan: 900, speedY: { min: 900, max: 1200 }, speedX: { min: -200, max: -140 },
        scaleX: 0.5, scaleY: 0.25, rotate: 100, alpha: { start: 0.5, end: 0.2 }, tint: 0xc8d6e8,
        quantity: Math.max(1, Math.round(3 * this.quality.particleScale)), frequency: 16, maxParticles: 260,
      }).setDepth(FX_DEPTH.foreground + 5).setScrollFactor(0);
    }
  }

  public reset(sim: MatchSim): void {
    for (const side of ['player', 'ai'] as const) {
      this.destroySide(side);
    }
    this.buildSide('player', sim, false);
    this.buildSide('ai', sim, false);
    this.rebuildDecor(sim);
  }

  public destroy(): void {
    for (const side of ['player', 'ai'] as const) {
      this.destroySide(side);
    }
    this.clearDecor();
    this.rain?.destroy();
    this.rain = null;
  }

  private destroySide(side: Side): void {
    const scenery = this.sides[side];
    if (!scenery) {
      return;
    }
    for (const obj of [...scenery.layers, ...scenery.extras, ...scenery.emitters, ...scenery.spinners]) {
      obj.destroy();
    }
    delete this.sides[side];
  }

  private layerWorldPosition(meta: EnvLayerMeta, px: number, py: number, side: Side): { x: number; y: number } {
    return {
      x: layerCopyX(side, meta.scroll) + (px - meta.anchorX) * meta.displayScale,
      y: meta.worldY + (py - meta.anchorY) * meta.displayScale,
    };
  }

  private buildSide(side: Side, sim: MatchSim, fadeIn: boolean): void {
    const age = AGE_IDS[sim.sides[side].ageIndex]!;
    const manifest = getEnvManifest(this.scene, age);
    if (!manifest || !this.scene.textures.exists(envLayerKey(age, 'ground'))) {
      return;
    }
    const scenery: SideScenery = { age, layers: [], extras: [], emitters: [], spinners: [] };
    const sameAge = sim.sides.player.ageIndex === sim.sides.ai.ageIndex;
    for (const layerName of ENV_LAYERS) {
      // One sky is enough when both halves share an age (two copies 96px apart would ghost the clouds).
      const hiddenRight = side === 'ai' && layerName === 'sky' && sameAge;
      const meta = manifest.layers.find((l) => l.name === layerName);
      if (!meta) {
        continue;
      }
      let key = envLayerKey(age, layerName);
      if (side === 'ai') {
        const seam = seamFraction('ai', meta);
        const start = Math.max(0, seam - SEAM_FADE);
        const end = Math.min(1, Math.max(start + 0.01, seam + SEAM_FADE));
        key = createFadedTexture(this.scene, key, `${key}_fade_${Math.round(start * 1000)}`, start, end);
      }
      const image = this.scene.add
        .image(layerCopyX(side, meta.scroll), meta.worldY, key)
        .setOrigin(meta.anchorX / meta.width, meta.anchorY / meta.height)
        .setScale(meta.displayScale)
        .setScrollFactor(meta.scroll, 1)
        .setDepth(FX_DEPTH.sky + (ENV_LAYERS.indexOf(layerName) * 10) + (side === 'ai' ? 1 : 0));
      image.setData('hidden', hiddenRight);
      image.setData('layer', layerName);
      image.setAlpha(hiddenRight ? 0 : 1);
      scenery.layers.push(image);
    }
    this.decorateSide(scenery, side, manifest);
    if (fadeIn) {
      for (const layer of scenery.layers) {
        const target = layer.getData('hidden') ? 0 : 1;
        layer.setAlpha(0);
        this.scene.tweens.add({ targets: layer, alpha: target, duration: 1400, ease: 'Sine.easeInOut' });
      }
    }
    this.sides[side] = scenery;
  }

  /** Both halves always show their own scenery on the long lane (kept for age-change bookkeeping). */
  private refreshRightHalf(sim: MatchSim): void {
    const ai = this.sides.ai;
    if (!ai) {
      return;
    }
    const sameAge = sim.sides.player.ageIndex === sim.sides.ai.ageIndex;
    for (const layer of ai.layers) {
      const hidden = layer.getData('layer') === 'sky' && sameAge;
      if (hidden !== Boolean(layer.getData('hidden'))) {
        layer.setData('hidden', hidden);
        this.scene.tweens.add({ targets: layer, alpha: hidden ? 0 : 1, duration: 1400, ease: 'Sine.easeInOut' });
      }
    }
  }

  private decorateSide(scenery: SideScenery, side: Side, manifest: EnvManifest): void {
    const propsKey = envPropsKey(scenery.age);
    for (const [name, point] of Object.entries(manifest.points)) {
      const [layerName, pointName] = name.split('.');
      const meta = manifest.layers.find((l) => l.name === layerName);
      if (!meta) {
        continue;
      }
      const pos = this.layerWorldPosition(meta, point.x, point.y, side);
      const u = point.x / meta.width;
      const seam = seamFraction(side, meta);
      if (side === 'player' ? u >= seam : u < seam) {
        continue;
      }
      if (pointName?.startsWith('chimney') && this.quality.ambientParticles > 0) {
        const smoke = this.scene.add.particles(pos.x, pos.y, 'fx_smoke', {
          lifespan: { min: 2600, max: 3800 }, speedY: { min: -26, max: -14 }, speedX: { min: 4, max: 14 },
          scale: { start: 0.18, end: 0.7 }, alpha: { start: 0.35, end: 0 }, tint: 0xd8d2c8, frequency: 420, maxParticles: 16,
        }).setDepth(FX_DEPTH.midProps).setScrollFactor(meta.scroll, 1);
        scenery.emitters.push(smoke);
      }
      if (pointName?.endsWith('_hub') && this.scene.textures.exists(propsKey)) {
        const frameName = pointName === 'windmill_hub' ? 'windmill_blades' : pointName.replace('_hub', '');
        if (this.scene.textures.get(propsKey).has(frameName)) {
          const spinner = this.scene.add.image(pos.x, pos.y, propsKey, frameName).setDepth(FX_DEPTH.midProps).setScrollFactor(meta.scroll, 1);
          scenery.spinners.push(spinner);
        }
      }
    }
  }

  private clearDecor(): void {
    for (const cloud of this.clouds) {
      cloud.image.destroy();
    }
    for (const bird of this.birds) {
      bird.image.destroy();
    }
    for (const prop of this.props) {
      prop.destroy();
    }
    for (const emitter of this.ambient) {
      emitter.destroy();
    }
    this.vignette?.destroy();
    this.vignette = null;
    this.clouds = [];
    this.birds = [];
    this.props = [];
    this.ambient = [];
  }

  private ageForX(sim: MatchSim, x: number): AgeId {
    const side: Side = x < WORLD_CENTER_X ? 'player' : 'ai';
    return AGE_IDS[sim.sides[side].ageIndex]!;
  }

  private pickFrame(age: AgeId, prefix: string): string | null {
    const key = envPropsKey(age);
    if (!this.scene.textures.exists(key)) {
      return null;
    }
    const frames = this.scene.textures.get(key).getFrameNames().filter((f) => f.startsWith(prefix));
    return frames.length > 0 ? frames[Math.floor(Math.random() * frames.length)]! : null;
  }

  /** Clouds, birds, foreground props and ambient particles. Rebuilt when ages or quality change. */
  private rebuildDecor(sim: MatchSim): void {
    this.clearDecor();
    const rng = new Phaser.Math.RandomDataGenerator(['aow-decor']);

    for (let i = 0; i < this.quality.clouds; i += 1) {
      const x = rng.between(-200, Math.round(VIEW_WIDTH + (WORLD_WIDTH - VIEW_WIDTH) * 0.08) + 180);
      const age = this.ageForX(sim, x);
      const frame = this.pickFrame(age, 'cloud');
      if (!frame) {
        continue;
      }
      const image = this.scene.add
        .image(x, rng.between(60, 380), envPropsKey(age), frame)
        .setDepth(FX_DEPTH.clouds)
        .setScrollFactor(0.08, 1)
        .setAlpha(age === 'astral' ? 0.55 : 0.92)
        .setScale(rng.realInRange(0.7, 1.25));
      this.clouds.push({ image, speed: rng.realInRange(6, 16) });
    }

    for (let i = 0; i < this.quality.birds; i += 1) {
      const image = this.scene.add.image(rng.between(-100, Math.round(VIEW_WIDTH + (WORLD_WIDTH - VIEW_WIDTH) * 0.3) + 80), 0, 'bird').setDepth(FX_DEPTH.birds).setScrollFactor(0.3, 1).setScale(rng.realInRange(0.6, 1.0));
      const baseY = rng.between(220, 420);
      this.birds.push({ image, vx: rng.realInRange(40, 80) * (rng.frac() < 0.5 ? 1 : -1), phase: rng.frac() * 10, baseY });
    }

    const laneY = sim.config.meta.laneY;
    const placements: Array<{ x: number; y: number; front: boolean }> = [];
    for (let i = 0; i < Math.round((this.quality.foregroundProps * WORLD_WIDTH) / VIEW_WIDTH); i += 1) {
      const front = i % 3 !== 0;
      placements.push({ x: rng.between(-40, WORLD_WIDTH + 40), y: front ? rng.between(905, 1070) : rng.between(laneY - 40, laneY - 26), front });
    }
    placements.sort((a, b) => a.y - b.y);
    for (const placement of placements) {
      const age = this.ageForX(sim, placement.x);
      const kinds = placement.front ? ['tuft', 'bush', 'rock', 'flowers', 'log', 'tuft', 'tuft'] : ['tuft', 'tuft', 'flowers', 'rock'];
      const frame = this.pickFrame(age, kinds[rng.between(0, kinds.length - 1)]!);
      if (!frame) {
        continue;
      }
      const key = envPropsKey(age);
      const anchor = frameAnchor(this.scene, key, frame);
      const scale = placement.front ? rng.realInRange(1.0, 1.45) : rng.realInRange(0.6, 0.85);
      const prop = this.scene.add
        .image(placement.x, placement.y, key, frame)
        .setOrigin(anchor.x, anchor.y)
        .setScale(rng.frac() < 0.5 ? -scale : scale, scale)
        .setDepth(placement.front ? FX_DEPTH.foreground + placement.y * 0.001 : FX_DEPTH.backProps)
        .setScrollFactor(placement.front ? 1.12 : 1, 1);
      if (placement.front) {
        prop.setTint(0xc9cbb8);
      }
      if (/tuft|bush|flowers/.test(frame)) {
        prop.setData('sway', rng.frac() * Math.PI * 2);
      }
      this.props.push(prop);
    }

    // Age-specific ambient particles drifting across each half of the field.
    for (const side of ['player', 'ai'] as const) {
      if (this.quality.ambientParticles <= 0) {
        break;
      }
      const theme = AGE_THEME[AGE_IDS[sim.sides[side].ageIndex]!];
      const x0 = side === 'player' ? -40 : WORLD_CENTER_X;
      const x1 = side === 'player' ? WORLD_CENTER_X : WORLD_WIDTH + 40;
      const configs: Record<string, Phaser.Types.GameObjects.Particles.ParticleEmitterConfig> = {
        pollen: { speedX: { min: 6, max: 22 }, speedY: { min: -8, max: 6 }, scale: { min: 0.08, max: 0.2 }, alpha: { start: 0.8, end: 0 }, lifespan: 6000 },
        wisp: { speedX: { min: -10, max: 10 }, speedY: { min: -26, max: -8 }, scale: { start: 0.35, end: 0 }, alpha: { start: 0.9, end: 0 }, lifespan: 4200, blendMode: Phaser.BlendModes.ADD },
        firefly: { speedX: { min: -14, max: 14 }, speedY: { min: -14, max: 10 }, scale: { min: 0.12, max: 0.22 }, alpha: { values: [0, 1, 0.2, 1, 0] }, lifespan: 5000, blendMode: Phaser.BlendModes.ADD },
        ember: { speedX: { min: 8, max: 30 }, speedY: { min: -60, max: -20 }, scale: { start: 0.3, end: 0 }, alpha: { start: 1, end: 0 }, lifespan: 3200, blendMode: Phaser.BlendModes.ADD },
        stardust: { speedX: { min: -6, max: 6 }, speedY: { min: -12, max: 4 }, scale: { start: 0.25, end: 0 }, alpha: { values: [0, 1, 0] }, lifespan: 3600, blendMode: Phaser.BlendModes.ADD },
      };
      const config = configs[theme.ambient]!;
      const emitter = this.scene.add.particles(0, 0, theme.ambient === 'stardust' ? 'fx_spark' : 'fx_dot', {
        ...config,
        x: { min: x0, max: x1 },
        y: { min: 380, max: 880 },
        tint: theme.ambientColor,
        frequency: Math.max(60, 6000 / this.quality.ambientParticles),
        maxParticles: this.quality.ambientParticles,
      }).setDepth(FX_DEPTH.fx - 20);
      this.ambient.push(emitter);
    }

    this.vignette = this.scene.add.image(960, 540, 'vignette').setDisplaySize(2200, 1260).setScrollFactor(0).setDepth(FX_DEPTH.foreground + 20).setAlpha(0.55);
  }

  public sync(sim: MatchSim, deltaMs: number): void {
    this.clock += deltaMs;
    const dt = deltaMs / 1000;
    let rebuild = false;
    for (const side of ['player', 'ai'] as const) {
      const scenery = this.sides[side];
      const age = AGE_IDS[sim.sides[side].ageIndex]!;
      if (!scenery) {
        this.buildSide(side, sim, false);
        rebuild = rebuild || Boolean(this.sides[side]);
        continue;
      }
      if (scenery.age !== age && getEnvManifest(this.scene, age)) {
        // Crossfade this half of the battlefield into the new age.
        const old = scenery;
        delete this.sides[side];
        for (const layer of old.layers) {
          this.scene.tweens.add({ targets: layer, alpha: 0, duration: 1400, onComplete: () => layer.destroy() });
        }
        for (const obj of [...old.extras, ...old.emitters, ...old.spinners]) {
          obj.destroy();
        }
        this.buildSide(side, sim, true);
        this.refreshRightHalf(sim);
        rebuild = true;
      }
      for (const spinner of this.sides[side]?.spinners ?? []) {
        spinner.rotation += dt * 0.6;
      }
    }
    if (rebuild) {
      this.rebuildDecor(sim);
    }

    for (const cloud of this.clouds) {
      cloud.image.x += cloud.speed * dt;
      if (cloud.image.x > VIEW_WIDTH + (WORLD_WIDTH - VIEW_WIDTH) * 0.08 + 280) {
        cloud.image.x = -260;
      }
    }
    for (const bird of this.birds) {
      bird.phase += dt * 9;
      bird.image.x += bird.vx * dt;
      bird.image.y = bird.baseY + Math.sin(bird.phase * 0.25) * 18;
      bird.image.setTexture(Math.sin(bird.phase) > 0 ? 'bird' : 'bird_down');
      bird.image.setFlipX(bird.vx < 0);
      if (bird.image.x > VIEW_WIDTH + (WORLD_WIDTH - VIEW_WIDTH) * 0.3 + 180 || bird.image.x < -180) {
        bird.vx = -bird.vx;
        bird.baseY = 200 + Math.random() * 220;
      }
    }
    const wind = Math.sin(this.clock / 1700) * 0.5 + 0.5;
    for (const prop of this.props) {
      const phase = prop.getData('sway') as number | undefined;
      if (phase !== undefined) {
        prop.rotation = Math.sin(this.clock / 620 + phase) * 0.045 * (0.6 + wind);
      }
    }
  }
}
