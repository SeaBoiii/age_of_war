import { GAME_CONFIG } from '../config/resolveConfig';
import {
  ABILITY_IDS,
  type AbilityId,
  type DoctrineDefinition,
  type DoctrineId,
  type FormationId,
  type ResolvedGameConfig,
  type Side,
  type TurretDefinition,
  type TurretLevelDefinition,
  type TurretSlotPosition,
  type UnitClass,
  type UnitDefinition,
  type UnitId,
} from '../types';
import { createRng, type Rng } from './rng';
import type {
  AbilityResult,
  AttackerInfo,
  ChallengeModifiers,
  MatchOptions,
  PendingChronoStrike,
  ProjectileEffects,
  QueueResult,
  RelicState,
  SideState,
  SideStats,
  SimBase,
  SimEvent,
  SimHazard,
  SimProjectile,
  SimTurret,
  SimUnit,
  TurretResult,
  UnlockResult,
} from './simTypes';

export const TURRET_MUZZLE_LENGTH = 62;
/** Lobbing turrets fire at this fixed elevation (radians above horizontal). */
const LOB_ANGLE = 1.05;
const BEAM_PIERCE_WIDTH_PX = 34;
const MAX_TURRET_REACH_RATIO = 0.38;
const ENGAGED_WINDOW_MS = 1200;
const CHAIN_RANGE_PX = 130;
const CHAIN_DAMAGE_RATIO = 0.55;
const MAX_SHIELD_RATIO = 1.5;
/** Rank rows as multiples of the rank spacing: centre, back, front, then further back and front. */
const RANK_ROWS = [0, -1, 1, -2, 2];
/** Preferred rank order for a new unit when several have the same room: centre, front, back. */
const RANK_PREFERENCE = [0, 2, 1, 4, 3];
const BURN_TICK_MS = 250;

const FRONTLINE_CLASSES: UnitClass[] = ['light', 'heavy', 'cavalry', 'support'];
const BACKLINE_CLASSES: UnitClass[] = ['ranged', 'magic'];

export function otherSide(side: Side): Side {
  return side === 'player' ? 'ai' : 'player';
}

export function sideDirection(side: Side): 1 | -1 {
  return side === 'player' ? 1 : -1;
}

function emptyStats(): SideStats {
  return {
    unitsDeployed: 0,
    kills: 0,
    losses: 0,
    damageDealt: 0,
    fortressDamageDealt: 0,
    goldEarned: 0,
    goldSpent: 0,
    echoEarned: 0,
    abilitiesUsed: { rally: 0, aegis: 0, ancestral_echo: 0, chrono_strike: 0 },
    highestAge: 0,
    relicHeldMs: 0,
    relicCaptures: 0,
    damageByUnit: {},
    killsByUnit: {},
    deployedByUnit: {},
    ageReachedAtMs: [0],
    turretUpgrades: 0,
    turretsBuilt: 0,
    turretsSold: 0,
    turretKills: 0,
    turretDamage: 0,
    slotsUnlocked: 1,
    maxTurretsFielded: 1,
    turretTypesBuilt: [],
    bestTurretLevel: 0,
    lastStands: 0,
  };
}

/**
 * Deterministic, renderer-independent lane battle simulation.
 *
 * The Phaser scene, the benchmark runner and the unit tests all drive this
 * class. It never touches Phaser; the renderer reads public state and consumes
 * the event stream (`drainEvents`).
 */
export class MatchSim {
  public readonly config: ResolvedGameConfig;

  public readonly units: SimUnit[] = [];

  public readonly projectiles: SimProjectile[] = [];

  public readonly bases: Record<Side, SimBase>;

  public readonly sides: Record<Side, SideState>;

  public readonly relic: RelicState;

  public readonly chronoStrikes: PendingChronoStrike[] = [];

  /** Patches of burning ground (Wildfire). */
  public readonly hazards: SimHazard[] = [];

  public timeMs = 0;

  public winner: Side | null = null;

  public fervorStacks = 0;

  public firstCombatAtMs: number | null = null;

  private readonly events: SimEvent[] = [];

  private readonly rng: Rng;

  private nextUid = 1;

  private nextProjectileUid = 1;

  private nextChronoId = 1;

  private nextHazardId = 1;

  private formationTimerMs = 0;

  private readonly challenge: ChallengeModifiers | undefined;

  private readonly catchUpSides: Side[];

