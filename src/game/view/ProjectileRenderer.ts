import Phaser from 'phaser';
import type { MatchSim } from '../sim/MatchSim';
import type { SimEvent, SimProjectile } from '../sim/simTypes';
import { AGE_IDS, type ProjectileStyle } from '../types';
import type { FxSystem } from './FxSystem';
import type { QualitySettings } from './quality';
import { AGE_THEME, FX_DEPTH } from './theme';

interface StyleDef {
  texture: string;
  scale: number;
  tint: number | null;
  add: boolean;
  glow: number | null;
  glowScale: number;
  trail: 'dots' | 'embers' | 'smoke' | null;
  spin: number;
}

const STYLES: Record<ProjectileStyle, StyleDef> = {
  arrow: { texture: 'proj_arrow', scale: 1, tint: null, add: false, glow: null, glowScale: 0, trail: null, spin: 0 },
  bolt: { texture: 'proj_bolt', scale: 1, tint: null, add: false, glow: null, glowScale: 0, trail: null, spin: 0 },
  orb: { texture: 'proj_orb', scale: 0.9, tint: 0xa58bff, add: true, glow: 0x8d74ff, glowScale: 0.55, trail: 'dots', spin: 0 },
  hex: { texture: 'proj_hex', scale: 0.85, tint: 0xd27bff, add: true, glow: 0xa13bff, glowScale: 0.5, trail: 'dots', spin: 8 },
  firebolt: { texture: 'proj_orb', scale: 0.95, tint: 0xffa040, add: true, glow: 0xff6a1a, glowScale: 0.6, trail: 'embers', spin: 0 },
  bullet: { texture: 'proj_bullet', scale: 1, tint: 0xbfe8ff, add: true, glow: null, glowScale: 0, trail: null, spin: 0 },
  bomb: { texture: 'proj_bomb', scale: 1, tint: null, add: false, glow: 0xff9a3c, glowScale: 0.18, trail: 'smoke', spin: 6 },
  meteor: { texture: 'proj_rock', scale: 1, tint: 0xb9c8ff, add: false, glow: 0x9fe8ff, glowScale: 0.9, trail: 'embers', spin: 3 },
  harpoon: { texture: 'proj_harpoon', scale: 1, tint: null, add: false, glow: 0x9fd0ff, glowScale: 0.3, trail: null, spin: 0 },
  cannonball: { texture: 'proj_cannonball', scale: 1.2, tint: null, add: false, glow: 0xff8a3c, glowScale: 0.2, trail: 'smoke', spin: 0 },
  beam: { texture: 'proj_orb', scale: 1, tint: 0x9fe8ff, add: true, glow: null, glowScale: 0, trail: null, spin: 0 },
  spark: { texture: 'proj_orb', scale: 0.55, tint: 0xffb347, add: true, glow: 0xff8a3c, glowScale: 0.3, trail: null, spin: 0 },
};

interface ProjectileView {
  pid: number;
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  style: StyleDef;
  trailTimer: number;
  spin: number;
}

export class ProjectileRenderer {
  private readonly views = new Map<number, ProjectileView>();

  private readonly free: ProjectileView[] = [];

  public constructor(
    private readonly scene: Phaser.Scene,
    private readonly fx: FxSystem,
    private quality: QualitySettings,
  ) {}

  public setQuality(quality: QualitySettings): void {
    this.quality = quality;
  }

