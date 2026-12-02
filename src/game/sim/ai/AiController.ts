import type {
  AbilityId,
  DifficultyDefinition,
  DoctrineId,
  Side,
  TurretDefinition,
  UnitClass,
  UnitDefinition,
} from '../../types';
import { createRng, type Rng } from '../rng';
import { MatchSim, otherSide, sideDirection } from '../MatchSim';

/** Lane length the AI's distance thresholds were tuned on. */
const REFERENCE_LANE_PX = 1620;

/**
 * Adaptive opponent. This is an evolution of the original `AiSystem` utility
 * scorer (strategy modes + candidate scoring + short lookahead) running against
 * the headless `MatchSim`, extended with counter-composition awareness, relic
 * awareness, Echo command timing and doctrine selection.
 *
 * The AI uses exactly the same public commands as the player (queueUnit,
 * advanceAge, upgradeTurret, castAbility, chooseDoctrine) and is bound by the
 * same costs, cooldowns and queue limits.
 */

export interface AiPersonality {
  aggression: number;
  techFocus: number;
  defenseFocus: number;
  holdPreference: number;
  pressureModeThreshold: number;
}

type StrategyMode = 'defend' | 'stabilize' | 'tech' | 'pressure';
type ActionKind =
  | 'advance_age'
  | 'upgrade_turret'
  | 'spawn_frontline'
  | 'spawn_ranged'
  | 'spawn_counter'
  | 'spawn_duo'
  | 'spawn_cheapest'
  | 'unlock_elite'
  | 'hold';

interface ClassComposition {
  total: number;
  value: number;
  byClass: Record<UnitClass, number>;
  frontline: number;
  ranged: number;
}

interface Snapshot {
  ageIndex: number;
  enemyAgeIndex: number;
  gold: number;
  income: number;
  queueCount: number;
  queueLimit: number;
  laneAdvantage: number;
  underPressure: boolean;
  baseHpRatio: number;
  enemyBaseHpRatio: number;
  turretPower: number;
  enemyTurretPower: number;
  turretCount: number;
  fortify: FortifyPlan | null;
  advanceCost: number | null;
  ally: ClassComposition;
  enemy: ClassComposition;
  rosterPower: number;
  nextRosterPower: number | null;
  relicOwner: Side | null;
  relicControl: number;
  echo: number;
  atCap: boolean;
}

interface Candidate {
  kind: ActionKind;
  label: string;
  cost: number;
  primary?: UnitDefinition;
  secondary?: UnitDefinition;
  fortify?: FortifyPlan;
  /** unlock_elite: the elite unit to unlock. */
  elite?: UnitDefinition;
  score: number;
}

/** The single best fortification move right now: build, upgrade, open a slot or replace an outdated turret. */
interface FortifyPlan {
  op: 'build' | 'upgrade' | 'unlock' | 'replace';
  slot: number;
  typeId: string | null;
  cost: number;
  /** Expected effective damage per second gained. */
  gain: number;
  label: string;
}

const CLASSES: UnitClass[] = ['light', 'heavy', 'ranged', 'cavalry', 'flying', 'siege', 'support', 'magic'];
const FRONTLINE: UnitClass[] = ['light', 'heavy', 'cavalry', 'support'];

const MODE_WEIGHTS: Record<StrategyMode, Record<ActionKind, number>> = {
  defend: { advance_age: 60, upgrade_turret: 200, spawn_frontline: 190, spawn_ranged: 95, spawn_counter: 200, spawn_duo: 170, spawn_cheapest: 90, unlock_elite: 40, hold: 20 },
  stabilize: { advance_age: 160, upgrade_turret: 120, spawn_frontline: 140, spawn_ranged: 128, spawn_counter: 150, spawn_duo: 148, spawn_cheapest: 100, unlock_elite: 135, hold: 80 },
  tech: { advance_age: 265, upgrade_turret: 90, spawn_frontline: 105, spawn_ranged: 110, spawn_counter: 118, spawn_duo: 118, spawn_cheapest: 80, unlock_elite: 90, hold: 140 },
  pressure: { advance_age: 220, upgrade_turret: 80, spawn_frontline: 120, spawn_ranged: 132, spawn_counter: 140, spawn_duo: 150, spawn_cheapest: 72, unlock_elite: 150, hold: 90 },
};

export const DEFAULT_PERSONALITY: AiPersonality = {
  aggression: 1,
  techFocus: 1,
  defenseFocus: 1,
  holdPreference: 1,
  pressureModeThreshold: 180,
};

interface PendingAbility {
  ability: AbilityId;
  readyAtMs: number;
}

export class AiController {
  private readonly rng: Rng;

  private readonly personality: AiPersonality;

  private drillTimerMs = 0;

  private decisionAccumulatorMs = 0;

  private abilityAccumulatorMs = 0;

  private mode: StrategyMode = 'stabilize';

  private modeLock = 0;

  private lastSpawnRole: 'frontline' | 'ranged' | null = null;

  private readonly recentActions: ActionKind[] = [];

  private pendingAbility: PendingAbility | null = null;

  private doctrineDecisionAtMs: number | null = null;

