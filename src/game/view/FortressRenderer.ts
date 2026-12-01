import Phaser from 'phaser';
import { sideDirection, type MatchSim } from '../sim/MatchSim';
import type { SimEvent, SimTurret } from '../sim/simTypes';
import { AGE_IDS, type AgeId, type Side } from '../types';
import { frameAnchor, structureKey } from './assets';
import type { FxSystem } from './FxSystem';
import type { QualitySettings } from './quality';
import { AGE_THEME, FX_DEPTH } from './theme';

/** One mounted turret: a fixed mount plus a head that aims, recoils and flashes on fire. */
interface TurretView {
  slot: number;
  typeId: string;
  ageIndex: number;
  level: number;
  mount: Phaser.GameObjects.Image;
  head: Phaser.GameObjects.Image;
  /** Frame prefix inside the turret's age atlas ('<id>_' for full art, '' for the legacy single-turret frames). */
  prefix: string;
  angle: number;
  recoil: number;
  fireFrameUntil: number;
}

interface FortressView {
  side: Side;
  ageIndex: number;
  stage: number;
  base: Phaser.GameObjects.Image;
  team: Phaser.GameObjects.Image;
  turrets: Array<TurretView | null>;
  sockets: Phaser.GameObjects.Image[];
  /** Platform towers raised for unlocked slots 2-5, by slot index. */
  platforms: Map<number, Phaser.GameObjects.Image>;
  pennant: Phaser.GameObjects.Rope;
  pennantPoints: Phaser.Math.Vector2[];
  smoke: Phaser.GameObjects.Particles.ParticleEmitter;
  fire: Phaser.GameObjects.Particles.ParticleEmitter;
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
  // Spire tips of the castle-kit fortresses (printed by scripts/assets/build_structures.py), the Beast tree's pole.
  hearth: { x: -86, y: -376 },
  arcane: { x: -86, y: -380 },
  beast: { x: -127, y: -372 },
  runeforge: { x: -86, y: -376 },
  astral: { x: -86, y: -437 },
};

