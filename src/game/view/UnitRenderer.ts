import Phaser from 'phaser';
import type { MatchSim } from '../sim/MatchSim';
import type { SimEvent, SimUnit } from '../sim/simTypes';
import type { FormationId, Side, UnitId } from '../types';
import { ensureUnitAnimations, getAtlasMeta, unitAtlasKey, type UnitAnimMeta } from './assets';
import type { FxSystem } from './FxSystem';
import { AGE_THEME, FX_DEPTH } from './theme';

type AnimState = 'idle' | 'walk' | 'attack' | 'hit' | 'dying';

interface UnitView {
  uid: number;
  unitId: UnitId;
  side: Side;
  base: Phaser.GameObjects.Sprite;
  team: Phaser.GameObjects.Sprite;
  barBg: Phaser.GameObjects.Rectangle;
  barFill: Phaser.GameObjects.Rectangle;
  barShield: Phaser.GameObjects.Rectangle;
  pip: Phaser.GameObjects.Image;
  aura: Phaser.GameObjects.Image;
  /** Formation ring under the feet, and the formation's emblem over the group's lead. */
  ring: Phaser.GameObjects.Image;
  banner: Phaser.GameObjects.Image;
  nextEmberAtMs: number;
  state: AnimState;
  anims: Record<string, UnitAnimMeta>;
  anchorX: number;
  anchorY: number;
  /** 1 / the atlas render scale: frames rendered at 1.5x pixels per metre draw at 2/3 size. */
  drawScale: number;
  hasTeam: boolean;
  lastHitAtMs: number;
  flashUntilMs: number;
  nextFlashAtMs: number;
  spectral: boolean;
  spectralKind: 'echo' | 'garrison' | null;
  facing: number;
  x: number;
  y: number;
  heightPx: number;
  bodyWidth: number;
  flying: boolean;
  large: boolean;
  stepTimer: number;
  active: boolean;
}

const BAR_HEIGHT = 5;

/** Ring colours for each formation (gold shields, sky-blue volleys, red spearheads). */
const FORMATION_COLORS: Record<FormationId, number> = {
  shield_wall: 0xf2c14e,
  volley_line: 0x7fd1ff,
  spearhead: 0xff7a59,
};

export class UnitRenderer {
  private readonly views = new Map<number, UnitView>();

  private readonly dying: UnitView[] = [];

  private readonly free: UnitView[] = [];

  private clockMs = 0;

  public constructor(
    private readonly scene: Phaser.Scene,
    private readonly fx: FxSystem,
    private teamColors: Record<Side, number>,
  ) {}

  public setTeamColors(colors: Record<Side, number>): void {
    this.teamColors = colors;
    for (const view of this.views.values()) {
      this.applyTint(view);
    }
  }

  public reset(): void {
    for (const view of [...this.views.values(), ...this.dying]) {
      this.release(view);
    }
    this.views.clear();
    this.dying.length = 0;
  }

  public destroy(): void {
    this.reset();
    for (const view of this.free) {
      view.base.destroy();
      view.team.destroy();
      view.barBg.destroy();
      view.barFill.destroy();
      view.barShield.destroy();
      view.pip.destroy();
      view.aura.destroy();
      view.ring.destroy();
      view.banner.destroy();
    }
    this.free.length = 0;
  }

  public get activeCount(): number {
    return this.views.size + this.dying.length;
  }

