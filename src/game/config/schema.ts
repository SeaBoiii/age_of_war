/**
 * Raw (authoring) schema for `gameConfig.json`, version 2.
 *
 * Everything that affects balance lives in the JSON file so that tuning never
 * requires touching simulation code. `resolveConfig.ts` validates the raw data
 * and converts it into runtime definitions (milliseconds, derived values, ...).
 */

export type RawUnitClass =
  | 'light'
  | 'heavy'
  | 'ranged'
  | 'cavalry'
  | 'flying'
  | 'siege'
  | 'support'
  | 'magic';

export type RawProjectileStyle =
  | 'arrow'
  | 'bolt'
  | 'orb'
  | 'hex'
  | 'firebolt'
  | 'bullet'
  | 'bomb'
  | 'meteor'
  | 'harpoon'
  | 'cannonball'
  | 'beam'
  | 'spark';

export interface RawProjectileConfig {
  style: RawProjectileStyle;
  /** 'arc' projectiles fly a ballistic path to a predicted point, 'direct' fly straight and collide. */
  path: 'arc' | 'direct' | 'instant';
  speed: number;
  hitRadius?: number;
  pierce?: number;
  pierceDamageRatio?: number;
  splashRadius?: number;
  splashFalloff?: number;
}

export interface RawUnitAbilities {
  barrierPulse?: { amount: number; radius: number; everySec: number; maxShield: number };
  procEveryN?: { n: number; damageMultiplier: number };
  hex?: { durationSec: number; attackSpeedMultiplier: number; moveSpeedMultiplier: number; damageTakenMultiplier: number; radius: number };
  charge?: { idleSec: number; damageMultiplier: number; knockbackPx: number };
  regen?: { percentPerSec: number; afterSec: number };
  cleave?: { everyNth: number; radius: number; damageRatio: number };
  deploy?: { unit: string; afterDistancePx: number; lifetimeSec: number };
  phaseStep?: { everySec: number; searchRangePx: number; invulnerableSec: number };
  execute?: { thresholdPct: number; damageMultiplier: number };
  lifesteal?: { ratio: number };
  debuffImmune?: boolean;
  lifetimeSec?: number;
}

export interface RawUnitConfig {
  id: string;
  displayName: string;
  role: string;
  class: RawUnitClass;
  cost: number;
  spawnSec: number;
  hp: number;
  damage: number;
  attackRate: number;
  rangePx: number;
  speed: number;
  windupSec: number;
  bodyWidth: number;
  heightPx: number;
  tags?: string[];
  projectile?: RawProjectileConfig;
  abilities?: RawUnitAbilities;
  /** Not purchasable (deployables, summons). */
  hidden?: boolean;
}

export interface RawTurretLevel {
  label: string;
  /** Cost to upgrade *to* this level (null for Mk I). */
  cost: number | null;
  damage: number;
  attackRate: number;
  rangePx: number;
  pierce?: number;
  splashRadius?: number;
  chain?: number;
  slow?: { durationSec: number; moveSpeedMultiplier: number };
  knockbackPx?: number;
}

export type RawTurretRole = 'marksman' | 'barrage' | 'rapid';

export interface RawTurretConfig {
  id: string;
  displayName: string;
  /** marksman: long-range single target; barrage: lobbed splash (cannot hit flyers); rapid: fast fire, anti-air. */
  role: RawTurretRole;
  description: string;
  /** Gold to build this turret (Mk I) on an empty slot. */
  buildCost: number;
  /** How the head follows targets: rotates freely, lobs at a fixed high angle, or does not rotate. */
  aim: 'direct' | 'lob' | 'none';
  /** nearest: closest enemy; cluster: densest group; air: prefers flyers. */
  targeting: 'nearest' | 'cluster' | 'air';
  canHitFlying: boolean;
  /** Extra damage multipliers against unit classes (on top of meta.turretDamageVsClass). */
  bonusVs?: Partial<Record<RawUnitClass, number>>;
  projectile: RawProjectileConfig;
  levels: RawTurretLevel[];
}

export interface RawAgeConfig {
  id: string;
  index: number;
  displayName: string;
  tagline: string;
  /** Cost to advance from the previous age into this one (0 for the first age). */
  advanceCost: number;
  passiveIncome: number;
  fortressHpBonus: number;
  /** Three or more turret types the fortress can mount while in this age. */
  turrets: RawTurretConfig[];
  units: RawUnitConfig[];
}

export interface RawAbilityConfig {
  id: 'rally' | 'aegis' | 'ancestral_echo' | 'chrono_strike';
  displayName: string;
  hotkey: string;
  cost: number;
  cooldownSec: number;
  description: string;
  durationSec?: number;
  radiusPx?: number;
  moveSpeedBonus?: number;
  attackSpeedBonus?: number;
  targets?: number;
  barrierByAge?: number[];
  damageByAge?: number[];
  delaySec?: number;
  slow?: { durationSec: number; multiplier: number };
  summonsByAge?: Array<{ unit: string; count: number; statScale: number; lifetimeSec: number }>;
}