  private acquire(projectile: SimProjectile): ProjectileView {
    const style = STYLES[projectile.style];
    let view = this.free.pop();
    if (!view) {
      view = {
        pid: 0,
        sprite: this.scene.add.image(0, 0, style.texture),
        glow: this.scene.add.image(0, 0, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD),
        style,
        trailTimer: 0,
        spin: 0,
      };
    }
    view.pid = projectile.uid;
    view.style = style;
    view.trailTimer = 0;
    view.spin = 0;
    const ageTint = projectile.style === 'orb' || projectile.style === 'beam' ? AGE_THEME[AGE_IDS[projectile.ageIndex]!].primary : null;
    view.sprite
      .setTexture(style.texture)
      .setScale(style.scale * (projectile.turretLevel > 0 ? 1 + projectile.turretLevel * 0.12 : 1))
      .setVisible(true)
      .setActive(true)
      .setAlpha(1)
      .setDepth(FX_DEPTH.projectiles)
      .setBlendMode(style.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    const tint = ageTint ?? style.tint;
    if (tint !== null) {
      view.sprite.setTint(tint);
    } else {
      view.sprite.clearTint();
    }
    if (style.glow !== null) {
      view.glow.setVisible(true).setActive(true).setTint(ageTint ?? style.glow).setScale(style.glowScale).setAlpha(0.8).setDepth(FX_DEPTH.projectiles - 1);
    } else {
      view.glow.setVisible(false);
    }
    this.views.set(projectile.uid, view);
    return view;
  }

  private release(view: ProjectileView): void {
    view.sprite.setVisible(false).setActive(false);
    view.glow.setVisible(false).setActive(false);
    this.views.delete(view.pid);
    this.free.push(view);
  }

  public reset(): void {
    for (const view of [...this.views.values()]) {
      this.release(view);
    }
  }

  public destroy(): void {
    this.reset();
    for (const view of this.free) {
      view.sprite.destroy();
      view.glow.destroy();
    }
    this.free.length = 0;
  }

  public sync(sim: MatchSim, alpha: number, deltaMs: number): void {
    const seen = new Set<number>();
    for (const projectile of sim.projectiles) {
      if (!projectile.alive) {
        continue;
      }
      seen.add(projectile.uid);
      const view = this.views.get(projectile.uid) ?? this.acquire(projectile);
      const x = projectile.prevX + (projectile.x - projectile.prevX) * alpha;
      const y = projectile.prevY + (projectile.y - projectile.prevY) * alpha;
      const dx = projectile.x - projectile.prevX;
      const dy = projectile.y - projectile.prevY;
      let rotation = Math.abs(dx) + Math.abs(dy) > 0.01 ? Math.atan2(dy, dx) : Math.atan2(projectile.vy, projectile.vx);
      if (view.style.spin) {
        view.spin += (view.style.spin * deltaMs) / 1000;
        rotation = view.spin;
      }
      view.sprite.setPosition(x, y).setRotation(rotation);
      if (view.glow.visible) {
        view.glow.setPosition(x, y);
      }
      if (view.style.trail && this.quality.projectileTrails) {
        view.trailTimer -= deltaMs;
        if (view.trailTimer <= 0) {
          view.trailTimer = view.style.trail === 'smoke' ? 60 : 35;
          const tint = view.style.trail === 'smoke' ? 0x8a827a : view.glow.tintTopLeft;
          this.fx.burst(view.style.trail, x, y, 1, tint, 0.2);
        }
      }
    }
    for (const view of [...this.views.values()]) {
      if (!seen.has(view.pid)) {
        this.release(view);
      }
    }
  }

  public handleEvent(event: SimEvent, sim: MatchSim): void {
    if (event.type === 'turret_chain') {
      this.fx.lightning(event.fromX, event.fromY, event.toX, event.toY, 0x9fd0ff, 3, 200);
      return;
    }
    if (event.type === 'turret_fired') {
      const turret = sim.getTurretDef(event.turretId);
      if (turret.projectile.path === 'instant') {
        const theme = AGE_THEME[AGE_IDS[event.ageIndex]!];
        if (turret.projectile.style === 'spark') {
          this.fx.lightning(event.muzzleX, event.muzzleY, event.aimX, event.aimY, 0xbfe6ff, 3 + event.level, 160);
        } else {
          this.fx.beam(event.muzzleX, event.muzzleY, event.aimX, event.aimY, theme.primary, (turret.role === 'rapid' ? 5 : 8) + event.level * 3, turret.role === 'rapid' ? 160 : 300);
        }
      }
      return;
    }
    if (event.type !== 'projectile_impact') {
      return;
    }
    const { x, y } = event;
    switch (event.style) {
      case 'arrow':
      case 'bolt':
        if (!event.hitUnit) {
          this.fx.dust(x, y, 2);
        }
        break;
      case 'orb':
        this.fx.burst('dots', x, y, 8, 0xb8a4ff);
        this.fx.flash('fx_glow', x, y, { tint: 0x9d85ff, scaleFrom: 0.2, scaleTo: 0.8, duration: 220 });
        break;
      case 'hex':
        this.fx.flash('fx_rune', x, y, { tint: 0xc35cff, scaleFrom: 0.1, scaleTo: 0.55, duration: 380, scaleY: 0.5 });
        this.fx.burst('dots', x, y, 10, 0xd27bff);
        break;
      case 'firebolt':
        this.fx.explosion(x, y, 50, 0xff8a3c, false);
        break;
      case 'bullet':
        this.fx.burst('sparks', x, y, 4, 0xbfe8ff);
        break;
      case 'bomb':
      case 'cannonball':
        this.fx.explosion(x, y, Math.max(50, event.splashRadius), 0xffa04a, true);
        break;
      case 'meteor':
        this.fx.explosion(x, y, Math.max(80, event.splashRadius), 0x9fe8ff, true);
        this.fx.burst('dots', x, y - 10, 16, 0xe4f6ff, 1.4);
        break;
      case 'harpoon':
        this.fx.burst('sparks', x, y, 8, 0xbfe0ff);
        this.fx.flash('fx_spark', x, y, { tint: 0xd8ecff, scaleFrom: 0.4, scaleTo: 1.2, duration: 200 });
        break;
      case 'beam':
        this.fx.flash('fx_glow', x, y, { tint: 0x9fe8ff, scaleFrom: 0.5, scaleTo: 1.6, duration: 320 });
        this.fx.burst('dots', x, y, 12, 0xe4f6ff, 1.2);
        this.fx.shake(0.0018, 100);
        break;
      case 'spark':
        this.fx.burst('sparks', x, y, 3, 0xffb347);
        break;
      default:
        break;
    }
  }
}