  public constructor(options: MatchOptions, config: ResolvedGameConfig = GAME_CONFIG) {
    this.config = config;
    this.rng = createRng(options.seed);
    this.challenge = options.challenge;
    this.catchUpSides = options.catchUpSides ?? config.meta.ageCatchUp.sides;

    const startAge = Math.max(0, Math.min(options.startAgeIndex ?? 0, config.ages.length - 1));
    const difficulty = config.difficulties[options.difficulty];
    const aiStartAge = Math.min(config.ages.length - 1, startAge + (this.challenge?.aiStartAgeBonus ?? 0));

    this.sides = {
      player: this.createSideState('player', startAge, this.challenge?.playerIncomeMult ?? 1),
      ai: this.createSideState('ai', aiStartAge, difficulty.incomeMultiplier * (this.challenge?.aiIncomeMult ?? 1)),
    };
    this.sides.player.gold += this.challenge?.playerStartGoldBonus ?? 0;
    this.sides.player.echoGainMultiplier = this.challenge?.playerEchoGainMult ?? 1;
    this.sides.ai.echoGainMultiplier = this.challenge?.aiEchoGainMult ?? 1;

    const playerHp = config.ages[startAge]!.fortressMaxHp * (this.challenge?.playerFortressHpMult ?? 1);
    const aiHp = config.ages[aiStartAge]!.fortressMaxHp;
    this.bases = {
      player: this.createBase('player', playerHp),
      ai: this.createBase('ai', aiHp),
    };

    this.relic = {
      control: 0,
      owner: null,
      contested: false,
      playerCount: 0,
      aiCount: 0,
      heldSinceMs: 0,
      nextSurgeAtMs: 0,
    };
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  public get finished(): boolean {
    return this.winner !== null;
  }

  public drainEvents(): SimEvent[] {
    if (this.events.length === 0) {
      return [];
    }
    return this.events.splice(0, this.events.length);
  }

  public getBaseX(side: Side): number {
    return side === 'player' ? this.config.meta.playerBaseX : this.config.meta.aiBaseX;
  }

  // --- Turrets ---------------------------------------------------------------

  /** Slot layout of the side's current fortress (platform positions change with each age's fortress). */
  public getTurretSlots(side: Side): TurretSlotPosition[] {
    return this.config.ages[this.sides[side].ageIndex]!.turretSlots;
  }

  /** World position of a turret pivot on the given slot. */
  public getTurretMount(side: Side, slot: number): { x: number; y: number } {
    const layout = this.getTurretSlots(side)[slot] ?? this.getTurretSlots(side)[0]!;
    return { x: this.getBaseX(side) + sideDirection(side) * layout.x, y: this.config.meta.laneY - layout.h };
  }

  public getTurret(side: Side, slot: number): SimTurret | null {
    return this.bases[side].turrets[slot] ?? null;
  }

  public getTurretDef(typeId: string): TurretDefinition {
    const def = this.config.turrets[typeId];
    if (!def) {
      throw new Error(`Unknown turret ${typeId}`);
    }
    return def;
  }

  public getTurretLevelDef(turret: SimTurret): TurretLevelDefinition {
    const levels = this.getTurretDef(turret.typeId).levels;
    return levels[Math.max(0, Math.min(turret.level, levels.length - 1))]!;
  }

  public getTurretRangeOf(side: Side, turret: SimTurret): number {
    const range = this.getTurretLevelDef(turret).range + this.doctrineSum(side, 'turretRangeBonus');
    // No turret may reach past 38% of the lane (shrinking as Siege Fervor builds): the middle belongs to the armies.
    const lane = Math.abs(this.config.meta.aiBaseX - this.config.meta.playerBaseX);
    const offset = (this.getTurretMount(side, turret.slot).x - this.getBaseX(side)) * sideDirection(side);
    const reachRatio = Math.max(0.26, MAX_TURRET_REACH_RATIO - this.fervorStacks * 0.012);
    return Math.max(120, Math.min(range, lane * reachRatio - offset));
  }

  public getTurretDpsOf(side: Side, turret: SimTurret, level = turret.level): number {
    const levels = this.getTurretDef(turret.typeId).levels;
    const def = levels[Math.max(0, Math.min(level, levels.length - 1))]!;
    return (def.damage * this.doctrineProduct(side, 'turretDamageMult') * this.fervorTurretMultiplier() * 1000) / def.attackIntervalMs;
  }

  /** Total turret damage per second a fortress can put out (used by the AI and the HUD). */
  public getTurretPower(side: Side): number {
    let total = 0;
    for (const turret of this.bases[side].turrets) {
      if (turret) {
        total += this.getTurretDpsOf(side, turret);
      }
    }
    return total;
  }

  public getTurretCount(side: Side): number {
    return this.bases[side].turrets.filter(Boolean).length;
  }

  /** How far from its own fortress a side's turrets can reach (0 with no turrets). */
  public getTurretReach(side: Side): number {
    let reach = 0;
    for (const turret of this.bases[side].turrets) {
      if (turret) {
        const offset = (this.getTurretMount(side, turret.slot).x - this.getBaseX(side)) * sideDirection(side);
        reach = Math.max(reach, offset + this.getTurretRangeOf(side, turret));
      }
    }
    return reach;
  }

  /** Turret types the side can build right now (its current age's line-up). */
  /** Turret designs a side may build: its current age's first, then every older age's (cheaper, weaker). */
  public getAvailableTurrets(side: Side): TurretDefinition[] {
    const ageIndex = this.sides[side].ageIndex;
    const designs: TurretDefinition[] = [];
    for (let index = ageIndex; index >= 0; index -= 1) {
      designs.push(...this.config.ages[index]!.turrets);
    }
    return designs;
  }

  public getSlotUnlockCost(side: Side): number | null {
    const base = this.bases[side];
    const slots = this.config.meta.turretSlots;
    if (this.challenge?.disableTurretUpgrades && side === 'player') {
      return null;
    }
    if (base.slotsUnlocked >= slots.max) {
      return null;
    }
    return slots.unlockCosts[base.slotsUnlocked - slots.initial] ?? null;
  }

  public getTurretUpgradeCostAt(side: Side, slot: number): number | null {
    if (this.challenge?.disableTurretUpgrades && side === 'player') {
      return null;
    }
    const turret = this.getTurret(side, slot);
    return turret ? this.getTurretLevelDef(turret).upgradeCost : null;
  }

  public getSellValue(side: Side, slot: number): number {
    const turret = this.getTurret(side, slot);
    return turret ? Math.floor(turret.invested * this.config.meta.turretSlots.sellRefund) : 0;
  }

  public unlockTurretSlot(side: Side): TurretResult {
    if (this.finished) {
      return 'match_over';
    }
    const base = this.bases[side];
    if (base.slotsUnlocked >= this.config.meta.turretSlots.max) {
      return 'max_slots';
    }
    const cost = this.getSlotUnlockCost(side);
    if (cost === null) {
      return 'disabled';
    }
    const state = this.sides[side];
    if (state.gold < cost) {
      return 'insufficient_gold';
    }
    state.gold -= cost;
    state.stats.goldSpent += cost;
    base.slotsUnlocked += 1;
    state.stats.slotsUnlocked = base.slotsUnlocked;
    this.emit({ type: 'turret_slot_unlocked', side, slot: base.slotsUnlocked - 1 });
    return 'ok';
  }

  public buildTurret(side: Side, slot: number, typeId: string): TurretResult {
    if (this.finished) {
      return 'match_over';
    }
    const base = this.bases[side];
    if (slot < 0 || slot >= base.slotsUnlocked) {
      return 'slot_locked';
    }
    if (base.turrets[slot]) {
      return 'slot_occupied';
    }
    const def = this.getAvailableTurrets(side).find((t) => t.id === typeId);
    if (!def) {
      return 'not_available';
    }
    const state = this.sides[side];
    if (state.gold < def.buildCost) {
      return 'insufficient_gold';
    }
    state.gold -= def.buildCost;
    state.stats.goldSpent += def.buildCost;
    state.stats.turretsBuilt += 1;
    base.turrets[slot] = this.makeTurret(side, slot, def, def.buildCost);
    if (!state.stats.turretTypesBuilt.includes(def.id)) {
      state.stats.turretTypesBuilt.push(def.id);
    }
    state.stats.maxTurretsFielded = Math.max(state.stats.maxTurretsFielded, base.turrets.filter(Boolean).length);
    this.emit({ type: 'turret_built', side, slot, turretId: def.id, ageIndex: def.ageIndex });
    return 'ok';
  }

  public upgradeTurretAt(side: Side, slot: number): TurretResult {
    if (this.finished) {
      return 'match_over';
    }
    const turret = this.getTurret(side, slot);
    if (!turret) {
      return 'slot_empty';
    }
    if (this.challenge?.disableTurretUpgrades && side === 'player') {
      return 'disabled';
    }
    const cost = this.getTurretLevelDef(turret).upgradeCost;
    if (cost === null) {
      return 'max_level';
    }
    const state = this.sides[side];
    if (state.gold < cost) {
      return 'insufficient_gold';
    }
    state.gold -= cost;
    state.stats.goldSpent += cost;
    state.stats.turretUpgrades += 1;
    turret.level += 1;
    turret.invested += cost;
    state.stats.bestTurretLevel = Math.max(state.stats.bestTurretLevel, turret.level);
    turret.cooldownMs = Math.min(turret.cooldownMs, 250);
    this.emit({ type: 'turret_upgraded', side, slot, turretId: turret.typeId, level: turret.level });
    return 'ok';
  }

  public sellTurret(side: Side, slot: number): TurretResult {
    if (this.finished) {
      return 'match_over';
    }
    const turret = this.getTurret(side, slot);
    if (!turret) {
      return 'slot_empty';
    }
    const refund = this.getSellValue(side, slot);
    const state = this.sides[side];
    state.gold += refund;
    state.stats.turretsSold += 1;
    this.bases[side].turrets[slot] = null;
    this.emit({ type: 'turret_sold', side, slot, turretId: turret.typeId, refund });
    return 'ok';
  }

  private makeTurret(side: Side, slot: number, def: TurretDefinition, invested: number): SimTurret {
    const mount = this.getTurretMount(side, slot);
    return {
      slot,
      typeId: def.id,
      ageIndex: def.ageIndex,
      level: 0,
      invested,
      cooldownMs: 500,
      targetUid: null,
      aimX: mount.x + sideDirection(side) * 200,
      aimY: mount.y + 40,
      builtAtMs: this.timeMs,
      builtIn: false,
    };
  }

  public getRoster(side: Side): UnitDefinition[] {
    return this.config.ages[this.sides[side].ageIndex]!.unitRoster.map((id) => this.config.units[id]);
  }

  /**
   * Price of the next age. Sides without catch-up (the player, by default) always pay the listed price. A catch-up
   * side (the AI) that is behind in ages gets a discount that deepens once the age's gate has been open a while, but
   * never below meta.ageCatchUp.minCostFraction of the listed price.
   */
  public getAdvanceCost(side: Side): number | null {
    const base = this.config.ages[this.sides[side].ageIndex]!.advanceCost;
    if (base === null) {
      return null;
    }
    if (!this.isAdvanceDiscounted(side)) {
      return base;
    }
    const rule = this.config.meta.ageCatchUp;
    let fraction = 1 - rule.behindDiscount;
    const gate = this.config.meta.ageGatesMs[this.sides[side].ageIndex] ?? 0;
    const open = this.timeMs - gate;
    if (open > 0) {
      fraction -= (fraction - rule.minCostFraction) * Math.min(1, open / rule.decayMs);
    }
    return Math.round(base * Math.max(rule.minCostFraction, fraction));
  }

  /** True while this side gets the catch-up discount: it has catch-up and the enemy is in a later age. */
  public isAdvanceDiscounted(side: Side): boolean {
    return this.catchUpSides.includes(side) && this.sides[otherSide(side)].ageIndex > this.sides[side].ageIndex;
  }

  /** True when x lies in the side's home zone (the third of the lane nearest its fortress). */
  public isHomeGround(side: Side, x: number): boolean {
    const lane = Math.abs(this.config.meta.aiBaseX - this.config.meta.playerBaseX);
    return Math.abs(x - this.getBaseX(side)) <= lane * this.config.meta.catchUp.homeZoneRatio;
  }

  public getIncomePerSecond(side: Side): number {
    const state = this.sides[side];
    const base = this.config.ages[state.ageIndex]!.passiveIncome * state.incomeMultiplier;
    const relicBonus = this.relic.owner === side ? this.config.relic.incomeBonusRatio : 0;
    const warEconomy = this.fervorStacks * this.config.meta.lateGame.incomeBonusPerStack;
    return base * (1 + relicBonus + warEconomy);
  }

  public getAbilityCost(side: Side, ability: AbilityId): number {
    return Math.round(this.config.echo.abilities[ability].cost * this.doctrineProduct(side, 'echoCostMult'));
  }

  public getAbilityStatus(side: Side, ability: AbilityId): { cost: number; cooldownMs: number; lockoutMs: number; ready: boolean } {
    const state = this.sides[side];
    const cost = this.getAbilityCost(side, ability);
    const cooldownMs = Math.max(0, state.abilityCooldowns[ability]);
    const lockoutMs = Math.max(0, state.abilityLockoutMs);
    return { cost, cooldownMs, lockoutMs, ready: cooldownMs <= 0 && lockoutMs <= 0 && state.echo >= cost };
  }

  /** Units counting against the population cap (summons and deployables are free). */
  public getPopulation(side: Side): number {
    let count = 0;
    for (const unit of this.units) {
      if (unit.alive && unit.side === side && !unit.spectral && !unit.def.hidden) {
        count += 1;
      }
    }
    return count;
  }

  public isAtPopulationCap(side: Side): boolean {
    return this.getPopulation(side) >= this.config.meta.populationCap;
  }

  public getFrontX(side: Side): number {
    const dir = sideDirection(side);
    let front = this.getBaseX(side) + dir * this.config.meta.spawnOffsetPx * 0.5;
    for (const unit of this.units) {
      if (!unit.alive || unit.side !== side || unit.def.isStationary) {
        continue;
      }
      if ((unit.x - front) * dir > 0) {
        front = unit.x;
      }
    }
    return front;
  }

  /** Positive when `side` controls more of the lane than its opponent. */
  public getLaneAdvantage(side: Side): number {
    const playerProgress = this.getFrontX('player') - this.getBaseX('player');
    const aiProgress = this.getBaseX('ai') - this.getFrontX('ai');
    return side === 'player' ? playerProgress - aiProgress : aiProgress - playerProgress;
  }

  /** Elite units must be unlocked before they can be recruited. */
  public isUnitUnlocked(side: Side, unitId: UnitId): boolean {
    return !this.config.units[unitId].elite || this.sides[side].unlockedElites.includes(unitId);
  }

  public unlockElite(side: Side, unitId: UnitId): UnlockResult {
    if (this.finished) {
      return 'match_over';
    }
    const state = this.sides[side];
    const def = this.config.units[unitId];
    if (!def?.elite || !this.config.ages[state.ageIndex]!.unitRoster.includes(unitId)) {
      return 'not_available';
    }
    if (state.unlockedElites.includes(unitId)) {
      return 'already_unlocked';
    }
    if (state.gold < def.elite.unlockCost) {
      return 'insufficient_gold';
    }
    state.gold -= def.elite.unlockCost;
    state.stats.goldSpent += def.elite.unlockCost;
    state.unlockedElites.push(unitId);
    this.emit({ type: 'elite_unlocked', side, unitId });
    return 'ok';
  }

  public queueUnit(side: Side, unitId: UnitId): QueueResult {
    if (this.finished) {
      return 'match_over';
    }
    const state = this.sides[side];
    const age = this.config.ages[state.ageIndex]!;
    if (!age.unitRoster.includes(unitId) || !this.isUnitUnlocked(side, unitId)) {
      return 'unit_locked';
    }
    if (state.queue.length >= this.config.meta.maxQueue) {
      return 'queue_full';
    }
    const def = this.config.units[unitId];
    if (state.gold < def.cost) {
      return 'insufficient_gold';
    }
    state.gold -= def.cost;
    state.stats.goldSpent += def.cost;
    if (state.queue.length === 0) {
      state.queueSpawnWindowMs = def.spawnMs;
      state.queueCooldownMs = Math.max(state.queueCooldownMs, def.spawnMs);
    }
    state.queue.push({ unitId, def, spawnMs: def.spawnMs });
    return 'queued';
  }

  public advanceAge(side: Side): boolean {
    if (this.finished) {
      return false;
    }
    const state = this.sides[side];
    const cost = this.getAdvanceCost(side);
    if (cost === null || state.gold < cost || this.getAdvanceGateRemainingMs(side) > 0) {
      return false;
    }
    state.gold -= cost;
    state.stats.goldSpent += cost;
    const previousMaxHp = this.config.ages[state.ageIndex]!.fortressMaxHp;
    state.ageIndex += 1;
    state.stats.highestAge = Math.max(state.stats.highestAge, state.ageIndex);
    state.stats.ageReachedAtMs[state.ageIndex] = this.timeMs;

    const base = this.bases[side];
    const hpGain = (this.config.ages[state.ageIndex]!.fortressMaxHp - previousMaxHp) * (side === 'player' ? this.challenge?.playerFortressHpMult ?? 1 : 1);
    base.maxHp += hpGain;
    base.hp = Math.min(base.maxHp, base.hp + hpGain);
    // The fortress's own turret is reforged for the new age, keeping its mark.
    for (const turret of base.turrets) {
      if (turret?.builtIn) {
        const reforged = this.config.ages[state.ageIndex]!.turrets[0]!;
        turret.typeId = reforged.id;
        turret.ageIndex = reforged.ageIndex;
        turret.cooldownMs = Math.min(turret.cooldownMs, 400);
      }
    }

    this.addEcho(side, this.config.echo.onAdvance, 'advance');
    this.emit({ type: 'age_advanced', side, ageIndex: state.ageIndex });

    if (this.config.meta.doctrineAges.includes(state.ageIndex)) {
      state.pendingDoctrine = true;
      this.emit({ type: 'doctrine_offer', side, ageIndex: state.ageIndex });
    }
    return true;
  }


  public chooseDoctrine(side: Side, doctrine: DoctrineId): boolean {
    const state = this.sides[side];
    if (!state.pendingDoctrine || !this.config.doctrines[doctrine]) {
      return false;
    }
    state.pendingDoctrine = false;
    state.doctrines.push(doctrine);
    this.emit({ type: 'doctrine_chosen', side, doctrine });
    return true;
  }

  public castAbility(side: Side, ability: AbilityId, targetX?: number): AbilityResult {
    if (this.finished) {
      return 'match_over';
    }
    const state = this.sides[side];
    const def = this.config.echo.abilities[ability];
    const cost = this.getAbilityCost(side, ability);
    if (state.abilityLockoutMs > 0) {
      return 'lockout';
    }
    if (state.abilityCooldowns[ability] > 0) {
      return 'cooldown';
    }
    if (state.echo < cost) {
      return 'insufficient_echo';
    }
    if (def.requiresTarget && targetX === undefined) {
      return 'needs_target';
    }

    const potency = this.doctrineProduct(side, 'echoPotencyMult');
    const ageIndex = state.ageIndex;
    const dir = sideDirection(side);
    const allies = this.units.filter((unit) => unit.alive && unit.side === side);
    const affected: number[] = [];
    let castX = this.getFrontX(side);

    switch (ability) {
      case 'rally': {
        const mobile = allies.filter((unit) => !unit.def.isStationary);
        if (mobile.length === 0) {
          return 'no_allies';
        }
        for (const unit of mobile) {
          if (Math.abs(unit.x - castX) <= def.radiusPx) {
            unit.rallyUntilMs = this.timeMs + def.durationMs;
            unit.rallyMoveBonus = def.moveSpeedBonus * potency;
            unit.rallyAttackBonus = def.attackSpeedBonus * potency;
            affected.push(unit.uid);
          }
        }
        break;
      }
      case 'aegis': {
        if (allies.length === 0) {
          return 'no_allies';
        }
        const sorted = [...allies].sort((a, b) => (b.x - a.x) * dir);
        const barrier = (def.barrierByAge[ageIndex] ?? def.barrierByAge[0] ?? 100) * potency;
        for (const unit of sorted.slice(0, def.targets)) {
          this.grantShield(unit, barrier, this.timeMs + def.durationMs, 'aegis');
          affected.push(unit.uid);
        }
        castX = sorted[0]!.x;
        break;
      }
      case 'ancestral_echo': {
        const summon = def.summonsByAge[ageIndex] ?? def.summonsByAge[0]!;
        const summonDef = this.config.units[summon.unit];
        const baseX = this.getBaseX(side);
        const gateX = baseX + dir * this.config.meta.spawnOffsetPx;
        const enemyTurretEdge = this.getBaseX(otherSide(side)) - dir * (this.getTurretReach(otherSide(side)) + 40);
        let spawnX = allies.length > 0 ? this.getFrontX(side) - dir * 36 : gateX;
        // Never drop summons directly inside the enemy turret's reach.
        if ((spawnX - enemyTurretEdge) * dir > 0) {
          spawnX = enemyTurretEdge;
        }
        if ((spawnX - gateX) * dir < 0) {
          spawnX = gateX;
        }
        for (let index = 0; index < summon.count; index += 1) {
          const unit = this.spawnUnit(side, summonDef, spawnX - dir * index * 30, 'echo', {
            statScale: summon.statScale * potency,
            lifetimeMs: summon.lifetimeMs,
          });
          affected.push(unit.uid);
        }
        castX = spawnX;
        break;
      }
      case 'chrono_strike': {
        const minX = this.config.meta.playerBaseX + 140;
        const maxX = this.config.meta.aiBaseX - 140;
        const x = Math.max(minX, Math.min(maxX, targetX ?? castX));
        const damage = (def.damageByAge[ageIndex] ?? def.damageByAge[0] ?? 100) * potency;
        const strike: PendingChronoStrike = {
          id: this.nextChronoId++,
          side,
          x,
          triggerAtMs: this.timeMs + def.delayMs,
          radius: def.radiusPx,
          damage,
          ageIndex,
        };
        this.chronoStrikes.push(strike);
        this.emit({ type: 'chrono_telegraph', side, id: strike.id, x, radius: def.radiusPx, delayMs: def.delayMs, ageIndex });
        castX = x;
        break;
      }
      default:
        return 'needs_target';
    }

    state.echo -= cost;
    state.abilityCooldowns[ability] = def.cooldownMs;
    state.abilityLockoutMs = this.config.echo.globalLockoutMs;
    state.stats.abilitiesUsed[ability] += 1;
    this.emit({ type: 'ability_cast', side, ability, x: castX, ageIndex, uids: affected });
    return 'ok';
  }

  /** Advance the simulation by one fixed step. */
  public step(deltaMs: number): void {
    if (this.finished) {
      return;
    }
    this.timeMs += deltaMs;

    this.updateEconomy(deltaMs);
    this.updateFervor();
    this.processQueues(deltaMs);

    for (const unit of this.units) {
      unit.prevX = unit.x;
      unit.prevY = unit.y;
    }

    for (const unit of this.units) {
      if (unit.alive) {
        this.updateUnit(unit, deltaMs);
      }
    }

    this.updateHazards();
    this.updateFormations(deltaMs);
    this.updateProjectiles(deltaMs);
    this.updateTurrets('player', deltaMs);
    this.updateTurrets('ai', deltaMs);
    this.updateChronoStrikes();
    this.updateRelic(deltaMs);
    this.updateEngagementEcho(deltaMs);

    for (const unit of this.units) {
      unit.vx = deltaMs > 0 ? ((unit.x - unit.prevX) * 1000) / deltaMs : 0;
    }

    this.cleanup();
    this.checkVictory();
  }

  // ---------------------------------------------------------------------------
  // Setup helpers
  // ---------------------------------------------------------------------------

  private createSideState(side: Side, ageIndex: number, incomeMultiplier: number): SideState {
    const stats = emptyStats();
    stats.highestAge = ageIndex;
    for (let index = 0; index <= ageIndex; index += 1) {
      stats.ageReachedAtMs[index] = 0;
    }
    return {
      side,
      ageIndex,
      gold: this.config.meta.startGold * (1 + ageIndex * 1.6),
      echo: this.config.echo.start,
      queue: [],
      queueCooldownMs: 0,
      queueSpawnWindowMs: 1,
      abilityCooldowns: { rally: 0, aegis: 0, ancestral_echo: 0, chrono_strike: 0 },
      abilityLockoutMs: 0,
      doctrines: [],
      pendingDoctrine: false,
      lastStandCooldownMs: 0,
      incomeMultiplier,
      echoGainMultiplier: 1,
      drillRank: 0,
      unlockedElites: [],
      stats,
    };
  }

  private createBase(side: Side, maxHp: number): SimBase {
    const slots = this.config.meta.turretSlots;
    const base: SimBase = {
      side,
      x: this.getBaseX(side),
      hp: maxHp,
      maxHp,
      turrets: Array.from({ length: slots.max }, () => null),
      slotsUnlocked: slots.initial,
      lastDamagedAtMs: -10000,
    };
    // Every fortress starts with its age's marksman turret, free, on the first slot.
    const starter = this.config.ages[this.sides[side].ageIndex]!.turrets[0]!;
    base.turrets[0] = this.makeTurret(side, 0, starter, 0);
    base.turrets[0].cooldownMs = 600;
    base.turrets[0].builtIn = true;
    return base;
  }

  private doctrineList(side: Side): DoctrineDefinition[] {
    return this.sides[side].doctrines.map((id) => this.config.doctrines[id]);
  }

  private doctrineProduct(
    side: Side,
    key: 'frontlineHpMult' | 'backlineDamageMult' | 'echoCostMult' | 'echoPotencyMult' | 'echoGainMult' | 'turretDamageMult' | 'fortressDamageMult' | 'siegeDamageMult' | 'allHpMult',
  ): number {
    let value = 1;
    for (const doctrine of this.doctrineList(side)) {
      value *= doctrine[key];
    }
    return value;
  }

  private doctrineSum(side: Side, key: 'turretRangeBonus'): number {
    let value = 0;
    for (const doctrine of this.doctrineList(side)) {
      value += doctrine[key];
    }
    return value;
  }

  private emit(event: SimEvent): void {
    this.events.push(event);
  }

  // ---------------------------------------------------------------------------
  // Economy, queue and match-wide systems
  // ---------------------------------------------------------------------------

  private updateEconomy(deltaMs: number): void {
    const dtSec = deltaMs / 1000;
    for (const side of ['player', 'ai'] as const) {
      const state = this.sides[side];
      const income = this.getIncomePerSecond(side) * dtSec;
      state.gold += income;
      state.stats.goldEarned += income;
      state.abilityLockoutMs = Math.max(0, state.abilityLockoutMs - deltaMs);
      for (const ability of ABILITY_IDS) {
        state.abilityCooldowns[ability] = Math.max(0, state.abilityCooldowns[ability] - deltaMs);
      }
      state.lastStandCooldownMs = Math.max(0, state.lastStandCooldownMs - deltaMs);
      if (this.relic.owner === side) {
        state.stats.relicHeldMs += deltaMs;
      }
    }
  }

  /** Siege Fervor wears turrets down so late-game stalemates always break. */
  /** Price of the next Veteran Drills rank, or null at the maximum rank. */
  public getDrillCost(side: Side): number | null {
    const drills = this.config.meta.drills;
    const rank = this.sides[side].drillRank;
    // Drills are the endgame's gold sink: they open once a side reaches the final age.
    if (rank >= drills.maxRanks || this.sides[side].ageIndex < this.config.ages.length - 1) {
      return null;
    }
    return Math.round((drills.baseCost * Math.pow(drills.costGrowth, rank)) / 10) * 10;
  }

  /** Buy the next Veteran Drills rank: every warrior (fielded and future) hits harder; new recruits are tougher. */
  public buyDrill(side: Side): boolean {
    if (this.finished) {
      return false;
    }
    const cost = this.getDrillCost(side);
    const state = this.sides[side];
    if (cost === null || state.gold < cost) {
      return false;
    }
    state.gold -= cost;
    state.stats.goldSpent += cost;
    state.drillRank += 1;
    this.emit({ type: 'drill_upgraded', side, rank: state.drillRank });
    return true;
  }

  /** Ages open on a shared timetable: how long until this side may enter its next age (0 = open). */
  public getAdvanceGateRemainingMs(side: Side): number {
    const next = this.sides[side].ageIndex + 1;
    const gate = this.config.meta.ageGatesMs[next - 1] ?? 0;
    return Math.max(0, gate - this.timeMs);
  }

  /** True while the Bastion of Ages still protects fortresses from falling. */
  public isBastionActive(): boolean {
    return this.timeMs < this.config.meta.bastion.untilMs;
  }

  /** Ward of Ages: siege damage ramps from a fraction to full strength over the early war. */
  public ageWardMultiplier(): number {
    const ward = this.config.meta.ageWard;
    const t = Math.min(1, this.timeMs / ward.fullAtMs);
    return ward.startMultiplier + (1 - ward.startMultiplier) * t;
  }

  public fervorTurretMultiplier(): number {
    return Math.max(0.3, 1 - this.fervorStacks * this.config.meta.lateGame.turretDamagePenaltyPerStack);
  }

  /** Siege Fervor sharpens every blade: armies that cannot out-sustain each other must trade. */
  public fervorUnitDamageMultiplier(): number {
    return 1 + this.fervorStacks * this.config.meta.lateGame.unitDamageBonusPerStack;
  }

  /** Siege Fervor erodes shields, barriers and regeneration so a healer wall cannot hold forever. */
  public fervorSustainMultiplier(): number {
    return Math.max(0.2, 1 - this.fervorStacks * this.config.meta.lateGame.sustainPenaltyPerStack);
  }

  private updateFervor(): void {
    const late = this.config.meta.lateGame;
    if (this.timeMs < late.startMs) {
      return;
    }
    const stacks = Math.min(late.maxStacks, Math.floor((this.timeMs - late.startMs) / late.stackEveryMs) + 1);
    if (stacks !== this.fervorStacks) {
      this.fervorStacks = stacks;
      this.emit({ type: 'fervor', stacks });
    }
  }

  private processQueues(deltaMs: number): void {
    for (const side of ['player', 'ai'] as const) {
      const state = this.sides[side];
      state.queueCooldownMs = Math.max(0, state.queueCooldownMs - deltaMs);
      if (state.queue.length > 0 && state.queueCooldownMs <= 0 && !this.isAtPopulationCap(side)) {
        const entry = state.queue.shift()!;
        const gateX = this.getBaseX(side) + sideDirection(side) * this.config.meta.spawnOffsetPx;
        this.spawnUnit(side, entry.def, gateX, 'queue');
        const next = state.queue[0];
        if (next) {
          state.queueCooldownMs = next.spawnMs;
          state.queueSpawnWindowMs = next.spawnMs;
        }
      }
    }
  }

  private addEcho(side: Side, amount: number, reason: 'kill' | 'advance' | 'relic' | 'defense' | 'combat'): void {
    if (amount <= 0) {
      return;
    }
    const state = this.sides[side];
    const gain = amount * this.doctrineProduct(side, 'echoGainMult') * state.echoGainMultiplier;
    const before = state.echo;
    state.echo = Math.min(this.config.echo.max, state.echo + gain);
    const actual = state.echo - before;
    state.stats.echoEarned += actual;
    if (actual > 0.5 && reason !== 'combat' && reason !== 'relic') {
      this.emit({ type: 'echo_gain', side, amount: actual, reason });
    }
  }

  private updateEngagementEcho(deltaMs: number): void {
    const echo = this.config.echo;
    for (const side of ['player', 'ai'] as const) {
      let engaged = 0;
      for (const unit of this.units) {
        if (unit.alive && unit.side === side && this.timeMs - unit.lastAttackAtMs <= ENGAGED_WINDOW_MS) {
          engaged += 1;
        }
      }
      if (engaged > 0) {
        const rate = Math.min(echo.maxEngagedPerSec, engaged * echo.perEngagedUnitPerSec);
        this.addEcho(side, (rate * deltaMs) / 1000, 'combat');
        if (this.firstCombatAtMs === null) {
          this.firstCombatAtMs = this.timeMs;
        }
      }
    }
  }

  private updateRelic(deltaMs: number): void {
    const relicDef = this.config.relic;
    const relic = this.relic;
    if (this.challenge?.disableRelic) {
      return;
    }
    let playerCount = 0;
    let aiCount = 0;
    for (const unit of this.units) {
      if (!unit.alive || Math.abs(unit.x - relicDef.x) > relicDef.radiusPx) {
        continue;
      }
      if (unit.side === 'player') {
        playerCount += 1;
      } else {
        aiCount += 1;
      }
    }
    relic.playerCount = playerCount;
    relic.aiCount = aiCount;
    relic.contested = playerCount > 0 && aiCount > 0;

    const dtSec = deltaMs / 1000;
    if (!relic.contested && (playerCount > 0 || aiCount > 0)) {
      const count = Math.max(playerCount, aiCount);
      const rate = Math.min(relicDef.maxRatePerSec, relicDef.captureRatePerSec * (1 + relicDef.extraUnitRateBonus * (count - 1)));
      const direction = playerCount > 0 ? 1 : -1;
      const before = relic.control;
      relic.control = Math.max(-1, Math.min(1, relic.control + direction * rate * dtSec));

      if (relic.owner && Math.sign(relic.control) !== sideDirection(relic.owner) && Math.sign(before) === sideDirection(relic.owner)) {
        const lost = relic.owner;
        relic.owner = null;
        this.emit({ type: 'relic_lost', side: lost });
      }
      if (relic.owner === null && Math.abs(relic.control) >= 1) {
        relic.owner = relic.control > 0 ? 'player' : 'ai';
        relic.heldSinceMs = this.timeMs;
        relic.nextSurgeAtMs = this.timeMs + relicDef.surgeEveryMs;
        this.sides[relic.owner].stats.relicCaptures += 1;
        this.emit({ type: 'relic_captured', side: relic.owner });
      }
    }

    if (relic.owner) {
      this.addEcho(relic.owner, relicDef.echoPerSec * dtSec, 'relic');
      if (this.timeMs >= relic.nextSurgeAtMs) {
        relic.nextSurgeAtMs = this.timeMs + relicDef.surgeEveryMs;
        for (const unit of this.units) {
          if (unit.alive && unit.side === relic.owner) {
            this.grantShield(unit, unit.maxHp * relicDef.surgeShieldRatio, this.timeMs + 10000, 'relic');
          }
        }
        this.emit({ type: 'relic_surge', side: relic.owner });
      }
    }
  }

  private updateChronoStrikes(): void {
    for (let index = this.chronoStrikes.length - 1; index >= 0; index -= 1) {
      const strike = this.chronoStrikes[index]!;
      if (this.timeMs < strike.triggerAtMs) {
        continue;
      }
      this.chronoStrikes.splice(index, 1);
      const def = this.config.echo.abilities.chrono_strike;
      const attacker: AttackerInfo = {
        side: strike.side,
        uid: null,
        unitId: 'ability',
        unitClass: 'ability',
        ageIndex: strike.ageIndex,
        tags: [],
      };
      let hits = 0;
      for (const unit of this.units) {
        if (!unit.alive || unit.side === strike.side || Math.abs(unit.x - strike.x) > strike.radius + unit.def.bodyWidth * 0.4) {
          continue;
        }
        hits += 1;
        this.damageUnit(attacker, unit, strike.damage);
        if (unit.alive && def.slow && !unit.def.abilities.debuffImmune) {
          unit.slowUntilMs = Math.max(unit.slowUntilMs, this.timeMs + def.slow.durationMs);
          unit.slowMoveMult = Math.min(unit.slowMoveMult, def.slow.multiplier);
          unit.slowAttackMult = Math.min(unit.slowAttackMult, def.slow.multiplier);
        }
      }
      this.emit({ type: 'chrono_impact', side: strike.side, id: strike.id, x: strike.x, radius: strike.radius, ageIndex: strike.ageIndex, hits });
    }
  }

  // ---------------------------------------------------------------------------
  // Units
  // ---------------------------------------------------------------------------

  private spawnUnit(
    side: Side,
    def: UnitDefinition,
    x: number,
    reason: 'queue' | 'echo' | 'garrison' | 'deploy',
    options: { statScale?: number; lifetimeMs?: number } = {},
  ): SimUnit {
    const statScale = options.statScale ?? 1;
    let hpMult = statScale * this.doctrineProduct(side, 'allHpMult');
    if (FRONTLINE_CLASSES.includes(def.unitClass)) {
      hpMult *= this.doctrineProduct(side, 'frontlineHpMult');
    }
    hpMult *= 1 + this.sides[side].drillRank * this.config.meta.drills.hpPerRank;
    const maxHp = Math.max(1, Math.round(def.maxHp * hpMult));
    const rank = def.isFlying ? -1 : this.pickSpawnRank(side, def, x);
    const laneOffset = def.isFlying ? 0 : this.rankOffset(rank, this.nextUid);
    const y = this.config.meta.laneY + laneOffset - (def.isFlying ? this.config.meta.flyingHeightPx : 0);
    const spectral = reason === 'echo' || reason === 'garrison';
    const unit: SimUnit = {
      uid: this.nextUid++,
      side,
      def,
      alive: true,
      x,
      y,
      prevX: x,
      prevY: y,
      vx: 0,
      laneOffset,
      rank,
      rankCooldownMs: 0,
      formation: null,
      formationTier: 0,
      formationLead: false,
      burnUntilMs: 0,
      burnDps: 0,
      burnTickMs: 0,
      burnAttacker: null,
      ownerUid: null,
      deployTimerMs: 0,
      hp: maxHp,
      maxHp,
      damageMult: statScale,
      shield: 0,
      shieldExpiresAtMs: 0,
      lastBarrierAtMs: -1e9,
      spectral,
      spectralKind: reason === 'echo' ? 'echo' : reason === 'garrison' ? 'garrison' : null,
      expiresAtMs: options.lifetimeMs !== undefined ? this.timeMs + options.lifetimeMs : null,
      facing: sideDirection(side),
      state: 'advancing',
      attackCooldownMs: 180 + this.rng() * 160,
      windupRemainingMs: 0,
      pendingTargetUid: null,
      pendingTargetBase: false,
      attackCount: 0,
      lastAttackAtMs: -10000,
      lastDamagedAtMs: -10000,
      spawnedAtMs: this.timeMs,
      spawnX: x,
      abilityTimerMs: def.abilities.barrierPulse?.everyMs ?? def.abilities.phaseStep?.everyMs ?? 0,
      deployed: false,
      hexUntilMs: 0,
      hexAttackMult: 1,
      hexMoveMult: 1,
      hexDamageTakenMult: 1,
      slowUntilMs: 0,
      slowMoveMult: 1,
      slowAttackMult: 1,
      rallyUntilMs: 0,
      rallyMoveBonus: 0,
      rallyAttackBonus: 0,
      invulnerableUntilMs: 0,
      chargedAttack: false,
      damageDealt: 0,
    };
    this.units.push(unit);

    const stats = this.sides[side].stats;
    if (reason === 'queue') {
      stats.unitsDeployed += 1;
      stats.deployedByUnit[def.id] = (stats.deployedByUnit[def.id] ?? 0) + 1;
    }
    this.emit({ type: 'unit_spawned', uid: unit.uid, side, unitId: def.id, spectral, reason });
    return unit;
  }

  private moveMultiplier(unit: SimUnit): number {
    let mult = 1;
    if (unit.hexUntilMs > this.timeMs) {
      mult *= unit.hexMoveMult;
    }
    if (unit.slowUntilMs > this.timeMs) {
      mult *= unit.slowMoveMult;
    }
    if (unit.rallyUntilMs > this.timeMs) {
      mult *= 1 + unit.rallyMoveBonus;
    }
    if (unit.formation === 'spearhead') {
      mult *= this.formationBonus(this.config.meta.formations.spearhead.moveSpeed, unit.formationTier);
    }
    return mult;
  }

  private attackSpeedMultiplier(unit: SimUnit): number {
    let mult = 1;
    if (unit.hexUntilMs > this.timeMs) {
      mult *= unit.hexAttackMult;
    }
    if (unit.slowUntilMs > this.timeMs) {
      mult *= unit.slowAttackMult;
    }
    if (unit.rallyUntilMs > this.timeMs) {
      mult *= 1 + unit.rallyAttackBonus;
    }
    if (unit.formation === 'volley_line' && unit.def.isRanged) {
      mult *= this.formationBonus(this.config.meta.formations.volleyLine.attackSpeed, unit.formationTier);
    }
    return mult;
  }

  private updateStatuses(unit: SimUnit): void {
    if (unit.hexUntilMs <= this.timeMs) {
      unit.hexAttackMult = 1;
      unit.hexMoveMult = 1;
      unit.hexDamageTakenMult = 1;
    }
    if (unit.slowUntilMs <= this.timeMs) {
      unit.slowMoveMult = 1;
      unit.slowAttackMult = 1;
    }
    if (unit.shield > 0 && unit.shieldExpiresAtMs <= this.timeMs) {
      unit.shield = 0;
    }
  }

  private updateUnit(unit: SimUnit, deltaMs: number): void {
    const def = unit.def;
    if (unit.expiresAtMs !== null && this.timeMs >= unit.expiresAtMs) {
      unit.alive = false;
      this.emit({ type: 'unit_expired', uid: unit.uid, side: unit.side, x: unit.x, y: unit.y });
      return;
    }

    this.updateStatuses(unit);
    this.updateRank(unit, deltaMs);
    this.updateBurn(unit, deltaMs);
    if (!unit.alive) {
      return;
    }

    if (def.abilities.regen && this.timeMs - unit.lastDamagedAtMs >= def.abilities.regen.afterMs && unit.hp < unit.maxHp) {
      unit.hp = Math.min(unit.maxHp, unit.hp + unit.maxHp * def.abilities.regen.percentPerSec * this.fervorSustainMultiplier() * (deltaMs / 1000));
    }

    this.updateUnitAbilities(unit, deltaMs);
    if (!unit.alive) {
      return;
    }

    const speedMult = this.attackSpeedMultiplier(unit);

    if (unit.state === 'windup') {
      unit.windupRemainingMs -= deltaMs * speedMult;
      if (unit.windupRemainingMs <= 0) {
        this.resolveAttack(unit);
        unit.state = 'recover';
      }
      return;
    }

    unit.attackCooldownMs = Math.max(0, unit.attackCooldownMs - deltaMs * speedMult);

    const target = this.findTarget(unit);
    const baseInRange = !target && this.isEnemyBaseInRange(unit);

    if (target || baseInRange) {
      if (target) {
        unit.facing = target.x >= unit.x ? 1 : -1;
      } else {
        unit.facing = sideDirection(unit.side);
      }
      if (unit.attackCooldownMs <= 0) {
        this.beginAttack(unit, target, speedMult);
        return;
      }
      unit.state = 'holding';
      // Ranged units keep pressing forward while their target is far inside their reach,
      // so a ranged front line cannot freeze the lane by camping at maximum range.
      if (target && def.isRanged && !def.isStationary && this.targetDistance(unit, target) > def.attackRange * 0.7) {
        if (this.advance(unit, deltaMs * 0.4)) {
          unit.state = 'advancing';
        }
      }
      return;
    }

    unit.facing = sideDirection(unit.side);
    if (def.isStationary) {
      unit.state = 'holding';
      return;
    }
    const moved = this.advance(unit, deltaMs * this.cohesionPace(unit));
    unit.state = moved ? 'advancing' : 'holding';
  }

  /**
   * Marching cohesion: a unit eases off while the next ally behind it is falling out of the group, so a column
   * closes up on the march and can lock into a formation before it meets the enemy.
   */
  private cohesionPace(unit: SimUnit): number {
    if (unit.def.isFlying) {
      return 1;
    }
    const link = this.config.meta.formations.linkPx;
    const dir = sideDirection(unit.side);
    let nearestBehind = Infinity;
    for (const other of this.units) {
      if (other === unit || !other.alive || other.side !== unit.side || other.def.isFlying || other.def.isStationary) {
        continue;
      }
      const behind = (unit.x - other.x) * dir;
      if (behind >= 0 && behind < nearestBehind) {
        nearestBehind = behind;
      }
    }
    return nearestBehind > link * 0.8 && nearestBehind < link * 3 ? 0.55 : 1;
  }

  private updateUnitAbilities(unit: SimUnit, deltaMs: number): void {
    const abilities = unit.def.abilities;
    const dir = sideDirection(unit.side);

    if (abilities.barrierPulse) {
      unit.abilityTimerMs -= deltaMs;
      if (unit.abilityTimerMs <= 0) {
        unit.abilityTimerMs = abilities.barrierPulse.everyMs;
        let best: SimUnit | null = null;
        let bestMissing = 0;
        for (const ally of this.units) {
          if (!ally.alive || ally.side !== unit.side || Math.abs(ally.x - unit.x) > abilities.barrierPulse.radius) {
            continue;
          }
          if (ally.shield >= abilities.barrierPulse.maxShield * unit.damageMult) {
            continue;
          }
          // One barrier per pulse interval per ally, however many supports stand nearby.
          if (this.timeMs - ally.lastBarrierAtMs < abilities.barrierPulse.everyMs * 0.9) {
            continue;
          }
          const missing = ally.maxHp - ally.hp + (ally.uid === unit.uid ? 0 : 20);
          if (best === null || missing > bestMissing) {
            best = ally;
            bestMissing = missing;
          }
        }
        if (best) {
          const amount = abilities.barrierPulse.amount * unit.damageMult * this.fervorSustainMultiplier();
          best.shield = Math.min(abilities.barrierPulse.maxShield * unit.damageMult, best.shield + amount);
          best.shieldExpiresAtMs = Math.max(best.shieldExpiresAtMs, this.timeMs + 9000);
          best.lastBarrierAtMs = this.timeMs;
          this.emit({ type: 'unit_shielded', uid: best.uid, side: best.side, amount, source: 'barrier' });
        }
      }
    }

    if (abilities.phaseStep) {
      unit.abilityTimerMs -= deltaMs;
      if (unit.abilityTimerMs <= 0 && unit.state !== 'windup') {
        let target: SimUnit | null = null;
        const wounded = abilities.phaseStep.target === 'wounded';
        for (const enemy of this.units) {
          if (!enemy.alive || enemy.side === unit.side || enemy.def.isFlying) {
            continue;
          }
          const ahead = (enemy.x - unit.x) * dir;
          if (ahead < (wounded ? 70 : 90) || ahead > abilities.phaseStep.searchRangePx) {
            continue;
          }
          if (wounded) {
            // Shadowstep: the most wounded enemy in reach (it must actually be hurt).
            if (enemy.hp / enemy.maxHp < 0.85 && (target === null || enemy.hp / enemy.maxHp < target.hp / target.maxHp)) {
              target = enemy;
            }
            continue;
          }
          const isBackline = BACKLINE_CLASSES.includes(enemy.def.unitClass) || enemy.def.unitClass === 'siege';
          if (!isBackline) {
            continue;
          }
          if (target === null || (enemy.x - unit.x) * dir < (target.x - unit.x) * dir) {
            target = enemy;
          }
        }
        if (target) {
          const fromX = unit.x;
          const landing = target.x - dir * (target.def.bodyWidth * 0.5 + unit.def.bodyWidth * 0.5 + 4);
          const enemyBaseLimit = this.getBaseX(otherSide(unit.side)) - dir * this.config.meta.baseTouchRangePx;
          unit.x = dir > 0 ? Math.min(landing, enemyBaseLimit) : Math.max(landing, enemyBaseLimit);
          unit.prevX = unit.x;
          unit.invulnerableUntilMs = this.timeMs + abilities.phaseStep.invulnerableMs;
          unit.abilityTimerMs = abilities.phaseStep.everyMs;
          unit.attackCooldownMs = Math.min(unit.attackCooldownMs, 120);
          this.emit({ type: 'unit_blink', uid: unit.uid, side: unit.side, fromX, toX: unit.x, y: unit.y });
        } else {
          unit.abilityTimerMs = 400;
        }
      }
    }

    if (abilities.deploy) {
      const deploy = abilities.deploy;
      unit.deployTimerMs = Math.max(0, unit.deployTimerMs - deltaMs);
      let place = false;
      if (!unit.deployed) {
        place = Math.abs(unit.x - unit.spawnX) >= deploy.afterDistancePx;
      } else if (deploy.count > 1 && unit.deployTimerMs <= 0) {
        // Twin Totems: keep `count` totems standing, replacing a fallen one after a short delay.
        let standing = 0;
        for (const other of this.units) {
          if (other.alive && other.ownerUid === unit.uid) {
            standing += 1;
          }
        }
        place = standing < deploy.count;
      }
      if (place) {
        unit.deployed = true;
        unit.deployTimerMs = deploy.redeployMs;
        const totemDef = this.config.units[deploy.unit];
        let spot = unit.x - dir * 26;
        for (const other of this.units) {
          if (other.alive && other.ownerUid === unit.uid && Math.abs(other.x - spot) < 40) {
            spot -= dir * 46;
          }
        }
        const totem = this.spawnUnit(unit.side, totemDef, spot, 'deploy', {
          statScale: unit.damageMult,
          lifetimeMs: deploy.lifetimeMs,
        });
        totem.ownerUid = unit.uid;
        this.emit({ type: 'totem_deployed', uid: totem.uid, side: unit.side, x: totem.x });
      }
    }
  }

  private targetDistance(unit: SimUnit, enemy: SimUnit): number {
    return Math.abs(enemy.x - unit.x) - enemy.def.bodyWidth * 0.5;
  }

  private findTarget(unit: SimUnit): SimUnit | null {
    const dir = sideDirection(unit.side);
    const range = unit.def.attackRange;
    let best: SimUnit | null = null;
    let bestScore = Infinity;
    for (const enemy of this.units) {
      if (!enemy.alive || enemy.side === unit.side) {
        continue;
      }
      const distance = this.targetDistance(unit, enemy);
      if (distance > range) {
        continue;
      }
      // Prefer targets ahead; enemies behind (blinked divers) are still valid but deprioritised.
      const behind = (enemy.x - unit.x) * dir < -8;
      const score = distance + (behind ? 60 : 0);
      if (score < bestScore) {
        best = enemy;
        bestScore = score;
      }
    }
    return best;
  }

  private fortressFrontX(side: Side): number {
    return this.getBaseX(side) + sideDirection(side) * this.config.meta.baseTouchRangePx;
  }

  private isEnemyBaseInRange(unit: SimUnit): boolean {
    const enemySide = otherSide(unit.side);
    const front = this.fortressFrontX(enemySide);
    return (front - unit.x) * sideDirection(unit.side) <= unit.def.attackRange + 2;
  }

  private beginAttack(unit: SimUnit, target: SimUnit | null, speedMult: number): void {
    unit.state = 'windup';
    unit.windupRemainingMs = unit.def.windupMs;
    unit.pendingTargetUid = target ? target.uid : null;
    unit.pendingTargetBase = target === null;
    unit.chargedAttack =
      unit.def.abilities.charge !== undefined && this.timeMs - unit.lastAttackAtMs >= unit.def.abilities.charge.idleMs;
    unit.lastAttackAtMs = this.timeMs;
    const enemySide = otherSide(unit.side);
    const targetX = target ? target.x : this.fortressFrontX(enemySide);
    const targetY = target ? target.y : this.config.meta.laneY - 70;
    // Total attack cycle (windup + cooldown) equals the configured attack interval.
    unit.attackCooldownMs = Math.max(60, unit.def.attackIntervalMs - unit.def.windupMs);
    this.emit({
      type: 'unit_attack',
      uid: unit.uid,
      side: unit.side,
      windupMs: unit.def.windupMs / Math.max(0.2, speedMult),
      targetX,
      targetY,
      atBase: target === null,
    });
    if (this.firstCombatAtMs === null && target !== null) {
      this.firstCombatAtMs = this.timeMs;
    }
  }

  private attackerInfo(unit: SimUnit): AttackerInfo {
    return {
      side: unit.side,
      uid: unit.uid,
      unitId: unit.def.id,
      unitClass: unit.def.unitClass,
      ageIndex: unit.def.ageIndex,
      tags: unit.def.tags,
    };
  }

  private unitBaseDamage(unit: SimUnit): number {
    let damage = unit.def.damage * unit.damageMult;
    const abilities = unit.def.abilities;
    if (abilities.procEveryN && (unit.attackCount + 1) % abilities.procEveryN.n === 0) {
      damage *= abilities.procEveryN.damageMultiplier;
    }
    if (BACKLINE_CLASSES.includes(unit.def.unitClass)) {
      damage *= this.doctrineProduct(unit.side, 'backlineDamageMult');
    }
    if (unit.def.unitClass === 'siege') {
      damage *= this.doctrineProduct(unit.side, 'siegeDamageMult');
    }
    if (unit.formation === 'spearhead') {
      damage *= this.formationBonus(this.config.meta.formations.spearhead.damage, unit.formationTier);
    }
    return damage;
  }

  private resolveAttack(unit: SimUnit): void {
    const def = unit.def;
    const enemySide = otherSide(unit.side);
    const target = unit.pendingTargetUid !== null ? this.units.find((u) => u.uid === unit.pendingTargetUid && u.alive) ?? null : null;
    let damage = this.unitBaseDamage(unit);
    const attacker = this.attackerInfo(unit);
    const charged = unit.chargedAttack;
    unit.chargedAttack = false;
    unit.attackCount += 1;

    if (def.projectile) {
      const enemyFront = this.fortressFrontX(enemySide);
      if (target) {
        this.spawnProjectileAt(unit, target.x, target.y, target, false, damage);
      } else if (unit.pendingTargetBase) {
        this.spawnProjectileAt(unit, enemyFront, this.config.meta.laneY - 90, null, true, damage);
      } else {
        // Original target died during windup: fire at the nearest valid enemy, if any.
        const fallback = this.findTarget(unit);
        if (fallback) {
          this.spawnProjectileAt(unit, fallback.x, fallback.y, fallback, false, damage);
        }
      }
      this.emit({
        type: 'unit_strike',
        uid: unit.uid,
        side: unit.side,
        targetX: target?.x ?? enemyFront,
        targetY: target?.y ?? this.config.meta.laneY - 80,
        hit: true,
        cleave: false,
      });
      return;
    }

    // Melee.
    if (charged && def.abilities.charge) {
      damage *= def.abilities.charge.damageMultiplier;
    }
    const cleave = def.abilities.cleave && unit.attackCount % def.abilities.cleave.everyNth === 0 ? def.abilities.cleave : null;

    if (target && this.targetDistance(unit, target) <= def.attackRange + 26) {
      this.damageUnit(attacker, target, damage, { lifestealFrom: unit });
      if (charged && def.abilities.charge && target.alive) {
        this.knockback(target, def.abilities.charge.knockbackPx, unit.side);
      }
      if (cleave) {
        const root = def.abilities.rootOnCleave;
        if (root) {
          this.rootUnit(target, root.durationMs);
        }
        for (const other of this.units) {
          if (other === target || !other.alive || other.side === unit.side) {
            continue;
          }
          if (Math.abs(other.x - target.x) <= cleave.radius) {
            this.damageUnit(attacker, other, damage * cleave.damageRatio, { lifestealFrom: unit });
            if (root) {
              this.rootUnit(other, root.durationMs);
            }
          }
        }
      }
      this.emit({ type: 'unit_strike', uid: unit.uid, side: unit.side, targetX: target.x, targetY: target.y, hit: true, cleave: cleave !== null });
    } else if (unit.pendingTargetBase && this.isEnemyBaseInRange(unit)) {
      this.damageFortress(attacker, enemySide, damage);
      this.emit({
        type: 'unit_strike',
        uid: unit.uid,
        side: unit.side,
        targetX: this.fortressFrontX(enemySide),
        targetY: this.config.meta.laneY - 60,
        hit: true,
        cleave: false,
      });
    } else {
      this.emit({ type: 'unit_strike', uid: unit.uid, side: unit.side, targetX: unit.x + unit.facing * 40, targetY: unit.y, hit: false, cleave: false });
      unit.attackCooldownMs = Math.min(unit.attackCooldownMs, 200);
    }
  }

  private advance(unit: SimUnit, deltaMs: number): boolean {
    const dir = sideDirection(unit.side);
    const step = unit.def.moveSpeed * this.moveMultiplier(unit) * (deltaMs / 1000);
    let limit = this.getBaseX(otherSide(unit.side)) - dir * (this.config.meta.baseTouchRangePx + 2);
    let allyBlocked = false;

    if (!unit.def.isFlying) {
      for (const other of this.units) {
        if (other === unit || !other.alive || other.def.isFlying) {
          continue;
        }
        const ahead = (other.x - unit.x) * dir;
        if (ahead <= 0) {
          continue;
        }
        if (other.side === unit.side) {
          // Ranks: allies only block allies marching in the same row; enemies hold the whole line.
          if (other.rank !== unit.rank) {
            continue;
          }
          // Frontliners slip past their own ranged allies so archers never end up leading the column.
          if (!unit.def.isRanged && other.def.isRanged) {
            continue;
          }
        }
        const spacing =
          (unit.def.bodyWidth + other.def.bodyWidth) * 0.5 + (other.side === unit.side ? this.config.meta.minUnitSpacingPx : 0);
        const stopAt = other.x - dir * spacing;
        if ((stopAt - limit) * dir < 0) {
          limit = stopAt;
          allyBlocked = other.side === unit.side;
        }
      }
    } else {
      // Flyers keep a little spacing from other flyers so they stay readable.
      for (const other of this.units) {
        if (other === unit || !other.alive || !other.def.isFlying || other.side !== unit.side) {
          continue;
        }
        if ((other.x - unit.x) * dir <= 0) {
          continue;
        }
        const stopAt = other.x - dir * unit.def.bodyWidth * 0.8;
        if ((stopAt - limit) * dir < 0) {
          limit = stopAt;
        }
      }
    }

    const desired = unit.x + dir * step;
    const next = dir > 0 ? Math.min(desired, limit) : Math.max(desired, limit);
    if ((next - unit.x) * dir <= 0.01) {
      if (allyBlocked) {
        this.trySidestep(unit);
      }
      return false;
    }
    unit.x = next;
    return true;
  }

  // ---------------------------------------------------------------------------
  // Ranks and formations
  // ---------------------------------------------------------------------------

  /** Vertical offset of a rank row, with a small per-unit jitter so a block of troops does not look gridded. */
  private rankOffset(rank: number, uid: number): number {
    const spacing = this.config.meta.formations.rankSpacingPx;
    const jitter = (((uid * 37) % 7) - 3) * 1.2;
    return (RANK_ROWS[rank] ?? 0) * spacing + jitter;
  }

  /** Room a ground unit at x would have to march forward in `rank` before reaching an ally in that rank. */
  private rankRoom(side: Side, rank: number, x: number, self: SimUnit | null, bodyWidth: number, isRanged: boolean): number {
    const dir = sideDirection(side);
    let room = Infinity;
    for (const other of this.units) {
      if (other === self || !other.alive || other.side !== side || other.def.isFlying || other.rank !== rank) {
        continue;
      }
      if (!isRanged && other.def.isRanged) {
        continue;
      }
      const ahead = (other.x - x) * dir;
      const spacing = (bodyWidth + other.def.bodyWidth) * 0.5 + this.config.meta.minUnitSpacingPx;
      if (ahead < -spacing) {
        continue;
      }
      room = Math.min(room, ahead - spacing);
    }
    return room;
  }

  private pickSpawnRank(side: Side, def: UnitDefinition, x: number): number {
    const ranks = this.config.meta.formations.ranks;
    let best = 0;
    let bestRoom = -Infinity;
    for (const rank of RANK_PREFERENCE) {
      if (rank >= ranks) {
        continue;
      }
      const room = Math.min(400, this.rankRoom(side, rank, x, null, def.bodyWidth, def.isRanged));
      if (room > bestRoom + 1) {
        best = rank;
        bestRoom = room;
      }
    }
    return best;
  }

  /** A unit held up by an ally in its own rank steps into a row with more room, now and then. */
  private trySidestep(unit: SimUnit): void {
    const ranks = this.config.meta.formations.ranks;
    if (ranks <= 1 || unit.rank < 0 || unit.rankCooldownMs > 0 || unit.def.isStationary) {
      return;
    }
    const current = this.rankRoom(unit.side, unit.rank, unit.x, unit, unit.def.bodyWidth, unit.def.isRanged);
    let best = unit.rank;
    let bestRoom = current + 24;
    for (const rank of RANK_PREFERENCE) {
      if (rank >= ranks || rank === unit.rank) {
        continue;
      }
      const room = this.rankRoom(unit.side, rank, unit.x, unit, unit.def.bodyWidth, unit.def.isRanged);
      if (room > bestRoom) {
        best = rank;
        bestRoom = room;
      }
    }
    unit.rankCooldownMs = this.config.meta.formations.rankSwitchCooldownMs;
    unit.rank = best;
  }

  /** Units ease toward their rank row. */
  private updateRank(unit: SimUnit, deltaMs: number): void {
    unit.rankCooldownMs = Math.max(0, unit.rankCooldownMs - deltaMs);
    if (unit.rank < 0) {
      return;
    }
    const target = this.rankOffset(unit.rank, unit.uid);
    unit.laneOffset += (target - unit.laneOffset) * Math.min(1, deltaMs / 220);
    unit.y = this.config.meta.laneY + unit.laneOffset;
  }

  private formationBonus(pair: [number, number], tier: number): number {
    return tier >= 2 ? pair[1] : tier >= 1 ? pair[0] : 1;
  }

  private classifyFormation(group: SimUnit[]): FormationId | null {
    const rules = this.config.meta.formations;
    let guards = 0;
    let ranged = 0;
    let raiders = 0;
    let heavy = 0;
    for (const unit of group) {
      const unitClass = unit.def.unitClass;
      if (unitClass === 'heavy' || unitClass === 'support') {
        guards += 1;
      }
      if (unitClass === 'heavy') {
        heavy += 1;
      }
      if (unitClass === 'light' || unitClass === 'cavalry') {
        raiders += 1;
      }
      if (unit.def.isRanged) {
        ranged += 1;
      }
    }
    const melee = group.length - ranged;
    if (guards >= rules.shieldWall.minGuards) {
      return 'shield_wall';
    }
    if (ranged >= rules.volleyLine.minRanged && melee >= rules.volleyLine.minMelee) {
      return 'volley_line';
    }
    if (raiders >= rules.spearhead.minRaiders && heavy === 0) {
      return 'spearhead';
    }
    return null;
  }

  /**
   * A few times a second, each side's ground troops are grouped (allies chained within linkPx along the lane). A
   * group of minUnits or more fights in a formation chosen by its make-up; grandUnits or more is the stronger tier.
   */
  private updateFormations(deltaMs: number): void {
    const rules = this.config.meta.formations;
    this.formationTimerMs -= deltaMs;
    if (this.formationTimerMs > 0) {
      return;
    }
    this.formationTimerMs += rules.tickMs;
    for (const side of ['player', 'ai'] as const) {
      const dir = sideDirection(side);
      const members: SimUnit[] = [];
      const previous = new Map<number, { formation: FormationId | null; tier: number }>();
      for (const unit of this.units) {
        if (unit.side !== side) {
          continue;
        }
        previous.set(unit.uid, { formation: unit.formation, tier: unit.formationTier });
        unit.formation = null;
        unit.formationTier = 0;
        unit.formationLead = false;
        if (unit.alive && !unit.def.isFlying && !unit.def.isStationary) {
          members.push(unit);
        }
      }
      members.sort((a, b) => (b.x - a.x) * dir);
      let start = 0;
      for (let index = 1; index <= members.length; index += 1) {
        const breaks = index === members.length || Math.abs(members[index - 1]!.x - members[index]!.x) > rules.linkPx;
        if (!breaks) {
          continue;
        }
        const group = members.slice(start, index);
        start = index;
        if (group.length < rules.minUnits) {
          continue;
        }
        const formation = this.classifyFormation(group);
        if (!formation) {
          continue;
        }
        const tier = group.length >= rules.grandUnits ? 2 : 1;
        for (const unit of group) {
          unit.formation = formation;
          unit.formationTier = tier;
        }
        const lead = group[0]!;
        lead.formationLead = true;
        const before = previous.get(lead.uid);
        if (!before || before.formation !== formation || before.tier < tier) {
          this.emit({ type: 'formation_formed', side, formation, tier, x: lead.x, size: group.length });
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Burning, roots and burning ground
  // ---------------------------------------------------------------------------

  private igniteUnit(unit: SimUnit, dps: number, untilMs: number, attacker: AttackerInfo): void {
    if (!unit.alive || dps <= 0) {
      return;
    }
    if (unit.burnUntilMs <= this.timeMs || dps >= unit.burnDps) {
      unit.burnDps = dps;
      unit.burnAttacker = attacker;
    }
    unit.burnUntilMs = Math.max(unit.burnUntilMs, untilMs);
  }

  private updateBurn(unit: SimUnit, deltaMs: number): void {
    if (unit.burnUntilMs <= this.timeMs || !unit.burnAttacker) {
      unit.burnDps = 0;
      unit.burnTickMs = 0;
      return;
    }
    unit.burnTickMs += deltaMs;
    if (unit.burnTickMs >= BURN_TICK_MS) {
      const damage = (unit.burnDps * unit.burnTickMs) / 1000;
      unit.burnTickMs = 0;
      this.damageUnit(unit.burnAttacker, unit, damage);
    }
  }

  private rootUnit(unit: SimUnit, durationMs: number): void {
    if (!unit.alive || unit.def.abilities.debuffImmune || unit.def.isStationary || unit.def.isFlying) {
      return;
    }
    unit.slowUntilMs = Math.max(unit.slowUntilMs, this.timeMs + durationMs);
    unit.slowMoveMult = 0;
    this.emit({ type: 'unit_rooted', uid: unit.uid, side: unit.side, durationMs });
  }

  private spawnHazard(projectile: SimProjectile, burn: NonNullable<ProjectileEffects['burnGround']>): void {
    const hazard: SimHazard = {
      id: this.nextHazardId++,
      side: projectile.side,
      x: projectile.x,
      radius: burn.radius,
      dps: projectile.damage * burn.dpsRatio,
      untilMs: this.timeMs + burn.durationMs,
      attacker: projectile.attacker,
    };
    this.hazards.push(hazard);
    this.emit({ type: 'hazard_spawned', id: hazard.id, side: hazard.side, x: hazard.x, radius: hazard.radius, durationMs: burn.durationMs });
  }

  /** Enemies standing on burning ground keep burning while they stay in it. */
  private updateHazards(): void {
    for (let index = this.hazards.length - 1; index >= 0; index -= 1) {
      const hazard = this.hazards[index]!;
      if (this.timeMs >= hazard.untilMs) {
        this.hazards.splice(index, 1);
        continue;
      }
      for (const unit of this.units) {
        if (!unit.alive || unit.side === hazard.side || unit.def.isFlying || Math.abs(unit.x - hazard.x) > hazard.radius + unit.def.bodyWidth * 0.3) {
          continue;
        }
        this.igniteUnit(unit, hazard.dps, this.timeMs + 400, hazard.attacker);
      }
    }
  }

  private knockback(unit: SimUnit, distance: number, attackerSide: Side): void {
    if (distance <= 0 || unit.def.tags.includes('large') || unit.def.isStationary || unit.def.unitClass === 'heavy') {
      return;
    }
    const dir = sideDirection(attackerSide);
    const homeLimit = this.getBaseX(unit.side) + sideDirection(unit.side) * this.config.meta.spawnOffsetPx * 0.6;
    const pushed = unit.x + dir * distance;
    unit.x = dir > 0 ? Math.min(pushed, Math.max(homeLimit, unit.x)) : Math.max(pushed, Math.min(homeLimit, unit.x));
    this.emit({ type: 'unit_knockback', uid: unit.uid, side: unit.side, distance });
  }

  private grantShield(unit: SimUnit, amount: number, expiresAtMs: number, source: 'barrier' | 'aegis' | 'relic'): void {
    amount *= this.fervorSustainMultiplier();
    unit.shield = Math.min(unit.maxHp * MAX_SHIELD_RATIO, unit.shield + amount);
    unit.shieldExpiresAtMs = Math.max(unit.shieldExpiresAtMs, expiresAtMs);
    this.emit({ type: 'unit_shielded', uid: unit.uid, side: unit.side, amount, source });
  }

  private counterMultiplier(attacker: AttackerInfo, target: SimUnit): number {
    const targetClass = target.def.unitClass;
    if (attacker.unitClass === 'turret') {
      const bonus = attacker.turretId ? this.config.turrets[attacker.turretId]?.bonusVs[targetClass] ?? 1 : 1;
      return (this.config.meta.turretDamageVsClass[targetClass] ?? 1) * bonus;
    }
    if (attacker.unitClass === 'ability') {
      return 1;
    }
    let mult = this.config.counters[attacker.unitClass][targetClass] ?? 1;
    if (targetClass === 'flying' && attacker.tags.includes('reach')) {
      mult = Math.max(mult, 1);
    }
    return mult;
  }

  private damageUnit(
    attacker: AttackerInfo,
    target: SimUnit,
    rawDamage: number,
    options: { lifestealFrom?: SimUnit } = {},
  ): void {
    if (!target.alive || rawDamage <= 0) {
      return;
    }
    if (target.invulnerableUntilMs > this.timeMs) {
      return;
    }
    let damage = rawDamage * this.counterMultiplier(attacker, target);
    if (attacker.unitClass !== 'turret' && attacker.unitClass !== 'ability') {
      damage *= this.fervorUnitDamageMultiplier();
      damage *= 1 + this.sides[attacker.side].drillRank * this.config.meta.drills.damagePerRank;
      // Momentum: late in the war, warriors pressing into the enemy's half hit harder.
      const momentum = this.config.meta.lateGame.momentumPerStack * this.fervorStacks;
      if (momentum > 0) {
        const center = (this.config.meta.playerBaseX + this.config.meta.aiBaseX) / 2;
        const pressing = attacker.side === 'player' ? target.x > center : target.x < center;
        if (pressing) {
          damage *= 1 + momentum;
        }
      }
    }
    if (target.hexUntilMs > this.timeMs) {
      damage *= target.hexDamageTakenMult;
    }
    if (target.formation === 'shield_wall' && !target.def.isRanged) {
      damage *= this.formationBonus(this.config.meta.formations.shieldWall.damageTaken, target.formationTier);
    }
    let critical = false;
    const source = options.lifestealFrom;
    if (source?.def.abilities.execute && target.hp / target.maxHp <= source.def.abilities.execute.threshold) {
      damage *= source.def.abilities.execute.damageMultiplier;
      critical = true;
    }

    let absorbed = 0;
    if (target.shield > 0) {
      absorbed = Math.min(target.shield, damage);
      target.shield -= absorbed;
    }
    const hpDamage = Math.min(target.hp, damage - absorbed);
    target.hp -= hpDamage;
    target.lastDamagedAtMs = this.timeMs;

    const dealt = hpDamage + absorbed;
    const stats = this.sides[attacker.side].stats;
    stats.damageDealt += dealt;
    if (attacker.unitId !== 'turret' && attacker.unitId !== 'ability') {
      stats.damageByUnit[attacker.unitId] = (stats.damageByUnit[attacker.unitId] ?? 0) + dealt;
    } else if (attacker.unitId === 'turret') {
      stats.turretDamage += dealt;
    }
    if (source) {
      source.damageDealt += dealt;
      if (source.def.abilities.lifesteal && source.alive) {
        source.hp = Math.min(source.maxHp, source.hp + hpDamage * source.def.abilities.lifesteal.ratio);
      }
    }

    this.emit({
      type: 'unit_hit',
      uid: target.uid,
      side: target.side,
      amount: hpDamage,
      absorbed,
      x: target.x,
      y: target.y,
      sourceClass: attacker.unitClass,
      critical,
    });

    if (target.hp <= 0.001) {
      this.killUnit(target, attacker);
    }
  }

  private killUnit(target: SimUnit, attacker: AttackerInfo): void {
    target.alive = false;
    target.hp = 0;
    const killerSide = attacker.side;
    const killer = this.sides[killerSide];
    const victimSide = this.sides[target.side];
    victimSide.stats.losses += 1;
    killer.stats.kills += 1;
    if (attacker.unitId !== 'turret' && attacker.unitId !== 'ability') {
      killer.stats.killsByUnit[attacker.unitId] = (killer.stats.killsByUnit[attacker.unitId] ?? 0) + 1;
    } else if (attacker.unitId === 'turret') {
      killer.stats.turretKills += 1;
    }

    let bounty = 0;
    if (!target.spectral && target.def.cost > 0) {
      bounty = Math.round(target.def.bounty * (this.isHomeGround(killerSide, target.x) ? 1 + this.config.meta.catchUp.homeBountyBonus : 1));
      killer.gold += bounty;
      killer.stats.goldEarned += bounty;
    }
    const echoGain =
      this.config.echo.perKill * (target.spectral ? 0.4 : 1) +
      (target.def.ageIndex >= killer.ageIndex && !target.spectral ? this.config.echo.perKillSameOrHigherAge : 0);
    this.addEcho(killerSide, echoGain, 'kill');

    this.emit({
      type: 'unit_died',
      uid: target.uid,
      side: target.side,
      unitId: target.def.id,
      x: target.x,
      y: target.y,
      killerSide,
      bounty,
      spectral: target.spectral,
    });
    if (bounty > 0) {
      this.emit({ type: 'gold_gain', side: killerSide, amount: bounty, x: target.x, y: target.y - target.def.heightPx });
    }
  }

  private damageFortress(attacker: AttackerInfo, defenderSide: Side, rawDamage: number): void {
    const base = this.bases[defenderSide];
    if (base.hp <= 0) {
      return;
    }
    let damage = rawDamage;
    if (attacker.unitClass !== 'turret' && attacker.unitClass !== 'ability') {
      damage *= this.config.meta.fortressDamageByClass[attacker.unitClass] ?? 1;
    }
    damage *= this.doctrineProduct(attacker.side, 'fortressDamageMult');
    damage *= this.ageWardMultiplier();
    damage *= 1 + this.fervorStacks * this.config.meta.lateGame.fortressDamageBonusPerStack;

    // Bastion of Ages: early on a fortress cannot be pushed below its floor, so every war reaches the later ages.
    const bastion = this.config.meta.bastion;
    const floor = this.timeMs < bastion.untilMs ? base.maxHp * bastion.floorRatio : 0;
    const applied = Math.max(0, Math.min(base.hp - Math.min(floor, base.hp), damage));
    base.hp -= applied;
    base.lastDamagedAtMs = this.timeMs;
    const stats = this.sides[attacker.side].stats;
    stats.fortressDamageDealt += applied;
    stats.damageDealt += applied;
    if (attacker.unitId !== 'turret' && attacker.unitId !== 'ability') {
      stats.damageByUnit[attacker.unitId] = (stats.damageByUnit[attacker.unitId] ?? 0) + applied;
    }

    this.addEcho(defenderSide, ((applied / base.maxHp) * 100) * this.config.echo.perFortressDamagePct, 'defense');
    this.emit({ type: 'base_damaged', side: defenderSide, amount: applied, hpRatio: base.hp / base.maxHp });

    const defender = this.sides[defenderSide];
    const lastStand = this.config.meta.lastStand;
    if (base.hp > 0 && base.hp / base.maxHp <= lastStand.hpThreshold && defender.lastStandCooldownMs <= 0) {
      defender.lastStandCooldownMs = lastStand.cooldownMs;
      defender.stats.lastStands += 1;
      const frontline = this.getRoster(defenderSide)
        .filter((unit) => FRONTLINE_CLASSES.includes(unit.unitClass))
        .sort((a, b) => a.cost - b.cost)[0] ?? this.getRoster(defenderSide)[0]!;
      const gateX = this.getBaseX(defenderSide) + sideDirection(defenderSide) * this.config.meta.spawnOffsetPx;
      for (let index = 0; index < lastStand.defenders; index += 1) {
        this.spawnUnit(defenderSide, frontline, gateX - sideDirection(defenderSide) * index * 26, 'garrison', {
          statScale: 1,
          lifetimeMs: lastStand.lifetimeMs,
        });
      }
      this.emit({ type: 'last_stand', side: defenderSide });
    }
  }

  // ---------------------------------------------------------------------------
  // Projectiles and turrets
  // ---------------------------------------------------------------------------

  private spawnProjectileAt(
    unit: SimUnit,
    targetX: number,
    targetY: number,
    target: SimUnit | null,
    targetBase: boolean,
    damage: number,
  ): void {
    const projectileDef = unit.def.projectile!;
    const effects: ProjectileEffects = {};
    if (unit.def.abilities.hex) {
      effects.hex = unit.def.abilities.hex;
    }
    if (unit.def.abilities.hexBurn) {
      effects.hexBurn = unit.def.abilities.hexBurn;
    }
    if (unit.def.abilities.burnGround) {
      effects.burnGround = unit.def.abilities.burnGround;
    }
    const originY = unit.y - unit.def.heightPx * (unit.def.isFlying ? 0.25 : 0.55);
    const originX = unit.x + unit.facing * unit.def.bodyWidth * 0.45;
    this.launchProjectile({
      side: unit.side,
      style: projectileDef.style,
      path: projectileDef.path,
      speed: projectileDef.speed,
      originX,
      originY,
      targetX,
      targetY: targetY - (target && !target.def.isFlying ? target.def.heightPx * 0.4 : 0),
      target,
      targetBase,
      damage,
      hitRadius: projectileDef.hitRadius,
      pierce: projectileDef.pierce,
      pierceDamageRatio: projectileDef.pierceDamageRatio,
      splashRadius: projectileDef.splashRadius,
      splashFalloff: projectileDef.splashFalloff,
      attacker: this.attackerInfo(unit),
      effects,
      ageIndex: unit.def.ageIndex,
      turretLevel: 0,
    });
  }

  private launchProjectile(options: {
    side: Side;
    style: SimProjectile['style'];
    path: SimProjectile['path'];
    speed: number;
    originX: number;
    originY: number;
    targetX: number;
    targetY: number;
    target: SimUnit | null;
    targetBase: boolean;
    damage: number;
    hitRadius: number;
    pierce: number;
    pierceDamageRatio: number;
    splashRadius: number;
    splashFalloff: number;
    attacker: AttackerInfo;
    effects: ProjectileEffects;
    ageIndex: number;
    turretLevel: number;
    turretId?: string | null;
    hitsFlying?: boolean;
  }): SimProjectile {
    let targetX = options.targetX;
    const targetY = options.targetY;
    const distance = Math.hypot(targetX - options.originX, targetY - options.originY);
    let flightMs = (distance / options.speed) * 1000;
    if (options.path === 'arc' && options.target) {
      // Lead moving targets so arcing shots land where the target will be.
      targetX += options.target.vx * (flightMs / 1000);
      flightMs = (Math.hypot(targetX - options.originX, targetY - options.originY) / options.speed) * 1000;
    }
    flightMs = Math.max(120, flightMs);
    const dx = targetX - options.originX;
    const dy = targetY - options.originY;
    const length = Math.max(1, Math.hypot(dx, dy));
    const projectile: SimProjectile = {
      uid: this.nextProjectileUid++,
      side: options.side,
      style: options.style,
      path: options.path,
      x: options.originX,
      y: options.originY,
      prevX: options.originX,
      prevY: options.originY,
      vx: (dx / length) * options.speed,
      vy: (dy / length) * options.speed,
      startX: options.originX,
      startY: options.originY,
      targetX,
      targetY,
      flightMs,
      elapsedMs: 0,
      arcHeight: options.path === 'arc' ? Math.min(240, 40 + Math.abs(dx) * 0.28) : 0,
      ttlMs: options.path === 'direct' ? Math.max(1600, flightMs * 2.5) : flightMs + 50,
      damage: options.damage,
      hitRadius: options.hitRadius,
      pierceRemaining: options.pierce,
      pierceDamageRatio: options.pierceDamageRatio,
      splashRadius: options.splashRadius,
      splashFalloff: options.splashFalloff,
      targetUid: options.target?.uid ?? null,
      targetBase: options.targetBase,
      hitUids: [],
      attacker: options.attacker,
      effects: options.effects,
      ageIndex: options.ageIndex,
      turretLevel: options.turretLevel,
      turretId: options.turretId ?? null,
      hitsFlying: options.hitsFlying ?? true,
      alive: true,
    };

    this.emit({
      type: 'projectile_spawned',
      pid: projectile.uid,
      side: projectile.side,
      style: projectile.style,
      fromTurret: options.attacker.unitClass === 'turret',
    });

    if (options.path === 'instant') {
      projectile.x = targetX;
      projectile.y = targetY;
      const pierce = projectile.pierceRemaining;
      this.impactProjectile(projectile, options.target);
      if (pierce > 0 && options.target) {
        this.beamPierce(projectile, options.target, pierce);
      }
    } else {
      this.projectiles.push(projectile);
    }
    return projectile;
  }

  private updateProjectiles(deltaMs: number): void {
    for (const projectile of this.projectiles) {
      if (!projectile.alive) {
        continue;
      }
      projectile.prevX = projectile.x;
      projectile.prevY = projectile.y;
      projectile.elapsedMs += deltaMs;
      projectile.ttlMs -= deltaMs;

      if (projectile.path === 'arc') {
        const t = Math.min(1, projectile.elapsedMs / projectile.flightMs);
        projectile.x = projectile.startX + (projectile.targetX - projectile.startX) * t;
        projectile.y = projectile.startY + (projectile.targetY - projectile.startY) * t - Math.sin(Math.PI * t) * projectile.arcHeight;
        if (t >= 1) {
          const target = projectile.targetUid !== null ? this.units.find((u) => u.uid === projectile.targetUid && u.alive) ?? null : null;
          this.impactProjectile(projectile, target);
        }
        continue;
      }

      projectile.x += projectile.vx * (deltaMs / 1000);
      projectile.y += projectile.vy * (deltaMs / 1000);

      if (projectile.targetBase) {
        const enemySide = otherSide(projectile.side);
        const front = this.fortressFrontX(enemySide);
        if ((projectile.x - front) * sideDirection(projectile.side) >= 0) {
          this.impactProjectile(projectile, null);
          continue;
        }
      }

      const hit = this.findProjectileCollision(projectile);
      if (hit) {
        this.impactProjectile(projectile, hit);
        continue;
      }

      if (projectile.ttlMs <= 0 || projectile.y > this.config.meta.laneY + 40 || projectile.x < -100 || projectile.x > this.config.meta.worldWidth + 100) {
        projectile.alive = false;
      }
    }
  }

  private findProjectileCollision(projectile: SimProjectile): SimUnit | null {
    let best: SimUnit | null = null;
    let bestDistance = Infinity;
    for (const unit of this.units) {
      if (!unit.alive || unit.side === projectile.side || projectile.hitUids.includes(unit.uid)) {
        continue;
      }
      const centerY = unit.y - unit.def.heightPx * (unit.def.isFlying ? 0.1 : 0.45);
      const dx = Math.abs(unit.x - projectile.x);
      const dy = Math.abs(centerY - projectile.y);
      if (dx <= projectile.hitRadius + unit.def.bodyWidth * 0.5 && dy <= unit.def.heightPx * 0.55 + projectile.hitRadius) {
        if (dx < bestDistance) {
          best = unit;
          bestDistance = dx;
        }
      }
    }
    return best;
  }

  private applyProjectileDamage(projectile: SimProjectile, unit: SimUnit, damage: number): void {
    this.damageUnit(projectile.attacker, unit, damage);
    if (!unit.alive) {
      return;
    }
    const effects = projectile.effects;
    if (effects.hex && !unit.def.abilities.debuffImmune) {
      unit.hexUntilMs = this.timeMs + effects.hex.durationMs;
      unit.hexAttackMult = effects.hex.attackSpeedMultiplier;
      unit.hexMoveMult = effects.hex.moveSpeedMultiplier;
      unit.hexDamageTakenMult = effects.hex.damageTakenMultiplier;
      this.emit({ type: 'unit_hexed', uid: unit.uid, side: unit.side });
      if (effects.hexBurn) {
        // Withering Hex: the hexed enemy burns for as long as the hex holds.
        this.igniteUnit(unit, projectile.damage * effects.hexBurn.dpsRatio, unit.hexUntilMs, projectile.attacker);
      }
    }
    if (effects.slow && !unit.def.abilities.debuffImmune) {
      unit.slowUntilMs = Math.max(unit.slowUntilMs, this.timeMs + effects.slow.durationMs);
      unit.slowMoveMult = Math.min(unit.slowMoveMult, effects.slow.moveMult);
      unit.slowAttackMult = Math.min(unit.slowAttackMult, effects.slow.attackMult);
    }
    if (effects.knockbackPx) {
      this.knockback(unit, effects.knockbackPx, projectile.side);
    }
  }

  private impactProjectile(projectile: SimProjectile, directHit: SimUnit | null): void {
    const enemySide = otherSide(projectile.side);
    let hitUnit = false;

    if (projectile.targetBase && !directHit) {
      this.damageFortress(projectile.attacker, enemySide, projectile.damage);
      projectile.alive = false;
      this.emit({
        type: 'projectile_impact',
        pid: projectile.uid,
        side: projectile.side,
        style: projectile.style,
        x: projectile.x,
        y: projectile.y,
        splashRadius: projectile.splashRadius,
        hitUnit: false,
      });
      return;
    }

    if (projectile.effects.burnGround) {
      this.spawnHazard(projectile, projectile.effects.burnGround);
    }

    if (projectile.splashRadius > 0) {
      for (const unit of this.units) {
        if (!unit.alive || unit.side === projectile.side || (unit.def.isFlying && !projectile.hitsFlying)) {
          continue;
        }
        const centerY = unit.y - unit.def.heightPx * 0.4;
        const distance = Math.hypot(unit.x - projectile.x, (centerY - projectile.y) * 0.5);
        if (distance > projectile.splashRadius + unit.def.bodyWidth * 0.4) {
          continue;
        }
        const falloff = unit === directHit ? 1 : 1 - projectile.splashFalloff * Math.min(1, distance / projectile.splashRadius);
        this.applyProjectileDamage(projectile, unit, projectile.damage * Math.max(0.15, falloff));
        hitUnit = true;
      }
    } else {
      let victim = directHit;
      if (!victim && projectile.path === 'arc') {
        victim = this.findProjectileCollision({ ...projectile, hitRadius: projectile.hitRadius + 10 });
      }
      if (victim) {
        const damage = projectile.hitUids.length > 0 ? projectile.damage * projectile.pierceDamageRatio : projectile.damage;
        this.applyProjectileDamage(projectile, victim, damage);
        hitUnit = true;
        if (projectile.effects.chain) {
          this.chainLightning(projectile, victim, projectile.effects.chain);
        }
      }
    }

    this.emit({
      type: 'projectile_impact',
      pid: projectile.uid,
      side: projectile.side,
      style: projectile.style,
      x: projectile.x,
      y: projectile.y,
      splashRadius: projectile.splashRadius,
      hitUnit,
    });

    if (directHit && projectile.path === 'direct' && projectile.pierceRemaining > 0 && projectile.splashRadius === 0) {
      projectile.pierceRemaining -= 1;
      projectile.hitUids.push(directHit.uid);
      return;
    }
    projectile.alive = false;
  }

  /** Instant beams with pierce also strike the enemies standing behind their target. */
  private beamPierce(projectile: SimProjectile, first: SimUnit, count: number): void {
    const dir = Math.sign(first.x - projectile.startX) || sideDirection(projectile.side);
    const candidates = this.units
      .filter((u) => u.alive && u.side !== projectile.side && u !== first && (u.x - first.x) * dir > 0 && Math.abs(u.x - first.x) < 260)
      .filter((u) => Math.abs((u.y - u.def.heightPx * 0.45) - (first.y - first.def.heightPx * 0.45)) < BEAM_PIERCE_WIDTH_PX * 2)
      .sort((a, b) => Math.abs(a.x - first.x) - Math.abs(b.x - first.x))
      .slice(0, count);
    for (const unit of candidates) {
      this.applyProjectileDamage(projectile, unit, projectile.damage * projectile.pierceDamageRatio);
    }
  }

  private chainLightning(projectile: SimProjectile, first: SimUnit, jumps: number): void {
    let from = first;
    const visited = new Set<number>([first.uid]);
    for (let jump = 0; jump < jumps; jump += 1) {
      let next: SimUnit | null = null;
      let nextDistance = Infinity;
      for (const unit of this.units) {
        if (!unit.alive || unit.side === projectile.side || visited.has(unit.uid)) {
          continue;
        }
        const distance = Math.abs(unit.x - from.x);
        if (distance <= CHAIN_RANGE_PX && distance < nextDistance) {
          next = unit;
          nextDistance = distance;
        }
      }
      if (!next) {
        return;
      }
      visited.add(next.uid);
      this.emit({
        type: 'turret_chain',
        side: projectile.side,
        fromX: from.x,
        fromY: from.y - from.def.heightPx * 0.5,
        toX: next.x,
        toY: next.y - next.def.heightPx * 0.5,
      });
      this.damageUnit(projectile.attacker, next, projectile.damage * CHAIN_DAMAGE_RATIO);
      from = next;
    }
  }

  private updateTurrets(side: Side, deltaMs: number): void {
    for (const turret of this.bases[side].turrets) {
      if (turret) {
        this.updateTurret(side, turret, deltaMs);
      }
    }
  }

  private pickTurretTarget(side: Side, turret: SimTurret, def: TurretDefinition, range: number, firing: boolean): SimUnit | null {
    const mount = this.getTurretMount(side, turret.slot);
    const splash = Math.max(60, def.levels[turret.level]!.splashRadius);
    let best: SimUnit | null = null;
    let bestScore = -Infinity;
    for (const unit of this.units) {
      if (!unit.alive || unit.side === side || (unit.def.isFlying && !def.canHitFlying)) {
        continue;
      }
      const distance = Math.abs(unit.x - mount.x);
      if (distance > range) {
        continue;
      }
      let score = -distance;
      if (def.targeting === 'air' && unit.def.isFlying) {
        score += 4000;
      } else if (def.targeting === 'cluster' && firing) {
        // Lob into the densest knot of enemies within reach.
        let neighbours = 0;
        for (const other of this.units) {
          if (other.alive && other.side !== side && !other.def.isFlying && Math.abs(other.x - unit.x) <= splash) {
            neighbours += 1;
          }
        }
        score += neighbours * 1000;
      }
      if (score > bestScore) {
        bestScore = score;
        best = unit;
      }
    }
    return best;
  }

  private updateTurret(side: Side, turret: SimTurret, deltaMs: number): void {
    const def = this.getTurretDef(turret.typeId);
    const level = this.getTurretLevelDef(turret);
    const mount = this.getTurretMount(side, turret.slot);
    const range = this.getTurretRangeOf(side, turret);
    turret.cooldownMs -= deltaMs;
    const firing = turret.cooldownMs <= 0;

    const target = this.pickTurretTarget(side, turret, def, range, firing);
    turret.targetUid = target?.uid ?? null;
    if (!target) {
      return;
    }
    turret.aimX = target.x;
    turret.aimY = target.y - target.def.heightPx * (target.def.isFlying ? 0.1 : 0.45);
    if (!firing) {
      return;
    }
    turret.cooldownMs = level.attackIntervalMs;

    const dir = sideDirection(side);
    const angle = def.aim === 'lob' ? (dir > 0 ? -LOB_ANGLE : Math.PI + LOB_ANGLE) : Math.atan2(turret.aimY - mount.y, turret.aimX - mount.x);
    const muzzleLength = def.aim === 'none' ? 18 : TURRET_MUZZLE_LENGTH;
    const muzzleX = mount.x + Math.cos(angle) * muzzleLength;
    const muzzleY = mount.y + Math.sin(angle) * muzzleLength - (def.aim === 'none' ? 30 : 0);
    const effects: ProjectileEffects = {};
    if (level.slow) {
      effects.slow = { durationMs: level.slow.durationMs, moveMult: level.slow.moveSpeedMultiplier, attackMult: 1 };
    }
    if (level.chain > 0) {
      effects.chain = level.chain;
    }
    if (level.knockbackPx > 0) {
      effects.knockbackPx = level.knockbackPx;
    }

    const projectile = this.launchProjectile({
      side,
      style: def.projectile.style,
      path: def.projectile.path,
      speed: def.projectile.speed,
      originX: muzzleX,
      originY: muzzleY,
      targetX: turret.aimX,
      targetY: turret.aimY,
      target,
      targetBase: false,
      damage: level.damage * this.doctrineProduct(side, 'turretDamageMult') * this.fervorTurretMultiplier(),
      hitRadius: def.projectile.hitRadius,
      pierce: level.pierce,
      pierceDamageRatio: 0.7,
      splashRadius: level.splashRadius,
      splashFalloff: 0.5,
      attacker: { side, uid: null, unitId: 'turret', unitClass: 'turret', ageIndex: def.ageIndex, tags: [], turretId: def.id },
      effects,
      ageIndex: def.ageIndex,
      turretLevel: turret.level,
      turretId: def.id,
      hitsFlying: def.canHitFlying,
    });
    this.emit({
      type: 'turret_fired',
      side,
      slot: turret.slot,
      turretId: def.id,
      pid: projectile.uid,
      muzzleX,
      muzzleY,
      angle,
      level: turret.level,
      ageIndex: def.ageIndex,
      aimX: turret.aimX,
      aimY: turret.aimY,
    });
  }

  // ---------------------------------------------------------------------------
  // Cleanup and victory
  // ---------------------------------------------------------------------------

  private cleanup(): void {
    for (let index = this.units.length - 1; index >= 0; index -= 1) {
      const unit = this.units[index]!;
      if (!unit.alive) {
        this.units.splice(index, 1);
      }
    }
    for (let index = this.projectiles.length - 1; index >= 0; index -= 1) {
      if (!this.projectiles[index]!.alive) {
        this.projectiles.splice(index, 1);
      }
    }
  }

  private checkVictory(): void {
    if (this.bases.player.hp <= 0) {
      this.finish('ai');
    } else if (this.bases.ai.hp <= 0) {
      this.finish('player');
    }
  }

  private finish(winner: Side): void {
    this.winner = winner;
    this.emit({ type: 'base_destroyed', side: otherSide(winner) });
    this.emit({ type: 'match_finished', winner });
  }
}