  public decisions = 0;

  public lastMessage = '';

  public constructor(
    private readonly sim: MatchSim,
    private readonly side: Side,
    private readonly difficulty: DifficultyDefinition,
    personality: Partial<AiPersonality> = {},
    seed = 1,
    private readonly debugLog?: (message: string) => void,
  ) {
    this.personality = { ...DEFAULT_PERSONALITY, ...personality };
    this.rng = createRng(seed ^ (side === 'ai' ? 0x9e3779b9 : 0x85ebca6b));
    // Stagger the first decision so both sides do not act on the same frame.
    this.decisionAccumulatorMs = difficulty.decisionIntervalMs * (0.4 + this.rng() * 0.4);
  }

  public update(deltaMs: number): void {
    this.drillTimerMs += deltaMs;
    if (this.drillTimerMs >= 1000) {
      this.drillTimerMs = 0;
      this.considerDrills();
    }
    if (this.sim.finished) {
      return;
    }
    this.decisionAccumulatorMs += deltaMs;
    this.abilityAccumulatorMs += deltaMs;

    this.handleDoctrine();

    if (this.abilityAccumulatorMs >= 300) {
      this.abilityAccumulatorMs = 0;
      this.handleAbilities();
    }

    if (this.decisionAccumulatorMs >= this.difficulty.decisionIntervalMs) {
      this.decisionAccumulatorMs -= this.difficulty.decisionIntervalMs;
      this.makeDecision();
    }
  }

  private log(message: string): void {
    this.lastMessage = message;
    this.debugLog?.(message);
  }

  // ---------------------------------------------------------------------------
  // Perception
  // ---------------------------------------------------------------------------

  private composition(side: Side): ClassComposition {
    const byClass = Object.fromEntries(CLASSES.map((c) => [c, 0])) as Record<UnitClass, number>;
    const result: ClassComposition = { total: 0, value: 0, byClass, frontline: 0, ranged: 0 };
    for (const unit of this.sim.units) {
      if (!unit.alive || unit.side !== side) {
        continue;
      }
      result.total += 1;
      result.value += unit.def.cost > 0 ? unit.def.cost : 40 * (unit.def.ageIndex + 1);
      byClass[unit.def.unitClass] += 1;
      if (FRONTLINE.includes(unit.def.unitClass)) {
        result.frontline += 1;
      } else {
        result.ranged += 1;
      }
    }
    return result;
  }

  private unitPower(unit: UnitDefinition): number {
    const dps = (unit.damage * 1000) / unit.attackIntervalMs;
    return Math.sqrt(unit.maxHp * dps) * (unit.isRanged ? 1.12 : 1);
  }

  private rosterPower(roster: UnitDefinition[]): number {
    if (roster.length === 0) {
      return 0;
    }
    return roster.reduce((sum, unit) => sum + this.unitPower(unit), 0) / roster.length;
  }

  private snapshot(): Snapshot {
    const sim = this.sim;
    const side = this.side;
    const enemySide = otherSide(side);
    const state = sim.sides[side];
    const enemyState = sim.sides[enemySide];
    const baseX = sim.getBaseX(side);
    const dir = sideDirection(side);
    const enemyFront = sim.getFrontX(enemySide);
    const nextAge = state.ageIndex + 1 < sim.config.ages.length ? sim.config.ages[state.ageIndex + 1]! : null;
    const enemy = this.composition(enemySide);

    return {
      ageIndex: state.ageIndex,
      enemyAgeIndex: enemyState.ageIndex,
      gold: state.gold,
      income: sim.getIncomePerSecond(side),
      queueCount: state.queue.length,
      queueLimit: sim.config.meta.maxQueue,
      // Lane thresholds below were tuned on a 1,620px lane; normalise so they hold on any lane length.
      laneAdvantage: sim.getLaneAdvantage(side) * (REFERENCE_LANE_PX / Math.max(1, Math.abs(sim.config.meta.aiBaseX - sim.config.meta.playerBaseX))),
      underPressure: (enemyFront - baseX) * dir < 420,
      baseHpRatio: sim.bases[side].hp / sim.bases[side].maxHp,
      enemyBaseHpRatio: sim.bases[enemySide].hp / sim.bases[enemySide].maxHp,
      turretPower: sim.getTurretPower(side),
      enemyTurretPower: sim.getTurretPower(enemySide),
      turretCount: sim.getTurretCount(side),
      fortify: this.planFortification(enemy),
      // Save toward an age only once its gate is close; before that, spend on the war.
      advanceCost: sim.getAdvanceGateRemainingMs(side) > 25_000 ? null : sim.getAdvanceCost(side),
      ally: this.composition(side),
      enemy,
      rosterPower: this.rosterPower(sim.getRoster(side)),
      nextRosterPower: nextAge ? this.rosterPower(nextAge.unitRoster.map((id) => sim.config.units[id])) : null,
      relicOwner: sim.relic.owner,
      relicControl: sim.relic.control * sideDirection(side),
      echo: state.echo,
      atCap: sim.getPopulation(side) + state.queue.length >= sim.config.meta.populationCap,
    };
  }

