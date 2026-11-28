import Phaser from 'phaser';
import { sideDirection, type MatchSim } from '../sim/MatchSim';
import type { SimEvent } from '../sim/simTypes';
import { AGE_IDS, type AgeId, type Side } from '../types';
import { frameAnchor, structureKey } from './assets';
import type { FxSystem } from './FxSystem';
import type { QualitySettings } from './quality';
import { AGE_THEME, FX_DEPTH } from './theme';

interface FortressView {
  side: Side;
  ageIndex: number;
  stage: number;
  base: Phaser.GameObjects.Image;
  team: Phaser.GameObjects.Image;
  mount: Phaser.GameObjects.Image;
  head: Phaser.GameObjects.Image;
  headTeam: Phaser.GameObjects.Image | null;
  pennant: Phaser.GameObjects.Rope;
  pennantPoints: Phaser.Math.Vector2[];
  smoke: Phaser.GameObjects.Particles.ParticleEmitter;
  fire: Phaser.GameObjects.Particles.ParticleEmitter;
  angle: number;
  recoil: number;
  fireFrameUntil: number;
  turretLevel: number;
  hitFlashUntil: number;
  destroyed: boolean;
}

/** Points on the fortress artwork (relative to the base anchor, player-facing) used for effects. */
const DAMAGE_POINTS = [
  { x: -40, y: -250 },
  { x: 50, y: -170 },
  { x: -120, y: -110 },
  { x: 90, y: -60 },
  { x: -10, y: -320 },
];

const PENNANT_OFFSET: Record<AgeId, { x: number; y: number }> = {
  hearth: { x: -62, y: -410 },
  arcane: { x: -40, y: -440 },
  beast: { x: -50, y: -430 },
  runeforge: { x: -60, y: -420 },
  astral: { x: -30, y: -460 },
};

function stageForRatio(ratio: number): number {
  if (ratio <= 0) {
    return 4;
  }
  if (ratio > 0.8) {
    return 0;
  }
  if (ratio > 0.55) {
    return 1;
  }
  if (ratio > 0.3) {
    return 2;
  }
  return 3;
}

export class FortressRenderer {
  private readonly views: Partial<Record<Side, FortressView>> = {};

  private clock = 0;

  public constructor(
    private readonly scene: Phaser.Scene,
    private readonly fx: FxSystem,
    private teamColors: Record<Side, number>,
    private quality: QualitySettings,
  ) {
    if (!scene.textures.exists('pennant')) {
      const tex = scene.textures.createCanvas('pennant', 96, 28);
      if (tex) {
        const ctx = tex.getContext();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(96, 6);
        ctx.lineTo(80, 14);
        ctx.lineTo(96, 22);
        ctx.lineTo(0, 28);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(0, 20, 96, 8);
        tex.refresh();
      }
    }
  }

  public setTeamColors(colors: Record<Side, number>): void {
    this.teamColors = colors;
    for (const view of Object.values(this.views)) {
      if (view) {
        view.team.setTint(colors[view.side]);
        view.pennant.setColors(colors[view.side]);
        view.headTeam?.setTint(colors[view.side]);
      }
    }
  }

  public setQuality(quality: QualitySettings): void {
    this.quality = quality;
  }

  public reset(sim: MatchSim): void {
    for (const side of ['player', 'ai'] as const) {
      this.views[side]?.base.destroy();
      this.views[side]?.team.destroy();
      this.views[side]?.mount.destroy();
      this.views[side]?.head.destroy();
      this.views[side]?.headTeam?.destroy();
      this.views[side]?.pennant.destroy();
      this.views[side]?.smoke.destroy();
      this.views[side]?.fire.destroy();
      delete this.views[side];
      this.create(sim, side);
    }
  }

  public destroy(): void {
    for (const side of ['player', 'ai'] as const) {
      const view = this.views[side];
      if (!view) {
        continue;
      }
      view.base.destroy();
      view.team.destroy();
      view.mount.destroy();
      view.head.destroy();
      view.headTeam?.destroy();
      view.pennant.destroy();
      view.smoke.destroy();
      view.fire.destroy();
      delete this.views[side];
    }
  }

  private ageKey(ageIndex: number): string {
    return structureKey(AGE_IDS[ageIndex]!);
  }