  private createView(): UnitView {
    const scene = this.scene;
    const base = scene.add.sprite(0, 0, '__DEFAULT');
    const team = scene.add.sprite(0, 0, '__DEFAULT');
    const barBg = scene.add.rectangle(0, 0, 40, BAR_HEIGHT + 2, 0x0d0f14, 0.78).setOrigin(0, 0.5).setDepth(FX_DEPTH.overlay);
    const barFill = scene.add.rectangle(0, 0, 40, BAR_HEIGHT, 0x6ee06e, 1).setOrigin(0, 0.5).setDepth(FX_DEPTH.overlay + 1);
    const barShield = scene.add.rectangle(0, 0, 40, 2, 0xbfe7ff, 1).setOrigin(0, 0.5).setDepth(FX_DEPTH.overlay + 2);
    const pip = scene.add.image(0, 0, 'pip_player').setDepth(FX_DEPTH.overlay + 2).setScale(0.75);
    const aura = scene.add.image(0, 0, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    const ring = scene.add.image(0, 0, 'fx_ring').setVisible(false);
    const banner = scene.add.image(0, 0, 'fx_ring').setVisible(false).setDepth(FX_DEPTH.overlay + 3);
    const view: UnitView = {
      uid: 0, unitId: 'militia_swordsman', side: 'player', base, team, barBg, barFill, barShield, pip, aura, ring, banner, nextEmberAtMs: 0,
      state: 'idle', anims: {}, anchorX: 0.5, anchorY: 1, drawScale: 1, hasTeam: false, lastHitAtMs: -9999, flashUntilMs: 0, nextFlashAtMs: 0,
      spectral: false, spectralKind: null, facing: 1, x: 0, y: 0, heightPx: 90, bodyWidth: 40, flying: false, large: false,
      stepTimer: 0, active: false,
    };
    base.on(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (view.state === 'attack' || view.state === 'hit') {
        view.state = 'idle';
      }
    });
    return view;
  }

  private acquire(unit: SimUnit): UnitView | null {
    const key = unitAtlasKey(unit.def.id);
    if (!this.scene.textures.exists(key)) {
      return null;
    }
    const view = this.free.pop() ?? this.createView();
    const meta = getAtlasMeta(this.scene, key);
    view.uid = unit.uid;
    view.unitId = unit.def.id;
    view.side = unit.side;
    view.anims = ensureUnitAnimations(this.scene, unit.def.id);
    view.anchorX = meta.anchor?.x ?? 0.5;
    view.anchorY = meta.anchor?.y ?? 0.9;
    view.hasTeam = meta.hasTeam !== false;
    view.drawScale = 1 / Math.max(0.25, Number(meta.renderScale ?? 1));
    view.state = 'idle';
    view.lastHitAtMs = -9999;
    view.flashUntilMs = 0;
    view.nextFlashAtMs = 0;
    view.spectral = unit.spectral;
    view.spectralKind = unit.spectralKind;
    view.facing = unit.facing;
    view.heightPx = unit.def.heightPx;
    view.bodyWidth = unit.def.bodyWidth;
    view.flying = unit.def.isFlying;
    view.large = unit.def.tags.includes('large');
    view.stepTimer = 0;
    view.active = true;
    view.x = unit.x;
    view.y = unit.y;

    const idleFrame = 'idle_00';
    view.base.setTexture(key, idleFrame).setOrigin(view.anchorX, view.anchorY).setVisible(true).setActive(true).setAlpha(1);
    view.team.setTexture(key, view.hasTeam ? 'idle_00_team' : idleFrame).setOrigin(view.anchorX, view.anchorY).setVisible(view.hasTeam).setActive(true).setAlpha(1);
    view.pip.setTexture(unit.side === 'player' ? 'pip_player' : 'pip_ai').setVisible(true).setAlpha(0.9);
    view.barBg.setVisible(false);
    view.barFill.setVisible(false);
    view.barShield.setVisible(false);
    view.aura.setVisible(false);
    view.ring.setVisible(false);
    view.banner.setVisible(false);
    view.nextEmberAtMs = 0;
    this.applyTint(view);
    this.playLoop(view, 'idle');
    this.views.set(unit.uid, view);
    return view;
  }