  /** Damage per second a turret level would really deal against the current enemy army. */
  private effectiveTurretDps(def: TurretDefinition, level: number, enemy: ClassComposition): number {
    const stats = def.levels[Math.max(0, Math.min(level, def.levels.length - 1))]!;
    const raw = (stats.damage * 1000) / stats.attackIntervalMs;
    if (enemy.total === 0) {
      return raw * (def.role === 'barrage' ? 1.3 : 1);
    }
    let weighted = 0;
    let ground = 0;
    for (const unitClass of CLASSES) {
      const count = enemy.byClass[unitClass];
      if (count === 0) {
        continue;
      }
      if (unitClass === 'flying' && !def.canHitFlying) {
        continue;
      }
      if (unitClass !== 'flying') {
        ground += count;
      }
      weighted += count * (this.sim.config.meta.turretDamageVsClass[unitClass] ?? 1) * (def.bonusVs[unitClass] ?? 1);
    }
    let mult = weighted / enemy.total;
    if (def.role === 'barrage' || stats.splashRadius > 0) {
      mult *= 1 + 0.16 * Math.min(5, Math.max(0, ground - 1));
    }
    if (stats.chain > 0 || stats.pierce > 0) {
      mult *= 1 + 0.12 * Math.min(3, stats.chain + stats.pierce) * Math.min(1, enemy.total / 4);
    }
    return raw * mult;
  }

  /** Turrets this commander wants on its walls: the wall grows with each later age, scaled by its fortify drive. */
  private desiredTurrets(ageIndex: number, baseHpRatio: number): number {
    const drive = this.difficulty.fortifyDrive;
    const wanted = Math.round(ageIndex * drive) + (baseHpRatio < 0.6 ? 1 : 0);
    return Math.max(1, Math.min(this.sim.config.meta.turretSlots.max, wanted));
  }

  private planFortification(enemy: ClassComposition): FortifyPlan | null {
    const sim = this.sim;
    const side = this.side;
    const base = sim.bases[side];
    const available = sim.getAvailableTurrets(side);
    const gold = sim.sides[side].gold;
    const candidates: FortifyPlan[] = [];
    const bestBuild = () => {
      let best: TurretDefinition | null = null;
      let bestValue = -Infinity;
      for (const def of available) {
        const value = this.effectiveTurretDps(def, 0, enemy) / Math.max(1, def.buildCost);
        if (value > bestValue) {
          bestValue = value;
          best = def;
        }
      }
      return best;
    };
    const build = bestBuild();
    for (let slot = 0; slot < base.slotsUnlocked; slot += 1) {
      const turret = base.turrets[slot];
      if (!turret) {
        if (build) {
          candidates.push({ op: 'build', slot, typeId: build.id, cost: build.buildCost, gain: this.effectiveTurretDps(build, 0, enemy), label: `Build ${build.name}` });
        }
        continue;
      }
      const def = sim.getTurretDef(turret.typeId);
      const upgradeCost = sim.getTurretUpgradeCostAt(side, slot);
      if (upgradeCost !== null) {
        const gain = this.effectiveTurretDps(def, turret.level + 1, enemy) - this.effectiveTurretDps(def, turret.level, enemy);
        candidates.push({ op: 'upgrade', slot, typeId: def.id, cost: upgradeCost, gain, label: `Upgrade ${def.name}` });
      }
      if (build && def.ageIndex < sim.sides[side].ageIndex) {
        const gain = this.effectiveTurretDps(build, 0, enemy) - this.effectiveTurretDps(def, turret.level, enemy);
        const cost = Math.max(1, build.buildCost - sim.getSellValue(side, slot));
        if (gain > 0) {
          candidates.push({ op: 'replace', slot, typeId: build.id, cost, gain: gain * 0.9, label: `Replace ${def.name} with ${build.name}` });
        }
      }
    }
    const unlockCost = sim.getSlotUnlockCost(side);
    if (unlockCost !== null && build && !candidates.some((c) => c.op === 'build')) {
      candidates.push({
        op: 'unlock',
        slot: base.slotsUnlocked,
        typeId: null,
        cost: unlockCost,
        gain: this.effectiveTurretDps(build, 0, enemy) * (unlockCost / (unlockCost + build.buildCost)) * 0.85,
        label: 'Open turret slot',
      });
    }
    if (candidates.length === 0) {
      return null;
    }
    // Prefer the best gain per gold among affordable moves; otherwise the best value overall.
    const ranked = candidates.sort((a, b) => b.gain / b.cost - a.gain / a.cost);
    // An under-built wall grows first: more turrets before better turrets.
    const desired = this.desiredTurrets(sim.sides[side].ageIndex, base.hp / base.maxHp);
    const standing = base.turrets.filter(Boolean).length;
    if (standing < desired) {
      const expand = ranked.find((c) => (c.op === 'build' || c.op === 'unlock') && c.cost <= gold);
      if (expand) {
        return expand;
      }
    }
    return ranked.find((c) => c.cost <= gold) ?? ranked[0]!;
  }