  private create(sim: MatchSim, side: Side): void {
    const ageIndex = sim.sides[side].ageIndex;
    const key = this.ageKey(ageIndex);
    if (!this.scene.textures.exists(key)) {
      return;
    }
    const x = sim.getBaseX(side);
    const y = sim.config.meta.laneY;
    const dir = sideDirection(side);
    const base = this.scene.add.image(x, y, key, 'fortress_0').setDepth(FX_DEPTH.fortress).setScale(dir, 1);
    const team = this.scene.add.image(x, y, key, 'fortress_0_team').setDepth(FX_DEPTH.fortress + 0.1).setScale(dir, 1).setTint(this.teamColors[side]);
    const pivot = sim.getTurretPivot(side);
    const mount = this.scene.add.image(pivot.x, pivot.y, key, 'mount_0').setDepth(FX_DEPTH.turret).setScale(dir, 1);
    const head = this.scene.add.image(pivot.x, pivot.y, key, 'head_0').setDepth(FX_DEPTH.turret + 1).setScale(dir, 1);
    const pennantPoints = Array.from({ length: 8 }, (_, i) => new Phaser.Math.Vector2(i * 12, 0));
    const pennant = this.scene.add.rope(x, y, 'pennant', undefined, pennantPoints, true).setDepth(FX_DEPTH.fortress + 0.2);
    pennant.setColors(this.teamColors[side]);
    const smoke = this.scene.add.particles(0, 0, 'fx_smoke', {
      emitting: false, lifespan: { min: 1600, max: 2600 }, speedY: { min: -70, max: -30 }, speedX: { min: -10, max: 25 },
      scale: { start: 0.7, end: 2.4 }, alpha: { start: 0.45, end: 0 }, tint: 0x4a4440, frequency: 160, maxParticles: 60,
    }).setDepth(FX_DEPTH.fortressFx);
    const fire = this.scene.add.particles(0, 0, 'fx_dot', {
      emitting: false, lifespan: { min: 350, max: 700 }, speedY: { min: -120, max: -50 }, speedX: { min: -20, max: 20 },
      scale: { start: 0.9, end: 0 }, tint: [0xffd27a, 0xff8a3c, 0xff5a1f], blendMode: Phaser.BlendModes.ADD, frequency: 45, maxParticles: 80,
    }).setDepth(FX_DEPTH.fortressFx + 1);

    const view: FortressView = {
      side, ageIndex, stage: 0, base, team, mount, head, headTeam: null, pennant, pennantPoints, smoke, fire,
      angle: side === 'player' ? 0.08 : Math.PI - 0.08, recoil: 0, fireFrameUntil: 0, turretLevel: -1, hitFlashUntil: 0, destroyed: false,
    };
    this.views[side] = view;
    this.applyFrames(view, sim);
  }

  private applyFrames(view: FortressView, sim: MatchSim): void {
    const key = this.ageKey(view.ageIndex);
    const dir = sideDirection(view.side);
    const setFrame = (image: Phaser.GameObjects.Image, frame: string) => {
      if (!image.texture.has(frame)) {
        image.setVisible(false);
        return;
      }
      const anchor = frameAnchor(this.scene, key, frame);
      image.setTexture(key, frame).setVisible(true).setOrigin(anchor.x, anchor.y);
    };
    setFrame(view.base, `fortress_${view.stage}`);
    setFrame(view.team, `fortress_${view.stage}_team`);
    const level = sim.sides[view.side].turretLevel;
    view.turretLevel = level;
    setFrame(view.mount, `mount_${level}`);
    setFrame(view.head, `head_${level}`);
    view.mount.setScale(dir, 1);
    view.mount.setVisible(view.stage < 4 && view.mount.visible);
    view.head.setVisible(view.stage < 4 && view.head.visible);
    const pennant = PENNANT_OFFSET[AGE_IDS[view.ageIndex]!];
    view.pennant.setPosition(sim.getBaseX(view.side) + pennant.x * dir, sim.config.meta.laneY + pennant.y).setVisible(view.stage < 3);
  }