export interface RawEchoConfig {
  max: number;
  start: number;
  perKill: number;
  perKillSameOrHigherAge: number;
  perEngagedUnitPerSec: number;
  maxEngagedPerSec: number;
  perFortressDamagePct: number;
  onAdvance: number;
  globalLockoutSec: number;
  abilities: RawAbilityConfig[];
}

export interface RawRelicConfig {
  x: number;
  radiusPx: number;
  captureRatePerSec: number;
  extraUnitRateBonus: number;
  maxRatePerSec: number;
  incomeBonusRatio: number;
  echoPerSec: number;
  surgeEverySec: number;
  surgeShieldRatio: number;
}

export interface RawDoctrineConfig {
  id: 'vanguard' | 'arcane' | 'siege';
  displayName: string;
  summary: string;
  tradeoff: string;
  frontlineHpMult?: number;
  backlineDamageMult?: number;
  echoCostMult?: number;
  echoPotencyMult?: number;
  echoGainMult?: number;
  turretDamageMult?: number;
  fortressDamageMult?: number;
  siegeDamageMult?: number;
  turretRangeBonus?: number;
  allHpMult?: number;
}

export interface RawDifficultyConfig {
  id: 'casual' | 'normal' | 'veteran' | 'nightmare';
  displayName: string;
  description: string;
  decisionIntervalMs: number;
  mistakeChance: number;
  counterAwareness: number;
  abilityUseChance: number;
  abilityReactionMs: number;
  incomeMultiplier: number;
  bankingDiscipline: number;
  relicAwareness: number;
  /** How eagerly the AI grows its turret wall (1 = one more turret per age on top of two). */
  fortifyDrive?: number;
}

export interface RawGameConfigMeta {
  version: string;
  baseFortressHp: number;
  startGold: number;
  killBountyRatio: number;
  maxQueue: number;
  populationCap: number;
  /** Global multiplier on unit damage; tunes time-to-kill without editing every unit. */
  unitDamageScale: number;
  /** Global multipliers for every turret's damage and reach (balance knobs). */
  turretDamageScale?: number;
  turretRangeScale?: number;
  /** Multiplier on every turret Mk II/III upgrade price. */
  turretUpgradeCostScale?: number;
  worldWidth: number;
  /** Multiplier on every unit's march speed (the lane is long; armies should still meet briskly). */
  unitSpeedScale?: number;
  laneY: number;
  playerBaseX: number;
  aiBaseX: number;
  baseTouchRangePx: number;
  spawnOffsetPx: number;
  minUnitSpacingPx: number;
  flyingHeightPx: number;
  doctrineAges: number[];
  /** Ward of Ages: fortresses shrug off most siege damage early on, so every war climbs through the ages. */
  ageWard?: { startMultiplier: number; fullAtSec: number };
  /** Earliest match time (s) each later age can be reached: [age 2, age 3, age 4, age 5]. */
  ageGatesSec?: number[];
  /** Bastion of Ages: until this time a fortress cannot drop below floorRatio of its health. */
  bastion?: { untilSec: number; floorRatio: number };
  /** After an age's gate opens, its price falls to minCostFraction over decaySec (knowledge spreads). */
  ageDiffusion?: { decaySec: number; minCostFraction: number };
  /** Veteran Drills: a ranked gold sink. Each rank adds damage and health to every warrior. */
  drills?: { maxRanks: number; baseCost: number; costGrowth: number; damagePerRank: number; hpPerRank: number };
  lateGame: {
    startSec: number;
    stackEverySec: number;
    fortressDamageBonusPerStack: number;
    turretDamagePenaltyPerStack: number;
    /** Unit-vs-unit damage bonus per stack, so evenly matched armies cannot hold forever. */
    unitDamageBonusPerStack?: number;
    /** Shield, barrier and regeneration penalty per stack (floored at 20%). */
    sustainPenaltyPerStack?: number;
    /** Passive income bonus per stack: a long war funds the breakthrough. */
    incomeBonusPerStack?: number;
    /** Extra damage per stack for warriors fighting in the enemy's half of the lane (breaks long-lane stalemates). */
    momentumPerStack?: number;
    maxStacks: number;
  };
  lastStand: { hpThreshold: number; cooldownSec: number; defenders: number; lifetimeSec: number };
  /** Comeback rules: cheaper ages the enemy already reached, richer bounties when defending at home. */
  catchUp?: { advanceDiscountWhenBehind: number; homeBountyBonus: number; homeZoneRatio: number };
  fortressDamageByClass: Record<RawUnitClass, number>;
  turretDamageVsClass: Partial<Record<RawUnitClass, number>>;
  /** Fortress turret slots: how many start unlocked, the hard cap and the price of each extra slot. */
  turretSlots: { initial: number; max: number; unlockCosts: number[]; sellRefund: number };
}

export interface RawGameConfig {
  meta: RawGameConfigMeta;
  counters: Record<RawUnitClass, Partial<Record<RawUnitClass, number>>>;
  echo: RawEchoConfig;
  relic: RawRelicConfig;
  doctrines: RawDoctrineConfig[];
  difficulties: RawDifficultyConfig[];
  ages: RawAgeConfig[];
}