  private applyTint(view: UnitView): void {
    const color = this.teamColors[view.side];
    view.team.setTint(color);
    view.pip.setTint(color);
    if (view.spectral) {
      const tint = view.spectralKind === 'garrison' ? 0xffe2a8 : 0xa8f0ff;
      view.base.setTint(tint);
      view.base.setAlpha(0.78);
      view.team.setAlpha(0.7);
    } else {
      view.base.clearTint();
      view.base.setAlpha(1);
      view.team.setAlpha(1);
    }
  }

  private release(view: UnitView): void {
    view.active = false;
    view.base.stop();
    view.base.setVisible(false).setActive(false);
    view.team.setVisible(false).setActive(false);
    view.barBg.setVisible(false);
    view.barFill.setVisible(false);
    view.barShield.setVisible(false);
    view.pip.setVisible(false);
    view.aura.setVisible(false);
    view.ring.setVisible(false);
    view.banner.setVisible(false);
    this.scene.tweens.killTweensOf([view.base, view.team]);
    this.free.push(view);
  }

  private playLoop(view: UnitView, name: 'idle' | 'walk', fpsScale = 1): void {
    const key = `${unitAtlasKey(view.unitId)}_${name}`;
    if (!this.scene.anims.exists(key)) {
      return;
    }
    const meta = view.anims[name];
    const current = view.base.anims.currentAnim?.key;
    if (current !== key || !view.base.anims.isPlaying) {
      view.base.play({ key, frameRate: (meta?.fps ?? 10) * fpsScale, startFrame: Math.floor(Math.random() * (meta?.frames ?? 1)) });
    } else if (fpsScale !== 1 && meta) {
      view.base.anims.msPerFrame = 1000 / (meta.fps * fpsScale);
    }
    view.state = name;
  }

  private playOnce(view: UnitView, name: 'attack' | 'hit' | 'death', frameRate?: number): boolean {
    const key = `${unitAtlasKey(view.unitId)}_${name}`;
    if (!this.scene.anims.exists(key)) {
      return false;
    }
    view.base.play({ key, frameRate: frameRate ?? view.anims[name]?.fps ?? 12 });
    return true;
  }