  public handleEvent(event: SimEvent, sim: MatchSim): void {
    switch (event.type) {
      case 'turret_fired': {
        const view = this.views[event.side];
        if (!view) {
          return;
        }
        view.fireFrameUntil = this.clock + 150;
        view.recoil = 1;
        const age = AGE_IDS[event.ageIndex]!;
        const theme = AGE_THEME[age];
        this.fx.flash('fx_glow', event.muzzleX, event.muzzleY, { tint: theme.primary, scaleFrom: 0.3, scaleTo: 0.9, duration: 160 });
        if (age === 'runeforge') {
          this.fx.burst('smoke', event.muzzleX, event.muzzleY, 4, 0x8a827a);
          this.fx.burst('sparks', event.muzzleX, event.muzzleY, 6, 0xffb35a);
          this.fx.shake(0.0012, 80);
        } else if (age === 'astral') {
          this.fx.burst('dots', event.muzzleX, event.muzzleY, 6, theme.primary);
        } else if (age === 'beast') {
          this.fx.lightning(event.muzzleX, event.muzzleY, event.muzzleX + Math.cos(event.angle) * 40, event.muzzleY + Math.sin(event.angle) * 40, 0xbfe0ff, 2, 120);
        }
        return;
      }
      case 'turret_upgraded': {
        const view = this.views[event.side];
        if (!view) {
          return;
        }
        const pivot = sim.getTurretPivot(event.side);
        const theme = AGE_THEME[AGE_IDS[view.ageIndex]!];
        this.fx.flash('fx_rune', pivot.x, pivot.y, { tint: theme.primary, scaleFrom: 0.2, scaleTo: 1.1, duration: 600 });
        this.fx.burst('sparks', pivot.x, pivot.y, 18, theme.primary, 1.2);
        this.fx.burst('dots', pivot.x, pivot.y, 12, 0xffffff);
        this.applyFrames(view, sim);
        this.scene.tweens.add({ targets: [view.head, view.mount], scaleY: { from: 1.25, to: 1 }, duration: 380, ease: 'Back.easeOut' });
        return;
      }
      case 'age_advanced': {
        this.transform(event.side, sim);
        return;
      }
      case 'base_damaged': {
        const view = this.views[event.side];
        if (!view) {
          return;
        }
        view.hitFlashUntil = this.clock + 90;
        if (Math.random() < 0.45) {
          const p = DAMAGE_POINTS[Math.floor(Math.random() * DAMAGE_POINTS.length)]!;
          const dir = sideDirection(event.side);
          const x = sim.getBaseX(event.side) + p.x * dir * 0.6 + 60 * dir;
          const y = sim.config.meta.laneY + p.y * 0.5;
          this.fx.burst('debris', x, y, 3, 0x8a7a66);
        }
        return;
      }
      default:
        return;
    }
  }

  /** Age advancement: crossfade into the new fortress with a pillar of light. */
  private transform(side: Side, sim: MatchSim): void {
    const old = this.views[side];
    const x = sim.getBaseX(side);
    const y = sim.config.meta.laneY;
    if (old) {
      const ghosts = [old.base, old.team, old.mount, old.head];
      this.scene.tweens.add({ targets: ghosts, alpha: 0, duration: 900, onComplete: () => ghosts.forEach((g) => g.destroy()) });
      old.pennant.destroy();
      old.smoke.destroy();
      old.fire.destroy();
      delete this.views[side];
    }
    this.create(sim, side);
    const fresh = this.views[side];
    const theme = AGE_THEME[AGE_IDS[sim.sides[side].ageIndex]!];
    if (fresh) {
      for (const image of [fresh.base, fresh.team, fresh.mount, fresh.head]) {
        image.setAlpha(0);
      }
      this.scene.tweens.add({ targets: [fresh.base, fresh.team, fresh.mount, fresh.head], alpha: 1, duration: 1100, delay: 250 });
      this.scene.tweens.add({ targets: fresh.base, scaleY: { from: 1.06, to: 1 }, duration: 900, delay: 250, ease: 'Sine.easeOut' });
    }
    this.fx.flash('fx_glow', x, y - 220, { tint: theme.primary, scaleFrom: 1, scaleTo: 6, duration: 1100, scaleY: 1.6 });
    this.fx.flash('fx_ring', x, y, { tint: theme.secondary, scaleFrom: 0.5, scaleTo: 5, duration: 900, scaleY: 0.3 });
    this.fx.beam(x, y - 900, x, y, theme.primary, 60, 900);
    this.fx.burst('dots', x, y - 200, 40, theme.primary, 1.6);
    this.fx.burst('embers', x, y - 120, 24, theme.secondary, 1.3);
    this.fx.shake(0.004, 300);
  }

  public collapse(side: Side, sim: MatchSim): void {
    const view = this.views[side];
    if (!view) {
      return;
    }
    view.destroyed = true;
    view.stage = 4;
    this.applyFrames(view, sim);
    const x = sim.getBaseX(side);
    const y = sim.config.meta.laneY;
    for (let i = 0; i < 7; i += 1) {
      this.scene.time.delayedCall(i * 170, () => {
        const p = DAMAGE_POINTS[i % DAMAGE_POINTS.length]!;
        this.fx.explosion(x + p.x * sideDirection(side) * 0.8, y + p.y * 0.6, 70 + i * 8, 0xffa04a);
      });
    }
    this.fx.burst('debris', x, y - 120, 30, 0x7a6a58, 1.4);
  }

