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

export interface RawTurretConfig {
  id: string;
  displayName: string;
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
  turret: RawTurretConfig;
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
  worldWidth: number;
  laneY: number;
  playerBaseX: number;
  aiBaseX: number;
  baseTouchRangePx: number;
  spawnOffsetPx: number;
  minUnitSpacingPx: number;
  flyingHeightPx: number;
  doctrineAges: number[];
  lateGame: {
    startSec: number;
    stackEverySec: number;
    fortressDamageBonusPerStack: number;
    turretDamagePenaltyPerStack: number;
    /** Unit-vs-unit damage bonus per stack, so evenly matched armies cannot hold forever. */
    unitDamageBonusPerStack?: number;
    /** Shield, barrier and regeneration penalty per stack (floored at 20%). */
    sustainPenaltyPerStack?: number;
    maxStacks: number;
  };
  lastStand: { hpThreshold: number; cooldownSec: number; defenders: number; lifetimeSec: number };
  fortressDamageByClass: Record<RawUnitClass, number>;
  turretDamageVsClass: Partial<Record<RawUnitClass, number>>;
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