  /** How well `unit` trades against the current enemy composition (1 = neutral). */
  private counterScore(unit: UnitDefinition, enemy: ClassComposition): number {
    if (enemy.total === 0) {
      return 1;
    }
    const counters = this.sim.config.counters;
    let offense = 0;
    let defense = 0;
    for (const enemyClass of CLASSES) {
      const count = enemy.byClass[enemyClass];
      if (count === 0) {
        continue;
      }
      offense += count * (counters[unit.unitClass][enemyClass] ?? 1);
      defense += count / Math.max(0.3, counters[enemyClass][unit.unitClass] ?? 1);
    }
    return (offense + defense) / (2 * enemy.total);
  }

  // ---------------------------------------------------------------------------
  // Strategy
  // ---------------------------------------------------------------------------

  private pickMode(s: Snapshot): StrategyMode {
    let proposed: StrategyMode = 'stabilize';
    const defendLane = -170 - (this.personality.aggression - 1) * 80;
    const ignoreLightPressure = this.personality.aggression > 1.15 && s.baseHpRatio > 0.6 && s.laneAdvantage > -220;

    if (
      (!ignoreLightPressure && s.underPressure) ||
      s.baseHpRatio <= 0.42 ||
      s.laneAdvantage <= defendLane ||
      s.enemy.value > s.ally.value * 1.6 + 60
    ) {
      proposed = 'defend';
    } else if (
      s.advanceCost !== null &&
      s.gold >= s.advanceCost * (s.laneAdvantage >= this.personality.pressureModeThreshold || s.enemyBaseHpRatio <= 0.6 ? 0.45 : 0.58) &&
      s.laneAdvantage > -120
    ) {
      proposed = 'tech';
    } else if (s.laneAdvantage >= this.personality.pressureModeThreshold || (s.enemyBaseHpRatio <= 0.6 && s.laneAdvantage >= 60)) {
      proposed = 'pressure';
    }

    if (proposed !== this.mode) {
      if (this.modeLock > 0) {
        this.modeLock -= 1;
        return this.mode;
      }
      this.log(`mode ${this.mode} -> ${proposed}`);
      this.mode = proposed;
      this.modeLock = 1;
    } else if (this.modeLock > 0) {
      this.modeLock -= 1;
    }
    return this.mode;
  }

  /**
   * Pinned at its own walls, a side that keeps buying units it cannot win with is lost.
   * Teching up under siege (bigger walls, a reforged turret, stronger units) is the way out,
   * so a disciplined commander saves behind its turrets once the next age is within reach.
   */
  private siegeTech(s: Snapshot): boolean {
    if (s.advanceCost === null || (!s.underPressure && s.enemyAgeIndex <= s.ageIndex)) {
      return false;
    }
    const defended = s.ally.total >= 3 || s.turretCount >= 1;
    if (!defended) {
      return false;
    }
    // Out-teched: more units of an older age only feed the enemy bounties. Save from the first coin, even pinned at
    // the Bastion floor, where the fortress cannot fall anyway.
    if (s.enemyAgeIndex > s.ageIndex && (s.baseHpRatio >= 0.3 || this.sim.isBastionActive())) {
      return true;
    }
    if (s.baseHpRatio < 0.3) {
      return false;
    }
    return s.enemyAgeIndex === s.ageIndex && s.gold >= s.advanceCost * (0.6 - this.difficulty.bankingDiscipline * 0.25);
  }

  private shouldBank(s: Snapshot): boolean {
    if (this.siegeTech(s)) {
      // Out-teched, every coin goes to the next age; otherwise a disciplined commander mostly saves.
      return s.enemyAgeIndex > s.ageIndex || this.rng() < 0.55 + this.difficulty.bankingDiscipline * 0.45;
    }
    if (s.advanceCost === null || s.underPressure || s.baseHpRatio < 0.5) {
      return false;
    }
    const discipline = this.difficulty.bankingDiscipline;
    const remaining = Math.max(0, s.advanceCost - s.gold);
    const near = remaining <= s.advanceCost * (0.35 + discipline * 0.45);
    const ageBehind = s.enemyAgeIndex > s.ageIndex;
    const winning = s.laneAdvantage >= this.personality.pressureModeThreshold + 30 || s.ally.value > s.enemy.value * 1.5 + 40;
    const overcommitted = s.atCap || s.queueCount >= 3 || s.ally.total >= Math.max(9, s.enemy.total + 4);
    // A long, even war is won by the side that techs first: save once Siege Fervor builds.
    const stale = this.sim.fervorStacks >= 2 && s.laneAdvantage > -260;
    return (near || ageBehind || winning || overcommitted || stale) && this.rng() < 0.55 + discipline * 0.45;
  }

  private repeatPenalty(kind: ActionKind): number {
    const count = this.recentActions.filter((entry) => entry === kind).length;
    return (this.recentActions[0] === kind ? 14 : 0) + count * 6;
  }

  private selectFrontliner(roster: UnitDefinition[], s: Snapshot): UnitDefinition | undefined {
    const pool = roster.filter((unit) => FRONTLINE.includes(unit.unitClass));
    return this.bestBy(pool, (unit) => {
      const tank = unit.maxHp / Math.max(1, unit.cost);
      return this.unitPower(unit) * 0.6 + tank * (this.mode === 'defend' ? 9 : 4) - unit.cost * 0.12 + this.counterBonus(unit, s);
    });
  }