  public sync(sim: MatchSim, deltaMs: number): void {
    this.clock += deltaMs;
    for (const side of ['player', 'ai'] as const) {
      let view = this.views[side];
      if (!view) {
        this.create(sim, side);
        view = this.views[side];
        if (!view) {
          continue;
        }
      }
      if (view.ageIndex !== sim.sides[side].ageIndex) {
        this.transform(side, sim);
        view = this.views[side]!;
      }
      const base = sim.bases[side];
      const ratio = base.hp / base.maxHp;
      const stage = view.destroyed ? 4 : stageForRatio(ratio);
      if (stage !== view.stage || view.turretLevel !== sim.sides[side].turretLevel) {
        const worsened = stage > view.stage;
        view.stage = stage;
        this.applyFrames(view, sim);
        if (worsened) {
          const x = base.x;
          this.fx.burst('debris', x, sim.config.meta.laneY - 200, 18, 0x8a7a66, 1.2);
          this.fx.burst('smoke', x, sim.config.meta.laneY - 160, 10, 0x5a524a);
          this.fx.shake(0.003, 220);
        }
      }

      // Damage effects intensify with stage.
      const dir = sideDirection(side);
      const smokeOn = this.quality.fortressFx && stage >= 1;
      const fireOn = this.quality.fortressFx && stage >= 3;
      const p = DAMAGE_POINTS[(Math.floor(this.clock / 2200) + (side === 'ai' ? 2 : 0)) % 3]!;
      view.smoke.emitting = smokeOn;
      view.smoke.frequency = stage >= 3 ? 70 : stage === 2 ? 120 : 240;
      view.smoke.setPosition(base.x + p.x * dir, sim.config.meta.laneY + p.y);
      view.fire.emitting = fireOn;
      view.fire.setPosition(base.x + DAMAGE_POINTS[2]!.x * dir * 0.7, sim.config.meta.laneY + DAMAGE_POINTS[2]!.y + 30);

      // Hit flash.
      if (view.hitFlashUntil > this.clock) {
        view.base.setTint(0xffc0b0);
      } else {
        view.base.clearTint();
      }

      // Turret aim (visual only; the simulation decides targets and projectile directions).
      const pivot = sim.getTurretPivot(side);
      let desired: number;
      if (base.turretTargetUid !== null) {
        desired = Math.atan2(base.turretAimY - pivot.y, base.turretAimX - pivot.x);
      } else {
        desired = side === 'player' ? 0.12 + Math.sin(this.clock / 1400) * 0.06 : Math.PI - 0.12 - Math.sin(this.clock / 1400) * 0.06;
      }
      const delta = Phaser.Math.Angle.Wrap(desired - view.angle);
      view.angle += Phaser.Math.Clamp(delta, -0.008 * deltaMs, 0.008 * deltaMs);
      view.recoil = Math.max(0, view.recoil - deltaMs / 140);
      const rx = -Math.cos(view.angle) * view.recoil * 10;
      const ry = -Math.sin(view.angle) * view.recoil * 10;
      const frame = view.fireFrameUntil > this.clock ? `head_${view.turretLevel}_fire` : `head_${view.turretLevel}`;
      if (view.head.frame.name !== frame && view.head.texture.has(frame)) {
        view.head.setFrame(frame);
      }
      view.head.setPosition(pivot.x + rx, pivot.y + ry);
      if (side === 'player') {
        view.head.setScale(1, 1).setRotation(view.angle);
      } else {
        view.head.setScale(-1, 1).setRotation(view.angle + Math.PI);
      }

      // Pennant waving in the wind (rope deformation).
      const points = view.pennantPoints;
      for (let i = 0; i < points.length; i += 1) {
        const t = i / (points.length - 1);
        points[i]!.x = i * 12;
        points[i]!.y = Math.sin(this.clock / 180 - i * 0.7) * 5 * t + t * 3;
      }
      view.pennant.setScale(side === 'player' ? 1 : -1, 1);
      view.pennant.setDirty();
    }
  }

  public getTheme(side: Side, sim: MatchSim) {
    return AGE_THEME[AGE_IDS[sim.sides[side].ageIndex]!];
  }
}
