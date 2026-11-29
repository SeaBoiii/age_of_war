import Phaser from 'phaser';
import { GAME_CONFIG } from '../config/resolveConfig';
import { FIXED_STEP_MS, MAX_FRAME_CATCHUP_MS, WORLD_HEIGHT, WORLD_WIDTH } from '../constants/balance';
import { CHALLENGES } from '../content/progression';
import { MatchSim, otherSide } from '../sim/MatchSim';
import { AiController } from '../sim/ai/AiController';
import type { SimEvent } from '../sim/simTypes';
import { ABILITY_IDS, AGE_IDS, type AbilityId, type Side, type UnitId } from '../types';
import type { GameBridge, MatchFacts } from '../../state/gameBridge';
import type { BattleHud, GameCommand, Settings } from '../../state/types';
import { isAgeLoaded, markAssetFailed, queueAgeAssets } from '../view/assets';
import { BattlefieldRenderer } from '../view/BattlefieldRenderer';
import { EchoRenderer } from '../view/EchoRenderer';
import { FortressRenderer } from '../view/FortressRenderer';
import { FxSystem } from '../view/FxSystem';
import { ProjectileRenderer } from '../view/ProjectileRenderer';
import { QUALITY_PRESETS, type QualityPreset, type QualitySettings } from '../view/quality';
import { createProceduralTextures } from '../view/textures';
import { ECHO_FLAVOUR, teamColor } from '../view/theme';
import { UnitRenderer } from '../view/UnitRenderer';
import { AudioEngine } from '../../audio/AudioEngine';

const DEBUG = import.meta.env.DEV;
const HUD_INTERVAL_MS = 100;
const ATTRACT_ROUND_MS = 75_000;
/** [player age, ai age] for the menu demo battles (the AI side may start ahead). */
const ATTRACT_AGE_PAIRS: Array<[number, number]> = [[0, 0], [0, 1], [2, 2], [2, 3], [4, 4], [1, 1], [3, 3], [3, 4]];

type Phase = 'attract' | 'match' | 'cinematic' | 'ended';

export class BattleScene extends Phaser.Scene {
  private sim!: MatchSim;

  private aiControllers: Partial<Record<Side, AiController>> = {};

  private phase: Phase = 'attract';

  private accumulatorMs = 0;

  private hudTimerMs = 0;

  private attractTimerMs = 0;

  private attractRound = 0;

  private quality: QualitySettings = QUALITY_PRESETS.high;

  private settingsRef: Settings | null = null;

  private paletteRef = '';

  private variantRef = '';

  private fx!: FxSystem;

  private units!: UnitRenderer;

  private projectiles!: ProjectileRenderer;

  private fortresses!: FortressRenderer;

  private battlefield!: BattlefieldRenderer;

  private echo!: EchoRenderer;

  private readonly audio = AudioEngine.instance;

  private encountered = new Set<UnitId>();

  private usedLastStand = false;

  private pointerX: number | null = null;

  private seed = 1;

  private readonly onVisibility = () => {
    if (document.hidden && this.phase === 'match' && !this.bridge.getState().paused) {
      this.bridge.dispatch({ type: 'toggle_pause' });
    }
    this.accumulatorMs = 0;
  };

  public constructor(private readonly bridge: GameBridge) {
    super('battle');
  }