  private selectRanged(roster: UnitDefinition[], s: Snapshot): UnitDefinition | undefined {
    const pool = roster.filter((unit) => !FRONTLINE.includes(unit.unitClass));
    return this.bestBy(pool, (unit) => {
      const dps = (unit.damage * 1000) / unit.attackIntervalMs;
      return dps * 2.2 + unit.attackRange * 0.05 - unit.cost * 0.1 + this.counterBonus(unit, s);
    });
  }

  private counterBonus(unit: UnitDefinition, s: Snapshot): number {
    return (this.counterScore(unit, s.enemy) - 1) * 140 * this.difficulty.counterAwareness;
  }

  private selectCounter(roster: UnitDefinition[], s: Snapshot): UnitDefinition | undefined {
    if (s.enemy.total === 0) {
      return undefined;
    }
    return this.bestBy(roster, (unit) => this.counterScore(unit, s.enemy) * 100 - unit.cost * 0.05);
  }

  private bestBy<T>(items: T[], score: (item: T) => number): T | undefined {
    let best: T | undefined;
    let bestScore = -Infinity;
    for (const item of items) {
      const value = score(item);
      if (value > bestScore) {
        best = item;
        bestScore = value;
      }
    }
    return best;
  }

  private scoreCandidate(candidate: Candidate, s: Snapshot, mode: StrategyMode, bank: boolean): number {
    let score = MODE_WEIGHTS[mode][candidate.kind] - this.repeatPenalty(candidate.kind);
    const lane = s.laneAdvantage;
    const hpRisk = (1 - s.baseHpRatio) * 130;
    const frontlineNeed = Math.max(0, s.enemy.frontline - s.ally.frontline);
    const rangedNeed = Math.max(0, s.ally.frontline - s.ally.ranged - 1);
    const relicPush = s.relicOwner !== this.side && Math.abs(lane) < 260 ? 22 * this.difficulty.relicAwareness : 0;
    const isSpawn = candidate.kind.startsWith('spawn_');

    switch (candidate.kind) {
      case 'advance_age': {
        if (s.advanceCost !== null) {
          score += s.gold >= s.advanceCost ? 110 : -70;
        }
        score += s.enemyAgeIndex > s.ageIndex ? 55 : 0;
        score += lane > 120 ? 24 : lane < -120 ? -32 : 6;
        // Under siege, advancing is a defence (walls grow, the fortress turret is reforged) unless already ahead.
        // Falling behind in age is the worst place to be: catching up is discounted and always worth it.
        const behind = s.enemyAgeIndex > s.ageIndex;
        score -= s.underPressure ? (behind ? -60 : s.enemyAgeIndex >= s.ageIndex && s.baseHpRatio >= 0.3 ? -20 : 70) : 0;
        score -= s.baseHpRatio < 0.3 && !behind ? 45 : 0;
        score += behind ? 40 * (s.enemyAgeIndex - s.ageIndex) : 0;
        score += bank ? 90 : 0;
        score += s.relicOwner === this.side ? 14 : 0;
        if (s.nextRosterPower !== null) {
          score += Math.min(60, (s.nextRosterPower - s.rosterPower) * 0.08);
        }
        break;
      }
      case 'upgrade_turret': {
        const plan = candidate.fortify;
        const ratio = plan ? plan.gain / Math.max(12, s.turretPower) : 0;
        score += Math.min(70, ratio * 80) + frontlineNeed * 14 + hpRisk;
        score += s.underPressure ? 40 : -6;
        score += s.enemyTurretPower > s.turretPower * 1.4 ? 10 : 0;
        score -= plan?.op === 'unlock' ? 8 : 0;
        // A growing fortress is part of every plan: aim for about one more turret per age.
        const desiredTurrets = this.desiredTurrets(s.ageIndex, s.baseHpRatio);
        const deficit = Math.max(0, desiredTurrets - s.turretCount);
        const expands = plan?.op === 'build' || plan?.op === 'unlock';
        score += (expands ? deficit * 34 : 0) * this.personality.defenseFocus;
        score += plan?.op === 'replace' ? 22 : plan?.op === 'upgrade' ? 12 : 0;
        // Saving for the next age comes first unless the walls are under threat or badly under-built.
        score -= bank && !s.underPressure ? (expands && deficit >= 1 ? 40 : 95) : 0;
        if (s.advanceCost !== null && s.gold >= s.advanceCost * 0.8 && !s.underPressure) {
          score -= 50;
        }
        break;
      }
      case 'spawn_frontline':
        score += candidate.primary ? this.counterBonus(candidate.primary, s) * 0.5 : 0;
        score += frontlineNeed * 28 + (s.underPressure ? 34 : 0) + (lane < -80 ? 22 : 0);
        score += this.lastSpawnRole === 'ranged' ? 12 : 0;
        break;
      case 'spawn_ranged':
        score += candidate.primary ? this.counterBonus(candidate.primary, s) * 0.5 : 0;
        score += rangedNeed * 22 + (lane > 80 ? 16 : 0);
        score -= s.underPressure && s.ally.frontline < s.enemy.frontline ? 40 : 0;
        score += this.lastSpawnRole === 'frontline' ? 12 : 0;
        break;
      case 'spawn_counter':
        score += candidate.primary ? this.counterBonus(candidate.primary, s) : 0;
        score += s.enemy.total >= 3 ? 14 : -30;
        break;
      case 'spawn_duo':
        score += frontlineNeed > 0 || rangedNeed > 0 ? 28 : 10;
        score += s.underPressure ? 16 : 0;
        break;
      case 'spawn_cheapest':
        score += s.underPressure ? 14 : 0;
        score += s.gold < (s.advanceCost ?? Infinity) * 0.2 ? 8 : 0;
        break;
      case 'unlock_elite': {
        const elite = candidate.elite;
        if (!elite) {
          return -Infinity;
        }
        // Worth it once the economy is rolling and not when the next age is about to be bought.
        score += Math.min(50, this.unitPower(elite) / Math.max(1, s.rosterPower) * 18);
        score -= s.underPressure ? 60 : 0;
        score -= bank ? 120 : 0;
        score -= s.enemyAgeIndex > s.ageIndex ? 90 : 0;
        if (s.advanceCost !== null && s.gold < s.advanceCost + (candidate.cost ?? 0)) {
          score -= 40;
        }
        break;
      }
      case 'hold': {
        if (s.advanceCost !== null) {
          const remaining = s.advanceCost - s.gold;
          score += remaining > 0 && remaining <= s.advanceCost * 0.4 ? (mode === 'tech' ? 56 : 26) : remaining <= 0 ? -40 : 0;
        }
        score -= s.underPressure && !bank ? 70 : 0;
        score += bank ? 70 : 0;
        // Never sit on a pile of gold with an empty field (unless saving to catch up an age behind).
        score -= s.ally.total === 0 && !(bank && s.enemyAgeIndex > s.ageIndex) ? 80 : 0;
        score += s.atCap ? 60 : 0;
        break;
      }
      default:
        break;
    }

    if (isSpawn) {
      score -= s.atCap ? 400 : 0;
      score += relicPush;
      score -= bank ? (this.siegeTech(s) && (s.ally.total >= 3 || s.enemyAgeIndex > s.ageIndex) ? 260 : 120) : 0;
      // An age behind and saving: units of the old age only feed the enemy's bounties, so spend only the surplus.
      if (bank && s.enemyAgeIndex > s.ageIndex && s.advanceCost !== null && s.gold - candidate.cost < s.advanceCost) {
        score -= 1000;
      }
      score -= s.queueCount >= s.queueLimit - 1 ? 60 : s.queueCount * 8;
      score *= this.personality.aggression;
    } else if (candidate.kind === 'advance_age') {
      score *= this.personality.techFocus;
    } else if (candidate.kind === 'upgrade_turret') {
      score *= this.personality.defenseFocus;
    } else if (candidate.kind === 'hold') {
      score *= this.personality.holdPreference;
    }

    if (candidate.cost > 0) {
      score += s.gold >= candidate.cost ? 12 : -160;
      score -= candidate.cost / Math.max(1, s.income) * 0.6;
    }

    // Short lookahead: favour actions that improve projected lane control.
    const projectedPower =
      (candidate.primary ? this.unitPower(candidate.primary) : 0) + (candidate.secondary ? this.unitPower(candidate.secondary) : 0);
    const normalisedPower = projectedPower / Math.max(1, s.rosterPower);
    score += normalisedPower * (s.underPressure ? 18 : 9);

    return score;
  }