  public handleEvent(event: SimEvent, sim: MatchSim): void {
    switch (event.type) {
      case 'unit_attack': {
        const view = this.views.get(event.uid);
        if (!view) {
          return;
        }
        const meta = view.anims.attack;
        let fps = meta?.fps ?? 12;
        if (meta && meta.impact && meta.impact > 0) {
          // Retime so the impact frame lands exactly when the simulation applies the hit.
          fps = Phaser.Math.Clamp(meta.impact / Math.max(0.05, event.windupMs / 1000), 6, 40);
        }
        if (this.playOnce(view, 'attack', fps)) {
          view.state = 'attack';
        }
        return;
      }
      case 'unit_strike': {
        const view = this.views.get(event.uid);
        if (!view) {
          return;
        }
        const unit = sim.units.find((u) => u.uid === event.uid);
        if (unit && !unit.def.isRanged && event.hit) {
          const theme = AGE_THEME[unit.def.age];
          const hx = view.x + view.facing * (view.bodyWidth * 0.5 + 14);
          const hy = view.y - view.heightPx * 0.5;
          this.fx.slash(hx, hy, view.facing, theme.hitColor, view.large || event.cleave);
          if (view.large || event.cleave) {
            this.fx.dust(event.targetX, view.y, 6);
            this.fx.shake(0.0018, 90);
          }
        }
        return;
      }
      case 'unit_hit': {
        const view = this.views.get(event.uid);
        if (!view) {
          return;
        }
        view.lastHitAtMs = this.clockMs;
        const target = sim.units.find((u) => u.uid === event.uid);
        const share = target ? (event.amount + event.absorbed) / target.maxHp : 0.1;
        // Brief white flash only for meaningful hits, and never more than ~3 times a second,
        // so a busy front line does not read as a row of white silhouettes.
        if ((share >= 0.08 || event.critical) && this.clockMs >= view.nextFlashAtMs) {
          view.flashUntilMs = this.clockMs + 55;
          view.nextFlashAtMs = this.clockMs + 320;
        }
        const hy = view.y - view.heightPx * (view.flying ? 0.2 : 0.55);
        const heavy = share >= 0.15 || event.critical;
        if (event.absorbed > 0 && event.amount <= 0) {
          this.fx.flash('fx_ring', view.x, hy, { tint: 0xbfe7ff, scaleFrom: 0.35, scaleTo: 0.8, duration: 200 });
        } else {
          this.fx.hit(view.x - view.facing * 4, hy, event.critical ? 0xff5a7a : 0xffe7c2, heavy);
        }
        if (view.state === 'idle' && Math.random() < 0.5) {
          if (this.playOnce(view, 'hit')) {
            view.state = 'hit';
          }
        }
        if (event.critical) {
          this.fx.popup(view.x, hy - 30, 'EXECUTE', '#ff6b8a', 20);
        }
        return;
      }
      case 'unit_died': {
        const view = this.views.get(event.uid);
        if (!view) {
          return;
        }
        this.views.delete(event.uid);
        this.startDeath(view, event.spectral);
        return;
      }
      case 'unit_expired': {
        const view = this.views.get(event.uid);
        if (!view) {
          return;
        }
        this.views.delete(event.uid);
        this.startDeath(view, true);
        return;
      }
      case 'unit_blink': {
        const view = this.views.get(event.uid);
        const color = AGE_THEME.astral.primary;
        this.fx.flash('fx_rune', event.fromX, event.y - 50, { tint: color, scaleFrom: 0.2, scaleTo: 0.8, duration: 380 });
        this.fx.burst('dots', event.fromX, event.y - 50, 14, color, 1.2);
        this.fx.flash('fx_rune', event.toX, event.y - 50, { tint: color, scaleFrom: 0.9, scaleTo: 0.2, duration: 300 });
        this.fx.burst('dots', event.toX, event.y - 50, 12, 0xffffff);
        this.fx.lightning(event.fromX, event.y - 60, event.toX, event.y - 60, color, 2, 220);
        if (view) {
          view.x = event.toX;
        }
        return;
      }
      case 'unit_shielded': {
        const view = this.views.get(event.uid);
        if (!view) {
          return;
        }
        const tint = event.source === 'aegis' ? 0xffd36b : event.source === 'relic' ? 0xffb347 : 0x9fdcff;
        this.fx.flash('fx_ring', view.x, view.y - view.heightPx * 0.5, { tint, scaleFrom: 0.2, scaleTo: 0.9, duration: 320 });
        return;
      }
      case 'unit_hexed': {
        const view = this.views.get(event.uid);
        if (view) {
          this.fx.burst('dots', view.x, view.y - view.heightPx * 0.7, 5, 0xc35cff);
        }
        return;
      }
      case 'unit_rooted': {
        const view = this.views.get(event.uid);
        if (view && this.scene.textures.exists('fx_roots')) {
          // Roots coil up around the feet, hold, then sink back.
          const roots = this.scene.add.image(view.x, view.y + 4, 'fx_roots').setOrigin(0.5, 0.85).setDepth(FX_DEPTH.units + 60).setAlpha(0);
          const width = Math.max(56, view.bodyWidth * 1.7);
          roots.setScale(width / roots.width, 0.2 * (width / roots.width));
          this.scene.tweens.add({ targets: roots, alpha: 1, scaleY: width / roots.width, duration: 160, ease: 'Back.Out' });
          this.scene.tweens.add({ targets: roots, alpha: 0, delay: Math.max(200, event.durationMs - 260), duration: 260, onComplete: () => roots.destroy() });
        }
        return;
      }
      case 'hazard_spawned': {
        if (!this.scene.textures.exists('fx_burning_ground')) {
          return;
        }
        const laneY = sim.config.meta.laneY;
        const fire = this.scene.add.image(event.x, laneY + 10, 'fx_burning_ground').setOrigin(0.5, 0.8).setDepth(FX_DEPTH.decals + 1).setAlpha(0);
        const width = event.radius * 2.3;
        const sx = width / fire.width;
        fire.setScale(sx, sx * 0.4);
        this.scene.tweens.add({ targets: fire, alpha: 0.95, scaleY: sx, duration: 180, ease: 'Quad.Out' });
        this.scene.tweens.add({ targets: fire, scaleY: sx * 0.82, duration: 260, yoyo: true, repeat: Math.max(0, Math.floor(event.durationMs / 520) - 1), delay: 180, ease: 'Sine.InOut' });
        this.scene.tweens.add({ targets: fire, alpha: 0, delay: Math.max(200, event.durationMs - 300), duration: 300, onComplete: () => fire.destroy() });
        return;
      }
      case 'unit_knockback': {
        const view = this.views.get(event.uid);
        if (view && !view.flying) {
          this.fx.dust(view.x, view.y, 3);
        }
        return;
      }
      case 'unit_spawned': {
        const unit = sim.units.find((u) => u.uid === event.uid);
        if (!unit) {
          return;
        }
        const view = this.acquire(unit);
        if (!view) {
          return;
        }
        const theme = AGE_THEME[unit.def.age];
        if (event.reason === 'echo' || event.reason === 'garrison') {
          const tint = event.reason === 'garrison' ? 0xffd36b : AGE_THEME[sim.config.ages[sim.sides[unit.side].ageIndex]!.id].primary;
          this.fx.flash('fx_rune', unit.x, unit.y - 6, { tint, scaleFrom: 0.2, scaleTo: 0.75, duration: 520, scaleY: 0.4 });
          this.fx.burst('dots', unit.x, unit.y - unit.def.heightPx * 0.5, 14, tint, 1.1);
        } else if (event.reason === 'deploy') {
          this.fx.flash('fx_rune', unit.x, unit.y - 4, { tint: theme.primary, scaleFrom: 0.1, scaleTo: 0.6, duration: 400, scaleY: 0.4 });
          this.fx.burst('sparks', unit.x, unit.y - 30, 10, theme.primary);
        } else {
          this.fx.dust(unit.x, unit.y, 5);
        }
        view.base.setAlpha(0);
        view.team.setAlpha(0);
        this.scene.tweens.add({ targets: [view.base, view.team], alpha: view.spectral ? 0.75 : 1, duration: 220 });
        return;
      }
      default:
        return;
    }
  }