  public preload(): void {
    queueAgeAssets(this, 0);
    this.load.on(Phaser.Loader.Events.PROGRESS, (value: number) => {
      this.bridge.setLoading(Math.round(value * 100), 100, false);
    });
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      markAssetFailed(file.key);
      console.warn('[assets] failed to load', file.key);
    });
  }

  public create(): void {
    createProceduralTextures(this);
    this.cameras.main.setBackgroundColor(0x1a2233);
    const settings = this.bridge.getState().settings;
    this.quality = QUALITY_PRESETS[settings.quality];
    this.fx = new FxSystem(this, this.quality, { shake: settings.cameraShake, reducedMotion: settings.reducedMotion });
    const colors = this.teamColors();
    this.units = new UnitRenderer(this, this.fx, colors);
    this.projectiles = new ProjectileRenderer(this, this.fx, this.quality);
    this.fortresses = new FortressRenderer(this, this.fx, colors, this.quality);
    this.battlefield = new BattlefieldRenderer(this, this.quality);
    this.echo = new EchoRenderer(this, this.fx, colors);
    this.applyQuality(settings.quality);

    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      this.pointerX = pointer.worldX;
    });
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      const state = this.bridge.getState();
      if (state.targeting && this.phase === 'match') {
        if (pointer.rightButtonDown()) {
          this.bridge.dispatch({ type: 'cancel_targeting' });
          return;
        }
        this.bridge.dispatch({ type: 'cast_ability', ability: state.targeting, targetX: pointer.worldX });
      }
    });
    this.input.mouse?.disableContextMenu();

    document.addEventListener('visibilitychange', this.onVisibility);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);

    this.startAttract();
    // Only the initial (blocking) load drives the loading screen; later ages stream silently.
    this.load.off(Phaser.Loader.Events.PROGRESS);
    this.bridge.setLoading(100, 100, true);
    // Stream the remaining ages in the background so age advancement never waits on the network.
    this.time.delayedCall(400, () => {
      for (let age = 1; age < AGE_IDS.length; age += 1) {
        queueAgeAssets(this, age);
      }
      this.load.start();
    });
  }

  private cleanup(): void {
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.units?.destroy();
    this.projectiles?.destroy();
    this.fortresses?.destroy();
    this.battlefield?.destroy();
    this.echo?.destroy();
    this.fx?.destroy();
  }

  private teamColors(): Record<Side, number> {
    const palette = this.bridge.getState().progress.cosmetics.palette;
    return { player: teamColor('player', palette), ai: teamColor('ai', palette) };
  }

  private applyQuality(preset: QualityPreset): void {
    this.quality = QUALITY_PRESETS[preset];
    const scale = this.quality.resolutionScale;
    const width = Math.round(WORLD_WIDTH * scale);
    const height = Math.round(WORLD_HEIGHT * scale);
    if (this.scale.width !== width || this.scale.height !== height) {
      this.scale.setGameSize(width, height);
    }
    const camera = this.cameras.main;
    camera.setViewport(0, 0, width, height);
    camera.setZoom(scale);
    camera.centerOn(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
    this.fx.setQuality(this.quality);
    this.projectiles.setQuality(this.quality);
    this.fortresses.setQuality(this.quality);
    if (this.sim) {
      this.battlefield.setQuality(this.quality, this.sim);
    }
  }

  private syncSettings(): void {
    const state = this.bridge.getState();
    const settings = state.settings;
    if (settings !== this.settingsRef) {
      const previous = this.settingsRef;
      this.settingsRef = settings;
      this.fx.settings = { shake: settings.cameraShake, reducedMotion: settings.reducedMotion };
      if (!previous || previous.quality !== settings.quality) {
        this.applyQuality(settings.quality);
      }
      this.audio.applySettings(settings);
    }
    const cosmetics = state.progress.cosmetics;
    if (cosmetics.palette !== this.paletteRef) {
      this.paletteRef = cosmetics.palette;
      const colors = this.teamColors();
      this.units.setTeamColors(colors);
      this.fortresses.setTeamColors(colors);
      this.echo.setTeamColors(colors);
    }
    if (cosmetics.variant !== this.variantRef) {
      this.variantRef = cosmetics.variant;
      this.battlefield.setVariant(cosmetics.variant);
    }
  }

  // ---------------------------------------------------------------------------
  // Match lifecycle
  // ---------------------------------------------------------------------------

  private resetView(): void {
    this.units.reset();
    this.projectiles.reset();
    this.echo.reset();
    this.fx.reset();
    this.fortresses.reset(this.sim);
    this.battlefield.reset(this.sim);
    this.cameras.main.resetFX();
    // The painted battlefield is 2112px wide (96px margin each side); cinematic pans and zooms must stay inside it.
    this.cameras.main.setBounds(-90, -30, WORLD_WIDTH + 180, WORLD_HEIGHT + 60);
    this.cameras.main.setZoom(this.quality.resolutionScale);
    this.cameras.main.centerOn(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
    this.tweens.timeScale = 1;
    this.accumulatorMs = 0;
    this.hudTimerMs = 0;
  }

  private startAttract(): void {
    this.phase = 'attract';
    const loadedPairs = ATTRACT_AGE_PAIRS.filter(([a, b]) => isAgeLoaded(this, a) && isAgeLoaded(this, b));
    const pair = loadedPairs.length > 0 ? loadedPairs[this.attractRound % loadedPairs.length]! : [0, 0];
    this.attractRound += 1;
    this.seed = (Date.now() & 0xffff) + this.attractRound;
    this.sim = new MatchSim({
      seed: this.seed,
      difficulty: 'normal',
      startAgeIndex: pair[0],
      challenge: { id: 'attract', aiStartAgeBonus: Math.max(0, pair[1] - pair[0]) },
    });
    this.aiControllers = {
      player: new AiController(this.sim, 'player', GAME_CONFIG.difficulties.normal, { aggression: 1.2 }, this.seed + 3),
      ai: new AiController(this.sim, 'ai', GAME_CONFIG.difficulties.normal, {}, this.seed + 7),
    };
    this.attractTimerMs = 0;
    this.resetView();
    this.audio.playMusic('menu');
  }

  private startMatch(): void {
    const state = this.bridge.getState();
    const challenge = CHALLENGES.find((c) => c.id === state.challenge)?.modifiers;
    this.seed = (Date.now() ^ 0x5bd1e995) >>> 0;
    this.sim = new MatchSim({ seed: this.seed, difficulty: state.difficulty, startAgeIndex: 0, challenge });
    const difficulty = GAME_CONFIG.difficulties[state.difficulty];
    this.aiControllers = {
      ai: new AiController(this.sim, 'ai', difficulty, {}, this.seed + 11, DEBUG ? (m) => this.debugLog(`AI ${m}`) : undefined),
    };
    if (DEBUG && state.debugAiVsAi) {
      this.aiControllers.player = new AiController(this.sim, 'player', GAME_CONFIG.difficulties.normal, { aggression: 1.2 }, this.seed + 5, (m) =>
        this.debugLog(`PLAYER-AI ${m}`),
      );
    }
    this.encountered = new Set();
    this.usedLastStand = false;
    this.phase = 'match';
    this.resetView();
    // Opening flourish: sweep from the player's fortress across the field.
    if (!state.settings.reducedMotion) {
      const camera = this.cameras.main;
      camera.setZoom(this.quality.resolutionScale * 1.18);
      camera.centerOn(520, 600);
      camera.pan(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, 1600, 'Sine.easeInOut');
      camera.zoomTo(this.quality.resolutionScale, 1600, 'Sine.easeInOut');
    }
    this.audio.playMusic(0);
    this.audio.ui('battle_start');
    this.bridge.toast('The battle begins. Hold the line and seize the relic!', 'info');
    this.pushHud(true);
  }

  private beginEndCinematic(winner: Side): void {
    this.phase = 'cinematic';
    const loser = otherSide(winner);
    this.bridge.setCinematic(winner === 'player' ? 'victory' : 'defeat');
    this.fortresses.collapse(loser, this.sim);
    this.audio.playStinger(winner === 'player' ? 'victory' : 'defeat');
    const camera = this.cameras.main;
    const reduced = this.bridge.getState().settings.reducedMotion;
    if (!reduced) {
      camera.pan(this.sim.getBaseX(loser) + (loser === 'player' ? 260 : -260), 620, 1100, 'Cubic.easeOut');
      camera.zoomTo(this.quality.resolutionScale * 1.28, 1100, 'Cubic.easeOut');
      this.tweens.timeScale = 0.7;
    }
    camera.flash(400, 255, 236, 200, true);
    this.time.delayedCall(3400, () => {
      this.tweens.timeScale = 1;
      this.finishMatch(winner);
    });
  }

  private finishMatch(winner: Side): void {
    this.phase = 'ended';
    const player = this.sim.sides.player.stats;
    const entries = (record: Partial<Record<UnitId, number>>) => Object.entries(record) as Array<[UnitId, number]>;
    const favourite = entries(player.deployedByUnit).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const effective = entries(player.damageByUnit).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const echoUsed = ABILITY_IDS.reduce((sum, id) => sum + player.abilitiesUsed[id], 0);
    const state = this.bridge.getState();
    const facts: MatchFacts = {
      summary: {
        winner,
        durationMs: this.sim.timeMs,
        difficulty: state.difficulty,
        challenge: state.challenge,
        unitsDeployed: player.unitsDeployed,
        enemiesDefeated: player.kills,
        unitsLost: player.losses,
        damageDealt: Math.round(player.damageDealt),
        fortressDamage: Math.round(player.fortressDamageDealt),
        highestAge: player.highestAge,
        relicShare: player.relicHeldMs / Math.max(1, this.sim.timeMs),
        favouriteUnit: favourite,
        mostEffectiveUnit: effective,
        echoUsed,
        abilitiesUsed: { ...player.abilitiesUsed },
        goldEarned: Math.round(player.goldEarned),
        doctrines: [...this.sim.sides.player.doctrines],
      },
      encountered: [...this.encountered],
      usedLastStand: this.usedLastStand,
      fortressHpRatio: this.sim.bases.player.hp / this.sim.bases.player.maxHp,
    };
    this.bridge.finishMatch(facts);
    this.audio.playMusic('menu');
  }

  // ---------------------------------------------------------------------------
  // Commands
  // ---------------------------------------------------------------------------

  private handleCommand(command: GameCommand): void {
    switch (command.type) {
      case 'start_match':
      case 'restart_match':
        this.startMatch();
        return;
      case 'return_to_menu':
        this.startAttract();
        return;
      default:
        break;
    }
    if (this.phase !== 'match' || this.aiControllers.player) {
      return;
    }
    const sim = this.sim;
    switch (command.type) {
      case 'queue_unit': {
        const result = sim.queueUnit('player', command.unitId);
        if (result === 'queued') {
          this.audio.ui('queue');
        } else {
          this.audio.ui('deny');
          const messages: Record<string, string> = {
            queue_full: `Production queue is full (${sim.config.meta.maxQueue}).`,
            insufficient_gold: 'Not enough gold.',
            unit_locked: 'That unit belongs to another age.',
          };
          this.bridge.toast(messages[result] ?? 'Cannot recruit right now.', 'warn');
        }
        return;
      }
      case 'advance_age': {
        if (!sim.advanceAge('player')) {
          this.audio.ui('deny');
          this.bridge.toast(sim.getAdvanceCost('player') === null ? 'You have reached the final age.' : 'Not enough gold to advance.', 'warn');
        }
        return;
      }
      case 'upgrade_turret': {
        if (!sim.upgradeTurret('player')) {
          this.audio.ui('deny');
          this.bridge.toast(sim.getTurretUpgradeCost('player') === null ? 'Turret is fully upgraded for this age.' : 'Not enough gold to upgrade.', 'warn');
        }
        return;
      }
      case 'choose_doctrine':
        if (sim.chooseDoctrine('player', command.doctrine)) {
          this.audio.ui('doctrine');
        }
        return;
      case 'cast_ability': {
        let targetX = command.targetX;
        if (targetX === undefined && sim.config.echo.abilities[command.ability].requiresTarget) {
          // Keyboard/touch fallback: fire at the reticle, or at the enemy front line.
          targetX = this.echo.targetingX ?? sim.getFrontX('ai');
        }
        const result = sim.castAbility('player', command.ability, targetX);
        if (result !== 'ok') {
          this.audio.ui('deny');
          const messages: Record<string, string> = {
            insufficient_echo: 'Not enough Echo Energy.',
            cooldown: 'That command is still recharging.',
            lockout: 'Echo commands need a moment to settle.',
            no_allies: 'You need warriors on the field.',
            needs_target: 'Choose a target on the battlefield.',
          };
          this.bridge.toast(messages[result] ?? 'Cannot use that now.', 'warn');
        }
        return;
      }
      default:
        return;
    }
  }

  // ---------------------------------------------------------------------------
  // Frame loop
  // ---------------------------------------------------------------------------

  public update(_time: number, delta: number): void {
    for (const command of this.bridge.drainCommands()) {
      this.handleCommand(command);
    }
    this.syncSettings();

    const state = this.bridge.getState();
    const paused = this.phase === 'match' && state.paused;
    const frameMs = Math.min(delta, MAX_FRAME_CATCHUP_MS);

    // Never let the simulation run ahead of the artwork it needs.
    const assetsReady = isAgeLoaded(this, this.sim.sides.player.ageIndex) && isAgeLoaded(this, this.sim.sides.ai.ageIndex);
    if (!assetsReady) {
      queueAgeAssets(this, this.sim.sides.player.ageIndex);
      queueAgeAssets(this, this.sim.sides.ai.ageIndex);
      if (!this.load.isLoading()) {
        this.load.start();
      }
    }

    const simulate = !paused && assetsReady && (this.phase === 'match' || this.phase === 'attract' || this.phase === 'cinematic');
    if (simulate && !this.sim.finished) {
      this.accumulatorMs += frameMs;
      let steps = 0;
      while (this.accumulatorMs >= FIXED_STEP_MS && steps < 8) {
        this.aiControllers.player?.update(FIXED_STEP_MS);
        this.aiControllers.ai?.update(FIXED_STEP_MS);
        this.sim.step(FIXED_STEP_MS);
        this.accumulatorMs -= FIXED_STEP_MS;
        steps += 1;
      }
      if (steps === 8) {
        this.accumulatorMs = 0;
      }
    }

    for (const event of this.sim.drainEvents()) {
      this.handleSimEvent(event);
    }

    const alpha = Phaser.Math.Clamp(this.accumulatorMs / FIXED_STEP_MS, 0, 1);
    const renderDelta = paused ? 0 : frameMs;
    this.battlefield.sync(this.sim, renderDelta);
    this.fortresses.sync(this.sim, renderDelta);
    this.units.sync(this.sim, alpha, renderDelta);
    this.projectiles.sync(this.sim, alpha, renderDelta);
    this.echo.sync(this.sim, renderDelta);

    const targeting = this.phase === 'match' && state.targeting !== null && this.pointerX !== null;
    this.echo.showReticle(targeting ? this.pointerX : null, this.sim, targeting && this.sim.getAbilityStatus('player', state.targeting!).ready);

    if (this.phase === 'attract') {
      this.attractTimerMs += frameMs;
      if (this.sim.finished || this.attractTimerMs > ATTRACT_ROUND_MS) {
        this.startAttract();
      }
    }

    if (this.phase === 'match') {
      this.hudTimerMs += frameMs;
      if (this.hudTimerMs >= HUD_INTERVAL_MS) {
        this.hudTimerMs = 0;
        this.pushHud(false);
        let engaged = 0;
        for (const unit of this.sim.units) {
          if (this.sim.timeMs - unit.lastAttackAtMs < 1500) {
            engaged += 1;
          }
        }
        this.audio.setIntensity(engaged / 10);
      }
    }
  }

  private handleSimEvent(event: SimEvent): void {
    this.units.handleEvent(event, this.sim);
    this.projectiles.handleEvent(event, this.sim);
    this.fortresses.handleEvent(event, this.sim);
    this.echo.handleEvent(event, this.sim);
    const inMatch = this.phase === 'match';
    this.audio.onSimEvent(event, this.sim, this.phase === 'attract');

    switch (event.type) {
      case 'unit_spawned':
        if (inMatch) {
          this.encountered.add(event.unitId);
        }
        break;
      case 'gold_gain':
        if (event.side === 'player' && (inMatch || this.phase === 'cinematic')) {
          this.fx.popup(event.x, event.y, `+${event.amount}`, '#ffd76a', 22);
        }
        break;
      case 'match_finished':
        if (inMatch) {
          this.pushHud(true);
          this.beginEndCinematic(event.winner);
        }
        break;
      default:
        break;
    }
    if (!inMatch) {
      return;
    }
    const ageName = (side: Side) => this.sim.config.ages[this.sim.sides[side].ageIndex]!.fullName;
    switch (event.type) {
      case 'age_advanced':
        if (event.side === 'player') {
          this.bridge.toast(`Your civilisation ascends to the ${ageName('player')}!`, 'good');
          this.cameras.main.flash(500, 255, 240, 210, true);
        } else {
          this.bridge.toast(`The enemy has entered the ${ageName('ai')}.`, 'bad');
        }
        break;
      case 'turret_upgraded':
        if (event.side === 'player') {
          this.bridge.toast(`${this.sim.getTurretLevel('player').fullLabel} online.`, 'good');
        }
        break;
      case 'relic_captured':
        this.bridge.toast(event.side === 'player' ? 'Relic captured: bonus gold and Echo flow to you.' : 'The enemy controls the relic!', event.side === 'player' ? 'good' : 'bad');
        break;
      case 'chrono_telegraph':
        if (event.side === 'ai') {
          this.bridge.toast(`Enemy ${ECHO_FLAVOUR[AGE_IDS[event.ageIndex]!].chrono_strike} incoming!`, 'bad');
        }
        break;
      case 'ability_cast':
        if (event.side === 'ai' && event.ability !== 'chrono_strike') {
          this.bridge.toast(`Enemy used ${ECHO_FLAVOUR[AGE_IDS[event.ageIndex]!][event.ability]}.`, 'echo');
        }
        break;
      case 'last_stand':
        if (event.side === 'player') {
          this.usedLastStand = true;
          this.bridge.toast('Last Stand! The garrison rushes to defend the walls.', 'warn');
        } else {
          this.bridge.toast('The enemy garrison mounts a Last Stand.', 'info');
        }
        break;
      case 'fervor':
        this.bridge.toast(`Siege Fervor ${event.stacks}: fortresses take +${Math.round(event.stacks * this.sim.config.meta.lateGame.fortressDamageBonusPerStack * 100)}% damage.`, 'warn');
        break;
      case 'doctrine_offer':
        if (event.side === 'player') {
          this.bridge.toast('Choose a doctrine for your new age.', 'echo');
        }
        break;
      case 'doctrine_chosen':
        if (event.side === 'ai') {
          this.bridge.toast(`Enemy adopts the ${this.sim.config.doctrines[event.doctrine].name}.`, 'info');
        }
        break;
      default:
        break;
    }
  }

  private pushHud(force: boolean): void {
    if (!force && this.phase !== 'match') {
      return;
    }
    const sim = this.sim;
    const player = sim.sides.player;
    const age = sim.config.ages[player.ageIndex]!;
    const nextAge = sim.config.ages[player.ageIndex + 1];
    const queue = player.queue;
    const roster = sim.getRoster('player');
    const queueCounts = new Map<UnitId, number>();
    for (const entry of queue) {
      queueCounts.set(entry.unitId, (queueCounts.get(entry.unitId) ?? 0) + 1);
    }
    const turret = sim.getTurretLevel('player');
    const levels = age.turret.levels;
    const abilities = ABILITY_IDS.map((id) => {
      const def = sim.config.echo.abilities[id];
      const status = sim.getAbilityStatus('player', id);
      return {
        id,
        name: def.name,
        flavour: ECHO_FLAVOUR[age.id][id],
        hotkey: def.hotkey,
        description: def.description,
        cost: status.cost,
        cooldownMs: status.cooldownMs,
        cooldownTotalMs: def.cooldownMs,
        lockoutMs: status.lockoutMs,
        ready: status.ready,
        affordable: player.echo >= status.cost,
      };
    });
    const hud: BattleHud = {
      timeMs: sim.timeMs,
      gold: Math.floor(player.gold),
      income: sim.getIncomePerSecond('player'),
      echo: player.echo,
      echoMax: sim.config.echo.max,
      player: {
        ageIndex: player.ageIndex,
        baseHp: Math.ceil(sim.bases.player.hp),
        baseMaxHp: Math.round(sim.bases.player.maxHp),
        turretLevel: player.turretLevel,
        doctrines: [...player.doctrines],
        population: sim.getPopulation('player'),
      },
      ai: {
        ageIndex: sim.sides.ai.ageIndex,
        baseHp: Math.ceil(sim.bases.ai.hp),
        baseMaxHp: Math.round(sim.bases.ai.maxHp),
        turretLevel: sim.sides.ai.turretLevel,
        doctrines: [...sim.sides.ai.doctrines],
        population: sim.getPopulation('ai'),
      },
      populationCap: sim.config.meta.populationCap,
      turretLabel: turret.fullLabel,
      nextTurretLabel: levels[player.turretLevel + 1]?.fullLabel ?? null,
      turretUpgradeCost: sim.getTurretUpgradeCost('player'),
      advanceCost: sim.getAdvanceCost('player'),
      nextAgeLabel: nextAge?.fullName ?? null,
      units: roster.map((unit, index) => ({
        unitId: unit.id,
        name: unit.name,
        role: unit.role,
        unitClass: unit.unitClass,
        cost: unit.cost,
        spawnMs: unit.spawnMs,
        queuedCount: queueCounts.get(unit.id) ?? 0,
        affordable: player.gold >= unit.cost,
        hp: unit.maxHp,
        dps: Math.round((unit.damage * 1000) / unit.attackIntervalMs),
        range: unit.attackRange,
        hotkey: String(index + 1),
      })),
      queue: {
        items: queue.map((entry) => entry.unitId),
        headProgress: queue.length > 0 ? Phaser.Math.Clamp(1 - player.queueCooldownMs / Math.max(1, player.queueSpawnWindowMs), 0, 1) : 0,
        headEtaMs: queue.length > 0 ? player.queueCooldownMs : 0,
        limit: sim.config.meta.maxQueue,
        blockedByCap: queue.length > 0 && sim.isAtPopulationCap('player'),
      },
      abilities: abilities as BattleHud['abilities'],
      relic: {
        owner: sim.relic.owner,
        control: sim.relic.control,
        contested: sim.relic.contested,
        playerCount: sim.relic.playerCount,
        aiCount: sim.relic.aiCount,
      },
      fervorStacks: sim.fervorStacks,
      doctrineOffer: player.pendingDoctrine ? { ageIndex: player.ageIndex } : null,
      aiVsAi: Boolean(this.aiControllers.player),
    };
    this.bridge.setHud(hud);
  }

  private debugLog(message: string): void {
    this.bridge.pushDebugLog(`[${(this.sim.timeMs / 1000).toFixed(1)}s] ${message}`);
  }

  public getAbilityTargetHint(ability: AbilityId): boolean {
    return this.sim.config.echo.abilities[ability].requiresTarget;
  }
}