  private makeDecision(): void {
    this.decisions += 1;
    const s = this.snapshot();
    const mode = this.pickMode(s);
    const bank = this.shouldBank(s);
    const fullRoster = this.sim.getRoster(this.side);
    const roster = fullRoster.filter((unit) => this.sim.isUnitUnlocked(this.side, unit.id));
    const frontliner = this.selectFrontliner(roster, s);
    const ranged = this.selectRanged(roster, s);
    const counter = this.selectCounter(roster, s);
    const cheapest = [...roster].sort((a, b) => a.cost - b.cost)[0];

    const candidates: Candidate[] = [{ kind: 'hold', label: 'Hold', cost: 0, score: 0 }];
    if (s.advanceCost !== null) {
      candidates.push({ kind: 'advance_age', label: 'Advance', cost: s.advanceCost, score: 0 });
    }
    if (s.fortify) {
      candidates.push({ kind: 'upgrade_turret', label: s.fortify.label, cost: s.fortify.cost, fortify: s.fortify, score: 0 });
    }
    if (frontliner) {
      candidates.push({ kind: 'spawn_frontline', label: frontliner.name, cost: frontliner.cost, primary: frontliner, score: 0 });
    }
    if (ranged) {
      candidates.push({ kind: 'spawn_ranged', label: ranged.name, cost: ranged.cost, primary: ranged, score: 0 });
    }
    if (counter) {
      candidates.push({ kind: 'spawn_counter', label: `Counter ${counter.name}`, cost: counter.cost, primary: counter, score: 0 });
    }
    if (frontliner && ranged) {
      candidates.push({
        kind: 'spawn_duo',
        label: `${frontliner.name}+${ranged.name}`,
        cost: frontliner.cost + ranged.cost,
        primary: frontliner,
        secondary: ranged,
        score: 0,
      });
    }
    if (cheapest) {
      candidates.push({ kind: 'spawn_cheapest', label: cheapest.name, cost: cheapest.cost, primary: cheapest, score: 0 });
    }
    const lockedElite = fullRoster.find((unit) => unit.elite && !this.sim.isUnitUnlocked(this.side, unit.id));
    if (lockedElite?.elite) {
      candidates.push({ kind: 'unlock_elite', label: `Unlock ${lockedElite.name}`, cost: lockedElite.elite.unlockCost, elite: lockedElite, score: 0 });
    }

    for (const candidate of candidates) {
      candidate.score = this.scoreCandidate(candidate, s, mode, bank);
    }
    const ranked = candidates.sort((a, b) => b.score - a.score);
    const affordable = ranked.filter((candidate) => candidate.cost <= s.gold);

    let ordered = affordable;
    if (affordable.length > 1 && this.rng() < this.difficulty.mistakeChance) {
      const pick = affordable[Math.floor(this.rng() * affordable.length)]!;
      ordered = [pick, ...affordable.filter((candidate) => candidate !== pick)];
    }

    for (const candidate of ordered) {
      if (this.execute(candidate)) {
        this.recentActions.unshift(candidate.kind);
        this.recentActions.length = Math.min(this.recentActions.length, 5);
        this.log(`#${this.decisions} ${mode}${bank ? '/bank' : ''}: ${candidate.label} (${candidate.score.toFixed(0)})`);
        return;
      }
    }
  }