const LOB_ANGLE = 1.05;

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
    if (!scene.textures.exists('turret_socket')) {
      // An empty, unlocked turret platform: a bronze-rimmed plinth with a glowing rune.
      const tex = scene.textures.createCanvas('turret_socket', 72, 40);
      if (tex) {
        const ctx = tex.getContext();
        const grad = ctx.createLinearGradient(0, 8, 0, 36);
        grad.addColorStop(0, '#5d5247');
        grad.addColorStop(1, '#2a241f');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(36, 22, 30, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#d6aa60';
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 226, 150, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(36, 14);
        ctx.lineTo(36, 30);
        ctx.moveTo(28, 22);
        ctx.lineTo(44, 22);
        ctx.stroke();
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
      }
    }
  }

  public setQuality(quality: QualitySettings): void {
    this.quality = quality;
  }

  public reset(sim: MatchSim): void {
    for (const side of ['player', 'ai'] as const) {
      this.destroyView(side);
      this.create(sim, side);
    }
  }

  public destroy(): void {
    for (const side of ['player', 'ai'] as const) {
      this.destroyView(side);
    }
  }

  private destroyView(side: Side): void {
    const view = this.views[side];
    if (!view) {
      return;
    }
    view.base.destroy();
    view.team.destroy();
    for (const turret of view.turrets) {
      this.destroyTurretView(turret);
    }
    for (const socket of view.sockets) {
      socket.destroy();
    }
    for (const platform of view.platforms.values()) {
      platform.destroy();
    }
    view.pennant.destroy();
    view.smoke.destroy();
    view.fire.destroy();
    delete this.views[side];
  }

  private destroyTurretView(turret: TurretView | null): void {
    turret?.mount.destroy();
    turret?.head.destroy();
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
      side, ageIndex, stage: 0, base, team, turrets: sim.bases[side].turrets.map(() => null), sockets: [], platforms: new Map(), pennant, pennantPoints, smoke, fire,
      hitFlashUntil: 0, destroyed: false,
    };
    this.views[side] = view;
    this.applyFrames(view, sim);
    this.syncTurrets(view, sim, false);
  }

  private setFrame(image: Phaser.GameObjects.Image, key: string, frame: string): boolean {
    if (!this.scene.textures.exists(key) || !this.scene.textures.get(key).has(frame)) {
      image.setVisible(false);
      return false;
    }
    const anchor = frameAnchor(this.scene, key, frame);
    image.setTexture(key, frame).setVisible(true).setOrigin(anchor.x, anchor.y);
    return true;
  }

  private applyFrames(view: FortressView, sim: MatchSim): void {
    const key = this.ageKey(view.ageIndex);
    const dir = sideDirection(view.side);
    this.setFrame(view.base, key, `fortress_${view.stage}`);
    this.setFrame(view.team, key, `fortress_${view.stage}_team`);
    const pennant = PENNANT_OFFSET[AGE_IDS[view.ageIndex]!];
    view.pennant.setPosition(sim.getBaseX(view.side) + pennant.x * dir, sim.config.meta.laneY + pennant.y).setVisible(view.stage < 3);
  }

  /** Brings the turret sprites in line with the simulation (build, upgrade, sell, slot unlocks). */
  private syncTurrets(view: FortressView, sim: MatchSim, celebrate: boolean): void {
    const base = sim.bases[view.side];
    const hidden = view.stage >= 4;
    this.syncPlatforms(view, sim, celebrate);
    base.turrets.forEach((turret, slot) => {
      const current = view.turrets[slot] ?? null;
      if (!turret) {
        if (current) {
          this.destroyTurretView(current);
          view.turrets[slot] = null;
        }
        return;
      }
      if (current && current.typeId === turret.typeId && current.level === turret.level) {
        return;
      }
      this.destroyTurretView(current);
      const created = this.createTurretView(view, sim, turret);
      view.turrets[slot] = created;
      if (created && celebrate) {
        this.scene.tweens.add({ targets: [created.head, created.mount], scaleY: { from: 1.3, to: 1 }, duration: 380, ease: 'Back.easeOut' });
      }
    });
    for (const turret of view.turrets) {
      turret?.mount.setVisible(!hidden && turret.mount.visible);
      turret?.head.setVisible(!hidden && turret.head.visible);
    }
    // Sockets mark unlocked, empty slots so the player can see where turrets can go.
    for (const socket of view.sockets) {
      socket.destroy();
    }
    view.sockets = [];
    if (!hidden) {
      for (let slot = 0; slot < base.slotsUnlocked; slot += 1) {
        if (!base.turrets[slot]) {
          const mount = sim.getTurretMount(view.side, slot);
          view.sockets.push(this.scene.add.image(mount.x, mount.y + 6, 'turret_socket').setDepth(FX_DEPTH.turret).setAlpha(0.9));
        }
      }
    }
  }

  /** Platform towers rise on unlocked slots 2-5 (slot 1 sits on the fortress itself). */
  private syncPlatforms(view: FortressView, sim: MatchSim, celebrate: boolean): void {
    const base = sim.bases[view.side];
    const key = this.ageKey(view.ageIndex);
    const dir = sideDirection(view.side);
    for (let slot = 1; slot < base.turrets.length; slot += 1) {
      const wanted = slot < base.slotsUnlocked && view.stage < 4;
      const existing = view.platforms.get(slot);
      if (!wanted) {
        existing?.destroy();
        view.platforms.delete(slot);
        continue;
      }
      if (existing) {
        continue;
      }
      const frame = `platform_${slot}`;
      if (!this.scene.textures.exists(key) || !this.scene.textures.get(key).has(frame)) {
        continue;
      }
      const mount = sim.getTurretMount(view.side, slot);
      const forward = sim.getTurretSlots(view.side)[slot]!.x > 0;
      const image = this.scene.add.image(mount.x, sim.config.meta.laneY, key).setScale(dir, 1)
        .setDepth(forward ? FX_DEPTH.fortress + 0.4 : FX_DEPTH.fortress - 0.6);
      this.setFrame(image, key, frame);
      view.platforms.set(slot, image);
      if (celebrate) {
        // The tower rises out of the ground.
        image.setScale(dir, 0.05);
        this.scene.tweens.add({ targets: image, scaleY: 1, duration: 650, ease: 'Back.easeOut' });
        this.fx.burst('debris', mount.x, sim.config.meta.laneY - 10, 14, 0x8a7a66, 1.1);
        this.fx.burst('smoke', mount.x, sim.config.meta.laneY - 20, 8, 0x8a827a);
      }
    }
  }

  private createTurretView(view: FortressView, sim: MatchSim, turret: SimTurret): TurretView | null {
    const key = this.ageKey(turret.ageIndex);
    if (!this.scene.textures.exists(key)) {
      return null;
    }
    const texture = this.scene.textures.get(key);
    const prefix = texture.has(`${turret.typeId}_head_0`) ? `${turret.typeId}_` : '';
    const mountPos = sim.getTurretMount(view.side, turret.slot);
    const dir = sideDirection(view.side);
    const mount = this.scene.add.image(mountPos.x, mountPos.y, key).setDepth(FX_DEPTH.turret + turret.slot * 0.01).setScale(dir, 1);
    const head = this.scene.add.image(mountPos.x, mountPos.y, key).setDepth(FX_DEPTH.turret + 1 + turret.slot * 0.01);
    this.setFrame(mount, key, `mount_${turret.level}`);
    this.setFrame(head, key, `${prefix}head_${turret.level}`);
    if (!prefix) {
      // Placeholder until the type's own art is rendered: tint by role so types stay distinguishable.
      const role = sim.getTurretDef(turret.typeId).role;
      if (role !== 'marksman') {
        head.setTint(role === 'barrage' ? 0xffc89a : 0xb8e2ff);
      }
    }
    return {
      slot: turret.slot,
      typeId: turret.typeId,
      ageIndex: turret.ageIndex,
      level: turret.level,
      mount,
      head,
      prefix,
      angle: view.side === 'player' ? 0.08 : Math.PI - 0.08,
      recoil: 0,
      fireFrameUntil: 0,
    };
  }

  public handleEvent(event: SimEvent, sim: MatchSim): void {
    switch (event.type) {
      case 'turret_fired': {
        const turret = this.views[event.side]?.turrets[event.slot];
        if (!turret) {
          return;
        }
        turret.fireFrameUntil = this.clock + 150;
        turret.recoil = 1;
        const age = AGE_IDS[event.ageIndex]!;
        const theme = AGE_THEME[age];
        this.fx.flash('fx_glow', event.muzzleX, event.muzzleY, { tint: theme.primary, scaleFrom: 0.3, scaleTo: 0.9, duration: 160 });
        const role = sim.getTurretDef(event.turretId).role;
        if (role === 'barrage' || age === 'runeforge') {
          this.fx.burst('smoke', event.muzzleX, event.muzzleY, 4, 0x8a827a);
          this.fx.burst('sparks', event.muzzleX, event.muzzleY, 5, 0xffb35a);
          if (role === 'barrage') {
            this.fx.shake(0.001, 70);
          }
        } else if (age === 'astral') {
          this.fx.burst('dots', event.muzzleX, event.muzzleY, 5, theme.primary);
        } else if (age === 'beast' && role === 'marksman') {
          this.fx.lightning(event.muzzleX, event.muzzleY, event.muzzleX + Math.cos(event.angle) * 40, event.muzzleY + Math.sin(event.angle) * 40, 0xbfe0ff, 2, 120);
        }
        return;
      }
      case 'turret_built':
      case 'turret_upgraded':
      case 'turret_sold':
      case 'turret_slot_unlocked': {
        const view = this.views[event.side];
        if (!view) {
          return;
        }
        const mount = sim.getTurretMount(event.side, event.slot);
        const theme = AGE_THEME[AGE_IDS[sim.sides[event.side].ageIndex]!];
        if (event.type === 'turret_sold') {
          this.fx.burst('debris', mount.x, mount.y, 12, 0x8a7a66, 1.1);
          this.fx.burst('smoke', mount.x, mount.y, 6, 0x6a625a);
        } else {
          this.fx.flash('fx_rune', mount.x, mount.y, { tint: theme.primary, scaleFrom: 0.2, scaleTo: event.type === 'turret_slot_unlocked' ? 0.8 : 1.1, duration: 600 });
          this.fx.burst('sparks', mount.x, mount.y, event.type === 'turret_upgraded' ? 18 : 12, theme.primary, 1.2);
          this.fx.burst('dots', mount.x, mount.y, 10, 0xffffff);
        }
        this.syncTurrets(view, sim, event.type !== 'turret_sold');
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

  /** Age advancement: crossfade into the new fortress with a pillar of light; turrets move to its platforms. */
  private transform(side: Side, sim: MatchSim): void {
    const old = this.views[side];
    const x = sim.getBaseX(side);
    const y = sim.config.meta.laneY;
    if (old) {
      const ghosts: Phaser.GameObjects.Image[] = [old.base, old.team, ...old.sockets, ...old.platforms.values()];
      for (const turret of old.turrets) {
        if (turret) {
          ghosts.push(turret.mount, turret.head);
        }
      }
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
      const images: Phaser.GameObjects.Image[] = [fresh.base, fresh.team, ...fresh.sockets, ...fresh.platforms.values()];
      for (const turret of fresh.turrets) {
        if (turret) {
          images.push(turret.mount, turret.head);
        }
      }
      for (const image of images) {
        image.setAlpha(0);
      }
      this.scene.tweens.add({ targets: images, alpha: 1, duration: 1100, delay: 250 });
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
    this.syncTurrets(view, sim, false);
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
      if (stage !== view.stage) {
        const worsened = stage > view.stage;
        view.stage = stage;
        this.applyFrames(view, sim);
        this.syncTurrets(view, sim, false);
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
      for (const turretView of view.turrets) {
        const turret = turretView ? base.turrets[turretView.slot] : null;
        if (!turretView || !turret) {
          continue;
        }
        this.updateTurretView(side, sim, turretView, turret, deltaMs);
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

  private updateTurretView(side: Side, sim: MatchSim, view: TurretView, turret: SimTurret, deltaMs: number): void {
    const def = sim.getTurretDef(turret.typeId);
    const mount = sim.getTurretMount(side, turret.slot);
    const idle = side === 'player' ? 0.12 + Math.sin(this.clock / 1400 + turret.slot) * 0.06 : Math.PI - 0.12 - Math.sin(this.clock / 1400 + turret.slot) * 0.06;
    let desired = idle;
    if (def.aim === 'lob') {
      desired = side === 'player' ? -LOB_ANGLE * (turret.targetUid !== null ? 1 : 0.55) : Math.PI + LOB_ANGLE * (turret.targetUid !== null ? 1 : 0.55);
    } else if (def.aim === 'direct' && turret.targetUid !== null) {
      desired = Math.atan2(turret.aimY - mount.y, turret.aimX - mount.x);
    } else if (def.aim === 'none') {
      desired = side === 'player' ? 0 : Math.PI;
    }
    const delta = Phaser.Math.Angle.Wrap(desired - view.angle);
    view.angle += Phaser.Math.Clamp(delta, -0.008 * deltaMs, 0.008 * deltaMs);
    view.recoil = Math.max(0, view.recoil - deltaMs / 140);
    const rx = -Math.cos(view.angle) * view.recoil * 10;
    const ry = -Math.sin(view.angle) * view.recoil * 10;
    const key = this.ageKey(view.ageIndex);
    const frame = view.fireFrameUntil > this.clock ? `${view.prefix}head_${view.level}_fire` : `${view.prefix}head_${view.level}`;
    if (view.head.frame.name !== frame && this.scene.textures.get(key).has(frame)) {
      view.head.setFrame(frame);
    }
    view.mount.setPosition(mount.x, mount.y);
    view.head.setPosition(mount.x + rx, mount.y + ry);
    if (side === 'player') {
      view.head.setScale(1, 1).setRotation(view.angle);
    } else {
      view.head.setScale(-1, 1).setRotation(view.angle + Math.PI);
    }
  }

  public getTheme(side: Side, sim: MatchSim) {
    return AGE_THEME[AGE_IDS[sim.sides[side].ageIndex]!];
  }
}
