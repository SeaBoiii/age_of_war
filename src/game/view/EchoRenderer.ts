import Phaser from 'phaser';
import type { MatchSim } from '../sim/MatchSim';
import type { SimEvent } from '../sim/simTypes';
import { AGE_IDS, type Side } from '../types';
import { frameAnchor, structureKey } from './assets';
import type { FxSystem } from './FxSystem';
import { AGE_THEME, ECHO_FLAVOUR, FX_DEPTH } from './theme';

interface Telegraph {
  id: number;
  side: Side;
  x: number;
  radius: number;
  startMs: number;
  delayMs: number;
  color: number;
  graphics: Phaser.GameObjects.Graphics;
  rune: Phaser.GameObjects.Image;
}

export class EchoRenderer {
  private relicBase: Phaser.GameObjects.Image | null = null;

  private relicCrystal: Phaser.GameObjects.Image | null = null;

  private relicGlow: Phaser.GameObjects.Image;

  private relicRing: Phaser.GameObjects.Graphics;

  private relicAge = -1;

  private readonly telegraphs: Telegraph[] = [];

  private reticle: Phaser.GameObjects.Graphics;

  private reticleRune: Phaser.GameObjects.Image;

  private clock = 0;

  public targetingX: number | null = null;

  public constructor(
    private readonly scene: Phaser.Scene,
    private readonly fx: FxSystem,
    private teamColors: Record<Side, number>,
  ) {
    this.relicGlow = scene.add.image(0, 0, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(FX_DEPTH.relic + 1).setVisible(false);
    this.relicRing = scene.add.graphics().setDepth(FX_DEPTH.decals);
    this.reticle = scene.add.graphics().setDepth(FX_DEPTH.decals + 1).setVisible(false);
    this.reticleRune = scene.add.image(0, 0, 'fx_rune').setBlendMode(Phaser.BlendModes.ADD).setDepth(FX_DEPTH.decals + 2).setVisible(false);
  }

  public setTeamColors(colors: Record<Side, number>): void {
    this.teamColors = colors;
  }

  public reset(): void {
    for (const t of this.telegraphs) {
      t.graphics.destroy();
      t.rune.destroy();
    }
    this.telegraphs.length = 0;
    this.relicAge = -1;
    this.targetingX = null;
  }

  public destroy(): void {
    this.reset();
    this.relicBase?.destroy();
    this.relicCrystal?.destroy();
    this.relicGlow.destroy();
    this.relicRing.destroy();
    this.reticle.destroy();
    this.reticleRune.destroy();
  }

  private ensureRelic(sim: MatchSim): void {
    const ageIndex = Math.max(sim.sides.player.ageIndex, sim.sides.ai.ageIndex);
    if (ageIndex === this.relicAge && this.relicBase) {
      return;
    }
    const key = structureKey(AGE_IDS[ageIndex]!);
    if (!this.scene.textures.exists(key) || !this.scene.textures.get(key).has('relic')) {
      return;
    }
    const x = sim.config.relic.x;
    const y = sim.config.meta.laneY - 30;
    const baseAnchor = frameAnchor(this.scene, key, 'relic');
    const crystalAnchor = frameAnchor(this.scene, key, 'relic_crystal');
    if (this.relicBase) {
      const old = [this.relicBase, this.relicCrystal].filter(Boolean) as Phaser.GameObjects.Image[];
      this.scene.tweens.add({ targets: old, alpha: 0, duration: 700, onComplete: () => old.forEach((o) => o.destroy()) });
      this.fx.burst('dots', x, y - 80, 24, AGE_THEME[AGE_IDS[ageIndex]!].primary, 1.3);
    }
    this.relicBase = this.scene.add.image(x, y, key, 'relic').setOrigin(baseAnchor.x, baseAnchor.y).setDepth(FX_DEPTH.relic).setScale(0.92);
    this.relicCrystal = this.scene.add.image(x, y - 120, key, 'relic_crystal').setOrigin(crystalAnchor.x, crystalAnchor.y).setDepth(FX_DEPTH.relic + 2);
    this.relicAge = ageIndex;
  }

  public handleEvent(event: SimEvent, sim: MatchSim): void {
    switch (event.type) {
      case 'ability_cast': {
        const theme = AGE_THEME[AGE_IDS[event.ageIndex]!];
        const name = ECHO_FLAVOUR[AGE_IDS[event.ageIndex]!][event.ability];
        const y = sim.config.meta.laneY;
        const color = theme.primary;
        if (event.ability === 'rally') {
          this.fx.flash('fx_ring', event.x, y - 10, { tint: color, scaleFrom: 0.3, scaleTo: 5.5, duration: 700, scaleY: 0.3 });
          this.fx.flash('fx_glow', event.x, y - 80, { tint: color, scaleFrom: 0.5, scaleTo: 2.6, duration: 600 });
          this.fx.burst('embers', event.x, y - 40, 22, color, 1.4);
          this.fx.shake(0.0025, 200);
        } else if (event.ability === 'aegis') {
          this.fx.flash('fx_rune', event.x, y - 60, { tint: 0xffd36b, scaleFrom: 0.4, scaleTo: 1.6, duration: 650 });
          this.fx.burst('dots', event.x, y - 70, 18, 0xffe7a0, 1.2);
        } else if (event.ability === 'ancestral_echo') {
          this.fx.flash('fx_rune', event.x, y - 8, { tint: color, scaleFrom: 1.4, scaleTo: 0.3, duration: 700, scaleY: 0.35 });
          this.fx.beam(event.x, y - 420, event.x, y, color, 26, 600);
          this.fx.burst('dots', event.x, y - 90, 26, theme.secondary, 1.4);
        }
        if (event.ability !== 'chrono_strike') {
          this.fx.popup(event.x, y - 210, name.toUpperCase(), theme.css, 22);
        }
        return;
      }
      case 'chrono_telegraph': {
        const color = event.side === 'player' ? AGE_THEME[AGE_IDS[event.ageIndex]!].primary : 0xff4a4a;
        const graphics = this.scene.add.graphics().setDepth(FX_DEPTH.decals);
        const rune = this.scene.add
          .image(event.x, sim.config.meta.laneY, 'fx_rune')
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(FX_DEPTH.decals + 1)
          .setTint(color)
          .setScale((event.radius * 2) / 150, (event.radius * 2 * 0.32) / 150)
          .setAlpha(0.2);
        this.telegraphs.push({ id: event.id, side: event.side, x: event.x, radius: event.radius, startMs: sim.timeMs, delayMs: event.delayMs, color, graphics, rune });
        this.fx.popup(event.x, sim.config.meta.laneY - 230, ECHO_FLAVOUR[AGE_IDS[event.ageIndex]!].chrono_strike.toUpperCase(), event.side === 'player' ? AGE_THEME[AGE_IDS[event.ageIndex]!].css : '#ff6a6a', 22);
        return;
      }
      case 'chrono_impact': {
        const index = this.telegraphs.findIndex((t) => t.id === event.id);
        const telegraph = index >= 0 ? this.telegraphs.splice(index, 1)[0] : undefined;
        telegraph?.graphics.destroy();
        telegraph?.rune.destroy();
        const theme = AGE_THEME[AGE_IDS[event.ageIndex]!];
        const color = event.side === 'player' ? theme.primary : 0xff6a5a;
        const y = sim.config.meta.laneY;
        this.fx.beam(event.x, -50, event.x, y - 20, color, 46, 380);
        this.fx.beam(event.x, -50, event.x, y - 20, 0xffffff, 14, 260);
        this.fx.flash('fx_ring', event.x, y - 10, { tint: color, scaleFrom: 0.2, scaleTo: (event.radius / 64) * 1.6, duration: 520, scaleY: 0.35 });
        this.fx.flash('fx_glow', event.x, y - 60, { tint: color, scaleFrom: 0.6, scaleTo: 3.4, duration: 420 });
        this.fx.burst('debris', event.x, y - 10, 16, theme.secondary, 1.3);
        this.fx.burst('sparks', event.x, y - 60, 24, color, 1.5);
        this.fx.burst('dots', event.x, y - 60, 20, 0xffffff, 1.6);
        this.fx.shake(0.006, 320);
        return;
      }
      case 'relic_captured': {
        const x = sim.config.relic.x;
        const y = sim.config.meta.laneY - 150;
        const color = this.teamColors[event.side];
        this.fx.flash('fx_glow', x, y, { tint: color, scaleFrom: 0.6, scaleTo: 3.2, duration: 700 });
        this.fx.burst('dots', x, y, 30, color, 1.6);
        this.fx.popup(x, y - 90, event.side === 'player' ? 'RELIC SEIZED' : 'RELIC LOST TO THE ENEMY', event.side === 'player' ? '#ffe08a' : '#ff8f8f', 24);
        return;
      }
      case 'relic_surge': {
        const x = sim.config.relic.x;
        const color = this.teamColors[event.side];
        this.fx.flash('fx_ring', x, sim.config.meta.laneY, { tint: color, scaleFrom: 0.5, scaleTo: 9, duration: 900, scaleY: 0.28 });
        return;
      }
      default:
        return;
    }
  }

  public showReticle(x: number | null, sim: MatchSim, ready: boolean): void {
    this.targetingX = x;
    if (x === null) {
      this.reticle.setVisible(false);
      this.reticleRune.setVisible(false);
      return;
    }
    const radius = sim.config.echo.abilities.chrono_strike.radiusPx;
    const y = sim.config.meta.laneY;
    const color = ready ? AGE_THEME[AGE_IDS[sim.sides.player.ageIndex]!].primary : 0x9aa3ad;
    this.reticle.clear().setVisible(true);
    this.reticle.lineStyle(3, color, 0.9);
    this.reticle.strokeEllipse(x, y, radius * 2, radius * 0.64);
    this.reticle.fillStyle(color, 0.12);
    this.reticle.fillEllipse(x, y, radius * 2, radius * 0.64);
    this.reticle.lineStyle(2, color, 0.6);
    this.reticle.lineBetween(x, y - 260, x, y - 20);
    this.reticleRune
      .setVisible(true)
      .setPosition(x, y)
      .setTint(color)
      .setRotation(this.clock / 900)
      .setScale((radius * 2) / 150, (radius * 0.64) / 150)
      .setAlpha(0.5);
  }

  public sync(sim: MatchSim, deltaMs: number): void {
    this.clock += deltaMs;
    this.ensureRelic(sim);
    const relic = sim.relic;
    const x = sim.config.relic.x;
    const laneY = sim.config.meta.laneY;
    const radius = sim.config.relic.radiusPx;

    if (this.relicCrystal) {
      const bob = Math.sin(this.clock / 600) * 8;
      this.relicCrystal.setPosition(x, laneY - 150 + bob).setRotation(Math.sin(this.clock / 1300) * 0.08);
      const ownerColor = relic.owner ? this.teamColors[relic.owner] : 0xfff0c8;
      const pulse = 0.55 + 0.25 * Math.sin(this.clock / 320);
      this.relicCrystal.setTint(relic.owner ? Phaser.Display.Color.GetColor(
        Math.round(((ownerColor >> 16) & 255) * 0.5 + 127),
        Math.round(((ownerColor >> 8) & 255) * 0.5 + 127),
        Math.round((ownerColor & 255) * 0.5 + 127),
      ) : 0xffffff);
      this.relicGlow.setVisible(true).setPosition(x, laneY - 150 + bob).setTint(ownerColor).setAlpha(pulse).setScale(relic.owner ? 1.6 : 1.1);
    }

    // Capture ring on the ground: neutral ring + an arc showing control progress for the leading side.
    const g = this.relicRing;
    g.clear();
    const control = relic.control;
    const leading: Side | null = control > 0.001 ? 'player' : control < -0.001 ? 'ai' : null;
    g.lineStyle(3, 0xffffff, relic.contested ? 0.55 + 0.35 * Math.sin(this.clock / 90) : 0.28);
    g.strokeEllipse(x, laneY + 4, radius * 2, radius * 0.5);
    if (leading) {
      const color = this.teamColors[leading];
      const fraction = Math.abs(control);
      g.lineStyle(6, color, 0.9);
      g.beginPath();
      const steps = Math.max(2, Math.round(48 * fraction));
      for (let i = 0; i <= steps; i += 1) {
        const a = -Math.PI / 2 + (i / 48) * Math.PI * 2;
        const px = x + Math.cos(a) * radius;
        const py = laneY + 4 + Math.sin(a) * radius * 0.25;
        if (i === 0) {
          g.moveTo(px, py);
        } else {
          g.lineTo(px, py);
        }
      }
      g.strokePath();
      if (relic.owner) {
        g.fillStyle(color, 0.08 + 0.04 * Math.sin(this.clock / 400));
        g.fillEllipse(x, laneY + 4, radius * 2, radius * 0.5);
      }
    }

    // Chrono strike telegraphs fill up as the strike approaches.
    for (const t of this.telegraphs) {
      const progress = Phaser.Math.Clamp((sim.timeMs - t.startMs) / t.delayMs, 0, 1);
      const tg = t.graphics;
      tg.clear();
      const blink = 0.5 + 0.5 * Math.sin(this.clock / (progress > 0.7 ? 50 : 110));
      tg.lineStyle(4, t.color, 0.6 + 0.4 * blink);
      tg.strokeEllipse(t.x, laneY, t.radius * 2, t.radius * 0.64);
      tg.fillStyle(t.color, 0.12 + 0.25 * progress);
      tg.fillEllipse(t.x, laneY, t.radius * 2 * progress, t.radius * 0.64 * progress);
      tg.lineStyle(2, t.color, 0.4 + 0.4 * progress);
      tg.lineBetween(t.x, laneY - 600 * (1 - progress) - 40, t.x, laneY - 20);
      t.rune.setAlpha(0.2 + 0.6 * progress).setRotation(this.clock / 300);
    }
  }
}