  private startDeath(view: UnitView, dissolve: boolean): void {
    view.state = 'dying';
    view.barBg.setVisible(false);
    view.barFill.setVisible(false);
    view.barShield.setVisible(false);
    view.pip.setVisible(false);
    view.aura.setVisible(false);
    this.dying.push(view);
    if (dissolve) {
      this.fx.burst('dots', view.x, view.y - view.heightPx * 0.5, 16, view.spectralKind === 'garrison' ? 0xffd36b : 0xa8f0ff);
      this.scene.tweens.add({
        targets: [view.base, view.team],
        alpha: 0,
        y: view.y - 20,
        duration: 420,
        onComplete: () => this.finishDeath(view),
      });
      return;
    }
    const played = this.playOnce(view, 'death');
    this.fx.dust(view.x - view.facing * 20, view.y, view.large ? 9 : 4);
    const fadeDelay = played ? Math.round(((view.anims.death?.frames ?? 8) / (view.anims.death?.fps ?? 12)) * 1000) + 350 : 100;
    this.scene.tweens.add({
      targets: [view.base, view.team],
      alpha: 0,
      delay: fadeDelay,
      duration: 650,
      onComplete: () => this.finishDeath(view),
    });
  }

  private finishDeath(view: UnitView): void {
    const index = this.dying.indexOf(view);
    if (index >= 0) {
      this.dying.splice(index, 1);
    }
    this.release(view);
  }

