import Phaser from 'phaser';
import { GAME_CONFIG } from '../config/resolveConfig';
import { FIXED_STEP_MS, MAX_FRAME_CATCHUP_MS, VIEW_WIDTH, WORLD_HEIGHT, WORLD_WIDTH } from '../constants/balance';
import { CAMERA_MARGIN, CameraRig } from '../view/CameraRig';
import { CHALLENGES } from '../content/progression';
import { MatchSim, otherSide } from '../sim/MatchSim';
import { AiController } from '../sim/ai/AiController';
import type { ChallengeModifiers, SimEvent } from '../sim/simTypes';
import { ABILITY_IDS, AGE_IDS, FORMATION_IDS, FORMATION_LABELS, type AbilityId, type FormationId, type Side, type UnitId } from '../types';
import { formationEffect } from '../content/formations';
import type { GameBridge, MatchFacts } from '../../state/gameBridge';
import type { BattleHud, GameCommand, Settings, SpectatorSideHud } from '../../state/types';
import { isAgeLoaded, markAssetFailed, queueAgeAssets } from '../view/assets';
import { BattlefieldRenderer } from '../view/BattlefieldRenderer';
import { EchoRenderer } from '../view/EchoRenderer';
import { FortressRenderer } from '../view/FortressRenderer';
import { FxSystem } from '../view/FxSystem';
import { ProjectileRenderer } from '../view/ProjectileRenderer';
import { QUALITY_PRESETS, type QualityPreset, type QualitySettings } from '../view/quality';
import { createProceduralTextures } from '../view/textures';
import { ECHO_FLAVOUR, FACTION_PALETTES, teamColor } from '../view/theme';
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

  /** When each formation was last announced to the player (toasts are throttled). */
  private readonly formationToastAt = new Map<FormationId, number>();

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

  private cameraRig!: CameraRig;

  private readonly audio = AudioEngine.instance;

  private encountered = new Set<UnitId>();

  private usedLastStand = false;

  private pointerX: number | null = null;

  private seed = 1;

  private challengeModifiers: ChallengeModifiers | undefined;

  /** Watch mode: both sides are AI commanders and events become commentary. */
  private spectating = false;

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
    for (const id of FORMATION_IDS) {
      this.load.image(`formation_${id}`, `assets/ui/art/formation_${id}.webp`);
    }
    this.load.image('fx_burning_ground', 'assets/fx/burning_ground.webp');
    this.load.image('fx_roots', 'assets/fx/roots.webp');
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
    this.cameraRig = new CameraRig(this);
    this.applyQuality(settings.quality);

    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      this.pointerX = pointer.worldX;
    });
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      const state = this.bridge.getState();
      if (state.targeting && this.phase === 'match' && pointer.rightButtonDown()) {
        this.bridge.dispatch({ type: 'cancel_targeting' });
      }
    });
    // Aim on release, so dragging the battlefield to look around never fires a Chrono Strike.
    this.input.on(Phaser.Input.Events.POINTER_UP, (pointer: Phaser.Input.Pointer) => {
      const state = this.bridge.getState();
      if (!state.targeting || this.phase !== 'match' || pointer.rightButtonReleased() || this.cameraRig.consumeTap()) {
        return;
      }
      const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.bridge.dispatch({ type: 'cast_ability', ability: state.targeting, targetX: world.x });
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
    this.cameraRig?.destroy();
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
    const width = Math.round(VIEW_WIDTH * scale);
    const height = Math.round(WORLD_HEIGHT * scale);
    if (this.scale.width !== width || this.scale.height !== height) {
      this.scale.setGameSize(width, height);
    }
    const camera = this.cameras.main;
    const keepX = this.cameraRig?.center ?? VIEW_WIDTH / 2;
    camera.setViewport(0, 0, width, height);
    camera.setZoom(scale);
    camera.centerOn(keepX, WORLD_HEIGHT / 2);
    this.cameraRig?.setCenter(keepX);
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
    // The painted battlefield extends ~96px past each end; the camera and cinematics stay inside it.
    this.cameras.main.setBounds(-CAMERA_MARGIN, -30, WORLD_WIDTH + CAMERA_MARGIN * 2, WORLD_HEIGHT + 60);
    this.cameras.main.setZoom(this.quality.resolutionScale);
    this.cameras.main.centerOn(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
    this.cameraRig.locked = false;
    this.cameraRig.setFocus('free');
    // Open on your own stronghold: the enemy is a long march away.
    this.cameraRig.setCenter(VIEW_WIDTH / 2 - CAMERA_MARGIN);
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
      catchUpSides: ['player', 'ai'],
    });
    this.aiControllers = {
      player: new AiController(this.sim, 'player', GAME_CONFIG.difficulties.normal, { aggression: 1.2 }, this.seed + 3),
      ai: new AiController(this.sim, 'ai', GAME_CONFIG.difficulties.normal, {}, this.seed + 7),
    };
    this.attractTimerMs = 0;
    this.resetView();
    this.cameraRig.setCenter(WORLD_WIDTH / 2);
    this.cameraRig.setFocus('follow');
    this.audio.playMusic('menu');
  }

  private startMatch(): void {
    const state = this.bridge.getState();
    this.formationToastAt.clear();
    this.spectating = state.spectate.enabled;
    const challenge: ChallengeModifiers | undefined = this.spectating
      ? { id: 'spectate', playerIncomeMult: GAME_CONFIG.difficulties[state.spectate.left].incomeMultiplier }
      : CHALLENGES.find((c) => c.id === state.challenge)?.modifiers;
    this.challengeModifiers = challenge;
    this.seed = (Date.now() ^ 0x5bd1e995) >>> 0;
    const rightDifficulty = this.spectating ? state.spectate.right : state.difficulty;
    // When the left side is computer-controlled too (spectating, debug AI vs AI) it gets the AI's age catch-up.
    const leftIsAi = this.spectating || (DEBUG && state.debugAiVsAi);
    this.sim = new MatchSim({ seed: this.seed, difficulty: rightDifficulty, startAgeIndex: 0, challenge, catchUpSides: leftIsAi ? ['player', 'ai'] : undefined });
    const difficulty = GAME_CONFIG.difficulties[rightDifficulty];
    this.aiControllers = {
      ai: new AiController(this.sim, 'ai', difficulty, {}, this.seed + 11, DEBUG ? (m) => this.debugLog(`AI ${m}`) : undefined),
    };
    if (this.spectating) {
      this.aiControllers.player = new AiController(this.sim, 'player', GAME_CONFIG.difficulties[state.spectate.left], {}, this.seed + 5, DEBUG ? (m) => this.debugLog(`LEFT ${m}`) : undefined);
    }
    if (DEBUG && state.debugAiVsAi) {
      this.aiControllers.player = new AiController(this.sim, 'player', GAME_CONFIG.difficulties.normal, { aggression: 1.2 }, this.seed + 5, (m) =>
        this.debugLog(`PLAYER-AI ${m}`),
      );
    }
    this.encountered = new Set();
    this.usedLastStand = false;
    this.announcedGates = 0;
    this.bastionAnnounced = false;
    this.phase = 'match';
    this.resetView();
    // Watching: follow the fighting. Playing: start at home; drag, scroll or use the lane map to look around.
    this.cameraRig.setFocus(this.spectating ? 'follow' : 'free');
    // Opening flourish: sweep in on the player's fortress.
    if (!state.settings.reducedMotion) {
      const camera = this.cameras.main;
      const home = VIEW_WIDTH / 2 - CAMERA_MARGIN;
      camera.setZoom(this.quality.resolutionScale * 1.18);
      camera.centerOn(420, 600);
      camera.pan(home, WORLD_HEIGHT / 2, 1600, 'Sine.easeInOut');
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
    this.audio.playStinger(winner === 'player' || this.spectating ? 'victory' : 'defeat');
    const camera = this.cameras.main;
    const reduced = this.bridge.getState().settings.reducedMotion;
    this.cameraRig.locked = true;
    if (reduced) {
      camera.centerOn(this.sim.getBaseX(loser) + (loser === 'player' ? 500 : -500), WORLD_HEIGHT / 2);
    }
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
        turrets: {
          built: player.turretsBuilt,
          kills: player.turretKills,
          damage: Math.round(player.turretDamage),
          maxFielded: player.maxTurretsFielded,
          bestLevel: player.bestTurretLevel,
          types: [...player.turretTypesBuilt],
          final: this.sim.bases.player.turrets.map((t) => (t ? { typeId: t.typeId, level: t.level } : null)),
        },
        goldEarned: Math.round(player.goldEarned),
        doctrines: [...this.sim.sides.player.doctrines],
        spectator: this.spectating
          ? (() => {
              const ps = this.sim.sides.player.stats;
              const as = this.sim.sides.ai.stats;
              const echo = (st: typeof ps) => ABILITY_IDS.reduce((sum, id) => sum + st.abilitiesUsed[id], 0);
              return {
                left: state.spectate.left,
                right: state.spectate.right,
                ages: [this.sim.sides.player.ageIndex, this.sim.sides.ai.ageIndex] as [number, number],
                kills: [ps.kills, as.kills] as [number, number],
                turretKills: [ps.turretKills, as.turretKills] as [number, number],
                fortressDamage: [Math.round(ps.fortressDamageDealt), Math.round(as.fortressDamageDealt)] as [number, number],
                echoUsed: [echo(ps), echo(as)] as [number, number],
              };
            })()
          : undefined,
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
      case 'camera': {
        const rig = this.cameraRig;
        if (command.action === 'jump' && command.x !== undefined) {
          rig.jumpTo(command.x);
        } else if (command.action === 'follow') {
          rig.setFocus('follow');
        } else if (command.action === 'free') {
          rig.setFocus('free');
        } else if (command.action === 'home') {
          rig.jumpTo(this.sim.getBaseX('player') + VIEW_WIDTH / 2 - 240);
        } else if (command.action === 'enemy') {
          rig.jumpTo(this.sim.getBaseX('ai') - VIEW_WIDTH / 2 + 240);
        }
        return;
      }
      default:
        break;
    }
    if (this.phase !== 'match' || this.aiControllers.player) {
      return;
    }
    const sim = this.sim;
    switch (command.type) {
      case 'queue_unit': {
        const def = sim.config.units[command.unitId];
        // A locked elite card unlocks the unit instead of recruiting it.
        if (def.elite && sim.getRoster('player').includes(def) && !sim.isUnitUnlocked('player', def.id)) {
          this.unlockElite(def.id);
          return;
        }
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
      case 'unlock_elite':
        this.unlockElite(command.unitId);
        return;
      case 'buy_drill': {
        if (sim.buyDrill('player')) {
          const drills = sim.config.meta.drills;
          const rank = sim.sides.player.drillRank;
          this.audio.ui('doctrine');
          this.bridge.toast(`Veteran Drills rank ${rank}: warriors deal +${Math.round(rank * drills.damagePerRank * 100)}% damage; new recruits are tougher.`, 'good');
        } else {
          this.audio.ui('deny');
          this.bridge.toast(sim.getDrillCost('player') === null ? 'Veteran Drills open in the final age.' : 'Not enough gold for the next drill.', 'warn');
        }
        return;
      }
      case 'advance_age': {
        if (!sim.advanceAge('player')) {
          this.audio.ui('deny');
          const gate = sim.getAdvanceGateRemainingMs('player');
          this.bridge.toast(
            sim.getAdvanceCost('player') === null
              ? 'You have reached the final age.'
              : gate > 0
                ? `The next age opens in ${Math.ceil(gate / 1000)}s.`
                : 'Not enough gold to advance.',
            'warn',
          );
        }
        return;
      }
      case 'build_turret':
      case 'upgrade_turret':
      case 'sell_turret':
      case 'unlock_turret_slot': {
        const result =
          command.type === 'build_turret'
            ? sim.buildTurret('player', command.slot, command.turretId)
            : command.type === 'upgrade_turret'
              ? sim.upgradeTurretAt('player', command.slot)
              : command.type === 'sell_turret'
                ? sim.sellTurret('player', command.slot)
                : sim.unlockTurretSlot('player');
        if (result !== 'ok') {
          this.audio.ui('deny');
          const messages: Record<string, string> = {
            insufficient_gold: 'Not enough gold.',
            slot_locked: 'Open that turret slot first.',
            slot_occupied: 'That slot already holds a turret.',
            slot_empty: 'No turret on that slot.',
            max_level: 'That turret is already Mk III.',
            max_slots: 'Your fortress already mounts five turrets.',
            not_available: 'That turret belongs to another age.',
            disabled: 'Turret upgrades are disabled in this challenge.',
          };
          this.bridge.toast(messages[result] ?? 'Cannot do that right now.', 'warn');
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

  private unlockElite(unitId: UnitId): void {
    const sim = this.sim;
    const def = sim.config.units[unitId];
    const result = sim.unlockElite('player', unitId);
    if (result === 'ok') {
      this.audio.ui('doctrine');
      return;
    }
    this.audio.ui('deny');
    const messages: Record<string, string> = {
      insufficient_gold: `Unlocking the ${def.name} costs ${def.elite?.unlockCost ?? 0} gold.`,
      already_unlocked: `The ${def.name} is already unlocked.`,
      not_available: 'That unit cannot be unlocked in this age.',
    };
    this.bridge.toast(messages[result] ?? 'Cannot unlock that now.', 'warn');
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
      const speed = this.spectating && this.phase === 'match' ? state.spectate.speed : 1;
      this.accumulatorMs += frameMs * speed;
      let steps = 0;
      const maxSteps = 8 * speed;
      while (this.accumulatorMs >= FIXED_STEP_MS && steps < maxSteps) {
        this.aiControllers.player?.update(FIXED_STEP_MS);
        this.aiControllers.ai?.update(FIXED_STEP_MS);
        this.sim.step(FIXED_STEP_MS);
        this.accumulatorMs -= FIXED_STEP_MS;
        steps += 1;
      }
      if (steps === maxSteps) {
        this.accumulatorMs = 0;
      }
    }

    for (const event of this.sim.drainEvents()) {
      this.handleSimEvent(event);
    }

    this.updateCamera(state, frameMs);
    this.announceTimetable();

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

  private announcedGates = 0;

  private bastionAnnounced = false;

  /** Announce the shared age timetable and the end of the Bastion of Ages. */
  private announceTimetable(): void {
    if (this.phase !== 'match') {
      return;
    }
    const sim = this.sim;
    const gates = sim.config.meta.ageGatesMs;
    while (this.announcedGates < gates.length && sim.timeMs >= gates[this.announcedGates]!) {
      const age = sim.config.ages[this.announcedGates + 1];
      this.announcedGates += 1;
      if (age && this.announcedGates > 0) {
        this.bridge.toast(`The ${age.fullName} has dawned: any commander may now ascend.`, 'info');
        if (this.spectating) {
          this.bridge.pushFeed({ side: null, text: `The ${age.fullName} dawns.`, ageIndex: age.index ?? this.announcedGates, atMs: sim.timeMs });
        }
      }
    }
    if (!this.bastionAnnounced && sim.config.meta.bastion.untilMs > 0 && sim.timeMs >= sim.config.meta.bastion.untilMs) {
      this.bastionAnnounced = true;
      this.bridge.toast('The Bastion of Ages fades: fortresses can now fall.', 'warn');
    }
  }

  /** Drive the camera rig, then publish the view for the lane map and the audio listener. */
  private updateCamera(state: ReturnType<GameBridge['getState']>, frameMs: number): void {
    const rig = this.cameraRig;
    const sim = this.sim;
    rig.inputEnabled = this.phase === 'match' && state.mode === 'playing' && !state.paused && state.panel === null && state.cinematic === 'none';
    const playerFront = sim.getFrontX('player');
    const aiFront = sim.getFrontX('ai');
    // Follow the clash: midway between the two fronts, leaning toward your own army.
    rig.followX = this.phase === 'attract' || this.spectating ? (playerFront + aiFront) / 2 : playerFront * 0.6 + aiFront * 0.4;
    rig.update(frameMs);
    this.audio.setListenerX(rig.center);

    const live = this.bridge.live;
    live.active = this.phase === 'match' || this.phase === 'cinematic';
    live.worldWidth = WORLD_WIDTH;
    live.viewWidth = rig.viewWidth;
    live.viewLeft = this.cameras.main.midPoint.x - rig.viewWidth / 2;
    live.follow = rig.focus === 'follow';
    live.relicX = sim.config.relic.x;
    live.relicOwner = sim.relic.owner;
    live.bases = [sim.getBaseX('player'), sim.getBaseX('ai')];
    let n = 0;
    const max = live.units.length / 3;
    for (const unit of sim.units) {
      if (!unit.alive || n >= max) {
        continue;
      }
      live.units[n * 3] = unit.x;
      live.units[n * 3 + 1] = unit.side === 'player' ? 0 : 1;
      live.units[n * 3 + 2] = unit.def.isFlying ? 1 : 0;
      n += 1;
    }
    live.unitCount = n;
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
    if (this.spectating) {
      this.commentate(event);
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
      case 'elite_unlocked': {
        const def = this.sim.config.units[event.unitId];
        if (event.side === 'player') {
          this.bridge.toast(`${def.name} unlocked: ${def.elite?.abilityName ?? 'elite'} ready to recruit.`, 'good');
        } else {
          this.bridge.toast(`The enemy unlocked the ${def.name}.`, 'bad');
        }
        break;
      }
      case 'formation_formed':
        if (event.side === 'player' && this.sim.timeMs - (this.formationToastAt.get(event.formation) ?? -1e9) > 20_000) {
          this.formationToastAt.set(event.formation, this.sim.timeMs);
          this.bridge.toast(`${event.tier >= 2 ? 'Grand ' : ''}${FORMATION_LABELS[event.formation]} formed: ${formationEffect(this.sim.config, event.formation, event.tier)}.`, 'good');
        }
        break;
      case 'turret_upgraded':
        if (event.side === 'player') {
          const def = this.sim.getTurretDef(event.turretId);
          this.bridge.toast(`${def.levels[event.level]!.fullLabel} online.`, 'good');
        }
        break;
      case 'turret_built':
        if (event.side === 'player') {
          this.bridge.toast(`${this.sim.getTurretDef(event.turretId).name} mounted on slot ${event.slot + 1}.`, 'good');
        }
        break;
      case 'turret_sold':
        if (event.side === 'player') {
          this.bridge.toast(`${this.sim.getTurretDef(event.turretId).name} dismantled: +${event.refund} gold.`, 'info');
        }
        break;
      case 'turret_slot_unlocked':
        if (event.side === 'player') {
          this.bridge.toast(`Turret slot ${event.slot + 1} opened. Choose a turret to mount.`, 'good');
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
    const sideSummary = (side: 'player' | 'ai') => {
      const turrets = sim.bases[side].turrets.filter((t): t is NonNullable<typeof t> => t !== null);
      return {
        turretCount: turrets.length,
        slotsUnlocked: sim.bases[side].slotsUnlocked,
        bestTurretLevel: turrets.reduce((best, t) => Math.max(best, t.level), -1),
      };
    };
    const playerBase = sim.bases.player;
    const fortifications = {
      slots: playerBase.turrets.map((turret, slot) => {
        if (slot >= playerBase.slotsUnlocked) {
          return { slot, state: 'locked' as const, turret: null };
        }
        if (!turret) {
          return { slot, state: 'empty' as const, turret: null };
        }
        const def = sim.getTurretDef(turret.typeId);
        const levelDef = sim.getTurretLevelDef(turret);
        const upgradeCost = sim.getTurretUpgradeCostAt('player', slot);
        return {
          slot,
          state: 'turret' as const,
          turret: {
            typeId: def.id,
            name: def.name,
            role: def.role,
            ageIndex: def.ageIndex,
            level: turret.level,
            levelLabel: levelDef.label,
            dps: Math.round(sim.getTurretDpsOf('player', turret)),
            range: Math.round(sim.getTurretRangeOf('player', turret)),
            upgradeCost,
            nextDps: upgradeCost !== null ? Math.round(sim.getTurretDpsOf('player', turret, turret.level + 1)) : null,
            sellValue: sim.getSellValue('player', slot),
            outdated: def.ageIndex < player.ageIndex,
            engaged: turret.targetUid !== null,
          },
        };
      }),
      options: sim.getAvailableTurrets('player').map((def) => ({
        ageIndex: def.ageIndex,
        older: def.ageIndex < player.ageIndex,
        typeId: def.id,
        name: def.name,
        role: def.role,
        description: def.description,
        buildCost: def.buildCost,
        dps: Math.round((def.levels[0]!.damage * 1000) / def.levels[0]!.attackIntervalMs),
        range: def.levels[0]!.range,
        canHitFlying: def.canHitFlying,
        affordable: player.gold >= def.buildCost,
      })),
      slotsUnlocked: playerBase.slotsUnlocked,
      maxSlots: sim.config.meta.turretSlots.max,
      unlockCost: sim.getSlotUnlockCost('player'),
      upgradesDisabled: Boolean(this.challengeModifiers?.disableTurretUpgrades),
      power: Math.round(sim.getTurretPower('player')),
    };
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
        ...sideSummary('player'),
        doctrines: [...player.doctrines],
        population: sim.getPopulation('player'),
      },
      ai: {
        ageIndex: sim.sides.ai.ageIndex,
        baseHp: Math.ceil(sim.bases.ai.hp),
        baseMaxHp: Math.round(sim.bases.ai.maxHp),
        ...sideSummary('ai'),
        doctrines: [...sim.sides.ai.doctrines],
        population: sim.getPopulation('ai'),
      },
      populationCap: sim.config.meta.populationCap,
      fortifications,
      spectator: this.spectating ? { player: this.spectatorSide('player'), ai: this.spectatorSide('ai') } : null,
      advanceCost: sim.getAdvanceCost('player'),
      advanceGateMs: sim.getAdvanceGateRemainingMs('player'),
      drills: {
        rank: player.drillRank,
        maxRanks: sim.config.meta.drills.maxRanks,
        cost: sim.getDrillCost('player'),
        bonusPct: Math.round(player.drillRank * sim.config.meta.drills.damagePerRank * 100),
      },
      bastionMs: Math.max(0, sim.config.meta.bastion.untilMs - sim.timeMs),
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
        elite: unit.elite
          ? {
              locked: !sim.isUnitUnlocked('player', unit.id),
              unlockCost: unit.elite.unlockCost,
              affordable: player.gold >= unit.elite.unlockCost,
              abilityName: unit.elite.abilityName,
              abilityText: unit.elite.abilityText,
              icon: unit.elite.icon,
            }
          : null,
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

  /** Faction display names for watch mode (from the banner palettes). */
  public factionName(side: Side): string {
    const palette = this.bridge.getState().progress.cosmetics.palette;
    const id = side === 'player' ? palette : palette === 'crimson' ? 'azure' : 'crimson';
    return FACTION_PALETTES[id].name.split(' ')[0] ?? (side === 'player' ? 'Azure' : 'Crimson');
  }

  private commentate(event: SimEvent): void {
    const name = (side: Side) => this.factionName(side);
    const at = this.sim.timeMs;
    const push = (side: Side | null, text: string, ageIndex = side ? this.sim.sides[side].ageIndex : 0) =>
      this.bridge.pushFeed({ side, text, ageIndex, atMs: at });
    switch (event.type) {
      case 'age_advanced':
        push(event.side, `${name(event.side)} ascends to the ${this.sim.config.ages[event.ageIndex]!.fullName}.`, event.ageIndex);
        break;
      case 'turret_built':
        push(event.side, `${name(event.side)} mounts a ${this.sim.getTurretDef(event.turretId).name} on slot ${event.slot + 1}.`, event.ageIndex);
        break;
      case 'turret_upgraded': {
        const def = this.sim.getTurretDef(event.turretId);
        push(event.side, `${name(event.side)} upgrades its ${def.levels[event.level]!.fullLabel}.`, def.ageIndex);
        break;
      }
      case 'turret_sold':
        push(event.side, `${name(event.side)} dismantles its ${this.sim.getTurretDef(event.turretId).name}.`);
        break;
      case 'turret_slot_unlocked':
        push(event.side, `${name(event.side)} raises turret platform ${event.slot + 1}.`);
        break;
      case 'ability_cast':
        push(event.side, `${name(event.side)} calls ${ECHO_FLAVOUR[AGE_IDS[event.ageIndex]!][event.ability]}!`, event.ageIndex);
        break;
      case 'chrono_telegraph':
        push(event.side, `${name(event.side)} calls ${ECHO_FLAVOUR[AGE_IDS[event.ageIndex]!].chrono_strike}!`, event.ageIndex);
        break;
      case 'doctrine_chosen':
        push(event.side, `${name(event.side)} adopts the ${this.sim.config.doctrines[event.doctrine].name}.`);
        break;
      case 'relic_captured':
        push(event.side, `${name(event.side)} seizes the relic.`);
        break;
      case 'last_stand':
        push(event.side, `${name(event.side)}'s defenders rally for a last stand!`);
        break;
      case 'fervor':
        if (event.stacks === 1 || event.stacks % 3 === 0) {
          push(null, `Siege Fervor rises (${event.stacks}): walls crack and blades sharpen.`);
        }
        break;
      default:
        break;
    }
  }

  private spectatorSide(side: Side): SpectatorSideHud {
    const sim = this.sim;
    const counts = new Map<UnitId, number>();
    for (const unit of sim.units) {
      if (unit.alive && unit.side === side && !unit.spectral && !unit.def.hidden) {
        counts.set(unit.def.id, (counts.get(unit.def.id) ?? 0) + 1);
      }
    }
    return {
      gold: Math.floor(sim.sides[side].gold),
      income: sim.getIncomePerSecond(side),
      echo: sim.sides[side].echo,
      army: sim.getPopulation(side),
      kills: sim.sides[side].stats.kills,
      turrets: sim.bases[side].turrets.map((t) => (t ? { typeId: t.typeId, role: sim.getTurretDef(t.typeId).role, level: t.level, ageIndex: t.ageIndex } : null)),
      slotsUnlocked: sim.bases[side].slotsUnlocked,
      topUnits: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([unitId, count]) => ({ unitId, count })),
    };
  }

  private debugLog(message: string): void {
    this.bridge.pushDebugLog(`[${(this.sim.timeMs / 1000).toFixed(1)}s] ${message}`);
  }

  public getAbilityTargetHint(ability: AbilityId): boolean {
    return this.sim.config.echo.abilities[ability].requiresTarget;
  }
}
