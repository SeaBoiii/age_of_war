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
  /** count: totems kept up at once; redeploySec: delay before replacing an expired one (needs count > 1). */
  deploy?: { unit: string; afterDistancePx: number; lifetimeSec: number; count?: number; redeploySec?: number };
  /** target: 'backline' dives ranged and siege units; 'wounded' blinks to the most wounded enemy in reach. */
  phaseStep?: { everySec: number; searchRangePx: number; invulnerableSec: number; target?: 'backline' | 'wounded' };
  execute?: { thresholdPct: number; damageMultiplier: number };
  lifesteal?: { ratio: number };
  debuffImmune?: boolean;
  lifetimeSec?: number;
  /** Projectile impacts leave burning ground: enemies inside burn for dpsRatio x the hit damage per second. */
  burnGround?: { durationSec: number; dpsRatio: number; radius: number };
  /** Hexed enemies also burn for dpsRatio x the hit damage per second while the hex lasts. */
  hexBurn?: { dpsRatio: number };
  /** Cleaving strikes root their targets in place. */
  rootOnCleave?: { durationSec: number };
}

/** An elite unit must be unlocked (once per age) before it can be recruited; it fields these upgraded stats. */
export interface RawEliteConfig {
  unlockCost: number;
  /** Recruit cost once unlocked (replaces the base cost). */
  cost: number;
  hpMult: number;
  damageMult: number;
  abilityName: string;
  abilityText: string;
  /** Painted icon name in public/assets/ui/art (without extension). */
  icon: string;
  /** Abilities added to (or replacing) the base unit's abilities. */
  abilities?: RawUnitAbilities;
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
  elite?: RawEliteConfig;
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
  /** Catch-up for the listed sides only while they are behind in ages: an immediate discount, then the price falls
   *  further over decaySec after the age's gate opened, never below minCostFraction of the listed price. */
  ageCatchUp?: { sides: Array<'player' | 'ai'>; behindDiscount: number; decaySec: number; minCostFraction: number };
  /** Ranks (units stand several abreast) and formations (bonuses for groups of allies fighting together). */
  formations?: RawFormationsConfig;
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
  /** Comeback rule: richer bounties when defending at home. */
  catchUp?: { homeBountyBonus: number; homeZoneRatio: number };
  fortressDamageByClass: Record<RawUnitClass, number>;
  turretDamageVsClass: Partial<Record<RawUnitClass, number>>;
  /** Fortress turret slots: how many start unlocked, the hard cap and the price of each extra slot. */
  turretSlots: { initial: number; max: number; unlockCosts: number[]; sellRefund: number };
}

export interface RawFormationsConfig {
  /** Depth rows ground units march in; allies block only allies in their own rank. */
  ranks: number;
  rankSpacingPx: number;
  rankSwitchCooldownSec: number;
  /** Allies within linkPx of each other (along the lane) form one group. */
  linkPx: number;
  /** Group size for a formation, and for its stronger (grand) tier. */
  minUnits: number;
  grandUnits: number;
  tickSec: number;
  /** Bonus pairs are [formation, grand formation]. */
  shieldWall: { minGuards: number; damageTaken: [number, number] };
  volleyLine: { minRanged: number; minMelee: number; attackSpeed: [number, number] };
  spearhead: { minRaiders: number; damage: [number, number]; moveSpeed: [number, number] };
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