  /** Per rendered frame: interpolate positions, choose locomotion animation, update bars and status visuals. */
  public sync(sim: MatchSim, alpha: number, deltaMs: number): void {
    this.clockMs += deltaMs;
    const now = sim.timeMs;
    for (const unit of sim.units) {
      let view = this.views.get(unit.uid);
      if (!view) {
        view = this.acquire(unit) ?? undefined;
        if (!view) {
          continue;
        }
      }
      const x = unit.prevX + (unit.x - unit.prevX) * alpha;
      const y = unit.prevY + (unit.y - unit.prevY) * alpha;
      view.x = x;
      view.y = y;
      view.facing = unit.facing;
      const depth = FX_DEPTH.units + unit.laneOffset * 2 + (view.flying ? 30 : 0) + (unit.uid % 100) * 0.001;
      const sx = unit.facing;
      // Hover bob for flyers.
      const bob = view.flying ? Math.sin((this.clockMs + unit.uid * 137) / 260) * 4 : 0;
      const k = view.drawScale;
      view.base.setPosition(x, y + bob).setScale(sx * k, k).setDepth(depth);
      view.team.setPosition(x, y + bob).setScale(sx * k, k).setDepth(depth + 0.0005);

      if (view.state === 'idle' || view.state === 'walk') {
        const moving = Math.abs(unit.x - unit.prevX) > 0.01 && unit.state === 'advancing';
        if (moving) {
          const speed = Math.abs(unit.vx) / Math.max(1, unit.def.moveSpeed);
          this.playLoop(view, 'walk', Phaser.Math.Clamp(speed, 0.6, 1.9));
          if (view.large) {
            view.stepTimer -= deltaMs;
            if (view.stepTimer <= 0) {
              view.stepTimer = 520;
              this.fx.dust(x - unit.facing * 10, y, 2);
            }
          }
        } else {
          this.playLoop(view, 'idle');
        }
      }

      if (view.hasTeam) {
        const frameName = `${view.base.frame.name}_team`;
        if (view.team.frame.name !== frameName && view.team.texture.has(frameName)) {
          view.team.setFrame(frameName);
        }
      }

      // Flash / status tints.
      if (view.flashUntilMs > this.clockMs) {
        view.base.setTintFill(0xffffff);
        view.team.setTintFill(0xffffff);
      } else {
        let tint: number | null = view.spectral ? (view.spectralKind === 'garrison' ? 0xffe2a8 : 0xa8f0ff) : null;
        if (unit.hexUntilMs > now) {
          tint = 0xd7a6ff;
        } else if (unit.burnUntilMs > now) {
          tint = 0xffb27a;
        } else if (unit.slowUntilMs > now) {
          tint = unit.slowMoveMult === 0 ? 0xc8e0a0 : 0xb4d6ff;
        }
        if (tint !== null) {
          view.base.setTint(tint);
        } else {
          view.base.clearTint();
        }
        view.team.setTint(this.teamColors[view.side]);
      }
      if (unit.invulnerableUntilMs > now) {
        view.base.setAlpha(0.45 + 0.4 * Math.abs(Math.sin(this.clockMs / 40)));
      } else if (!view.spectral && view.base.alpha < 1 && !this.scene.tweens.isTweening(view.base)) {
        view.base.setAlpha(1);
      }

      // Burning: a few embers rise now and then.
      if (unit.burnUntilMs > now && this.clockMs >= view.nextEmberAtMs) {
        view.nextEmberAtMs = this.clockMs + 320;
        this.fx.burst('dots', x, y - view.heightPx * 0.45, 2, 0xff8a3c, 0.8);
      }

      // Formation: a ring under the feet, and the formation's emblem over the group's lead.
      if (unit.formation && !view.flying) {
        const color = FORMATION_COLORS[unit.formation];
        const grand = unit.formationTier >= 2;
        const ringWidth = Math.max(44, view.bodyWidth * 1.35);
        view.ring
          .setVisible(true)
          .setPosition(x, y + 1)
          .setTint(color)
          .setAlpha(grand ? 0.75 : 0.5)
          .setScale(ringWidth / 128, (ringWidth * 0.26) / 128)
          .setDepth(depth - 0.02);
        const bannerKey = `formation_${unit.formation}`;
        if (unit.formationLead && this.scene.textures.exists(bannerKey)) {
          const top = y - view.heightPx - 34 + Math.sin(this.clockMs / 300) * 2;
          const size = grand ? 46 : 38;
          if (view.banner.texture.key !== bannerKey) {
            view.banner.setTexture(bannerKey);
          }
          view.banner.setVisible(true).setPosition(x, top).setScale(size / Math.max(1, view.banner.width)).setAlpha(0.95);
        } else {
          view.banner.setVisible(false);
        }
      } else {
        view.ring.setVisible(false);
        view.banner.setVisible(false);
      }

      // Rally aura.
      if (unit.rallyUntilMs > now) {
        const theme = AGE_THEME[sim.config.ages[sim.sides[unit.side].ageIndex]!.id];
        view.aura
          .setVisible(true)
          .setPosition(x, y - view.heightPx * 0.45)
          .setTint(theme.primary)
          .setAlpha(0.35 + 0.15 * Math.sin(this.clockMs / 120))
          .setScale((view.bodyWidth / 64) * 1.8, (view.heightPx / 64) * 1.1)
          .setDepth(depth - 0.01);
      } else {
        view.aura.setVisible(false);
      }

      this.updateBar(view, unit, x, y + bob);
    }

    // Units that vanished without an event (should not happen) are dissolved defensively.
    if (this.views.size > sim.units.length) {
      const alive = new Set(sim.units.map((u) => u.uid));
      for (const [uid, view] of this.views) {
        if (!alive.has(uid)) {
          this.views.delete(uid);
          this.startDeath(view, true);
        }
      }
    }
  }