  private execute(candidate: Candidate): boolean {
    const sim = this.sim;
    switch (candidate.kind) {
      case 'advance_age':
        return sim.advanceAge(this.side);
      case 'unlock_elite':
        return candidate.elite ? sim.unlockElite(this.side, candidate.elite.id) === 'ok' : false;
      case 'upgrade_turret': {
        const plan = candidate.fortify;
        if (!plan) {
          return false;
        }
        switch (plan.op) {
          case 'build':
            return sim.buildTurret(this.side, plan.slot, plan.typeId!) === 'ok';
          case 'upgrade':
            return sim.upgradeTurretAt(this.side, plan.slot) === 'ok';
          case 'unlock':
            return sim.unlockTurretSlot(this.side) === 'ok';
          case 'replace': {
            const def = sim.config.turrets[plan.typeId!]!;
            if (sim.sides[this.side].gold + sim.getSellValue(this.side, plan.slot) < def.buildCost) {
              return false;
            }
            sim.sellTurret(this.side, plan.slot);
            return sim.buildTurret(this.side, plan.slot, def.id) === 'ok';
          }
          default:
            return false;
        }
      }
      case 'hold':
        return true;
      case 'spawn_duo': {
        if (!candidate.primary || sim.queueUnit(this.side, candidate.primary.id) !== 'queued') {
          return false;
        }
        this.lastSpawnRole = 'frontline';
        if (candidate.secondary && sim.queueUnit(this.side, candidate.secondary.id) === 'queued') {
          this.lastSpawnRole = 'ranged';
        }
        return true;
      }
      default: {
        if (!candidate.primary) {
          return false;
        }
        const ok = sim.queueUnit(this.side, candidate.primary.id) === 'queued';
        if (ok) {
          this.lastSpawnRole = FRONTLINE.includes(candidate.primary.unitClass) ? 'frontline' : 'ranged';
        }
        return ok;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Doctrines
  // ---------------------------------------------------------------------------

  private handleDoctrine(): void {
    const state = this.sim.sides[this.side];
    if (!state.pendingDoctrine) {
      this.doctrineDecisionAtMs = null;
      return;
    }
    if (this.doctrineDecisionAtMs === null) {
      this.doctrineDecisionAtMs = this.sim.timeMs + this.difficulty.abilityReactionMs + 600;
      return;
    }
    if (this.sim.timeMs < this.doctrineDecisionAtMs) {
      return;
    }
    const s = this.snapshot();
    const frontlineShare = s.ally.total > 0 ? s.ally.frontline / s.ally.total : 0.5;
    const scores: Record<DoctrineId, number> = {
      vanguard: 1 + frontlineShare * 0.6 + (s.underPressure ? 0.3 : 0),
      arcane: 0.75 + this.difficulty.abilityUseChance * 0.55 + (state.doctrines.includes('arcane') ? 0.15 : 0),
      siege: 0.7 + Math.max(0, s.laneAdvantage) / 500 + (1 - s.enemyBaseHpRatio) * 0.8,
    };
    const noise = (1 - this.difficulty.counterAwareness) * 0.6;
    let best: DoctrineId = 'vanguard';
    let bestScore = -Infinity;
    for (const id of Object.keys(scores) as DoctrineId[]) {
      const value = scores[id] + this.rng() * noise;
      if (value > bestScore) {
        best = id;
        bestScore = value;
      }
    }
    if (this.sim.chooseDoctrine(this.side, best)) {
      this.log(`doctrine ${best}`);
    }
  }

  // ---------------------------------------------------------------------------
  // Echo commands
  // ---------------------------------------------------------------------------

  private findChronoTarget(): { x: number; value: number } | null {
    const enemySide = otherSide(this.side);
    const radius = this.sim.config.echo.abilities.chrono_strike.radiusPx;
    const delaySec = this.sim.config.echo.abilities.chrono_strike.delayMs / 1000;
    const enemies = this.sim.units.filter((unit) => unit.alive && unit.side === enemySide);
    let best: { x: number; value: number } | null = null;
    for (const anchor of enemies) {
      const predictedX = anchor.x + anchor.vx * delaySec;
      let value = 0;
      let count = 0;
      for (const other of enemies) {
        if (Math.abs(other.x + other.vx * delaySec - predictedX) <= radius * 0.85) {
          value += other.spectral ? 15 : other.def.cost;
          count += 1;
        }
      }
      if (count >= 2 && (best === null || value > best.value)) {
        best = { x: predictedX, value };
      }
    }
    return best;
  }

  private evaluateAbility(ability: AbilityId): { ok: boolean; targetX?: number } {
    const sim = this.sim;
    const side = this.side;
    const status = sim.getAbilityStatus(side, ability);
    if (!status.ready) {
      return { ok: false };
    }
    const s = this.snapshot();
    const dir = sideDirection(side);
    const front = sim.getFrontX(side);
    const allies = sim.units.filter((unit) => unit.alive && unit.side === side);
    const engaged = allies.filter((unit) => sim.timeMs - unit.lastAttackAtMs < 1500).length;
    const enemyValueNearFront = sim.units
      .filter((unit) => unit.alive && unit.side !== side && Math.abs(unit.x - front) < 300)
      .reduce((sum, unit) => sum + unit.def.cost, 0);
    const avgCost = this.rosterPower(sim.getRoster(side)) > 0
      ? sim.getRoster(side).reduce((sum, unit) => sum + unit.cost, 0) / sim.getRoster(side).length
      : 50;
    const echoRich = s.echo >= 85;

    switch (ability) {
      case 'chrono_strike': {
        const target = this.findChronoTarget();
        if (target && (target.value >= avgCost * 2.6 || (echoRich && target.value >= avgCost * 1.6))) {
          return { ok: true, targetX: target.x };
        }
        return { ok: false };
      }
      case 'aegis':
        return { ok: (engaged >= 3 && enemyValueNearFront >= avgCost * 2.5) || (s.underPressure && engaged >= 2) || (echoRich && engaged >= 2) };
      case 'rally': {
        const nearFront = allies.filter((unit) => Math.abs(unit.x - front) < 300).length;
        const pushing = (front - sim.getBaseX(side)) * dir > sim.config.meta.worldWidth * 0.5;
        return { ok: nearFront >= 4 && (engaged >= 2 || pushing) };
      }
      case 'ancestral_echo':
        return { ok: s.underPressure || (echoRich && Math.abs(s.laneAdvantage) < 260) || (engaged >= 3 && s.laneAdvantage < -80) };
      default:
        return { ok: false };
    }
  }

  /** Surplus gold becomes Veteran Drills: when the army is at its cap or the treasury overflows. */
  private considerDrills(): void {
    const sim = this.sim;
    const side = this.side;
    const cost = sim.getDrillCost(side);
    if (cost === null) {
      return;
    }
    const state = sim.sides[side];
    const advance = sim.getAdvanceCost(side);
    const reserve = (advance !== null && sim.getAdvanceGateRemainingMs(side) < 25_000 ? advance : 0) + 150;
    const atCap = sim.getPopulation(side) + state.queue.length >= sim.config.meta.populationCap;
    if (state.gold - cost >= reserve && (atCap || state.gold >= cost * 2.2)) {
      sim.buyDrill(side);
    }
  }

  private handleAbilities(): void {
    const order: AbilityId[] = ['chrono_strike', 'aegis', 'ancestral_echo', 'rally'];
    const pending = this.pendingAbility;
    if (pending) {
      if (this.sim.timeMs < pending.readyAtMs) {
        return;
      }
      this.pendingAbility = null;
      const evaluation = this.evaluateAbility(pending.ability);
      if (evaluation.ok && this.rng() < this.difficulty.abilityUseChance) {
        const result = this.sim.castAbility(this.side, pending.ability, evaluation.targetX);
        if (result === 'ok') {
          this.log(`echo ${pending.ability}${evaluation.targetX !== undefined ? ` @${Math.round(evaluation.targetX)}` : ''}`);
        }
      }
      return;
    }

    for (const ability of order) {
      if (this.evaluateAbility(ability).ok) {
        this.pendingAbility = { ability, readyAtMs: this.sim.timeMs + this.difficulty.abilityReactionMs * (0.7 + this.rng() * 0.6) };
        return;
      }
    }
  }
}