  private updateBar(view: UnitView, unit: SimUnit, x: number, y: number): void {
    const width = Phaser.Math.Clamp(view.bodyWidth * 0.95, 34, 72);
    const top = y - view.heightPx - (view.flying ? -18 : 8);
    const left = x - width / 2;
    const ratio = Phaser.Math.Clamp(unit.hp / unit.maxHp, 0, 1);
    const recentlyHit = this.clockMs - view.lastHitAtMs < 2200;
    const showBar = ratio < 0.999 || unit.shield > 0 || recentlyHit;
    view.pip.setPosition(left - 7, top).setVisible(true);
    view.barBg.setVisible(showBar);
    view.barFill.setVisible(showBar);
    if (!showBar) {
      view.barShield.setVisible(false);
      return;
    }
    view.barBg.setPosition(left - 1, top).setSize(width + 2, BAR_HEIGHT + 2);
    const color = ratio > 0.6 ? (view.side === 'player' ? 0x6ee0a0 : 0xf2c14e) : ratio > 0.3 ? 0xf29b3c : 0xe8504a;
    view.barFill.setPosition(left, top).setSize(Math.max(1, width * ratio), BAR_HEIGHT).setFillStyle(color, 1);
    if (unit.shield > 0) {
      const shieldRatio = Phaser.Math.Clamp(unit.shield / unit.maxHp, 0, 1);
      view.barShield.setVisible(true).setPosition(left, top - BAR_HEIGHT / 2 - 1).setSize(Math.max(2, width * shieldRatio), 3);
    } else {
      view.barShield.setVisible(false);
    }
  }

  public getViewPosition(uid: number): { x: number; y: number } | null {
    const view = this.views.get(uid);
    return view ? { x: view.x, y: view.y } : null;
  }
}
