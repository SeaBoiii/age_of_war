/**
 * Runtime definitions shared by the simulation, the renderer, the UI and the
 * benchmark. Nothing in this file depends on Phaser so it can run headless.
 */

export const AGE_IDS = ['hearth', 'arcane', 'beast', 'runeforge', 'astral'] as const;
export type AgeId = (typeof AGE_IDS)[number];

export type Side = 'player' | 'ai';

export const UNIT_IDS = [
  'militia_swordsman',
  'hedge_archer',
  'pike_guard',
  'ward_acolyte',
  'battlemage',
  'hexer',
  'wolf_rider',
  'treant',
  'wyvern_skirmisher',
  'runic_golem',
  'rune_gunner',
  'siege_artificer',
  'sentry_totem',
  'portal_knight',
  'starcaller',
  'void_reaper',
  'firepot_thrower',
  'spellblade',
  'spirit_shaman',
  'gyrocopter',
  'comet_lancer',
] as const;
export type UnitId = (typeof UNIT_IDS)[number];

export type UnitClass = 'light' | 'heavy' | 'ranged' | 'cavalry' | 'flying' | 'siege' | 'support' | 'magic';

export const UNIT_CLASS_LABELS: Record<UnitClass, string> = {
  light: 'Light Infantry',
  heavy: 'Heavy Infantry',
  ranged: 'Ranged',
  cavalry: 'Cavalry',
  flying: 'Flying',
  siege: 'Siege',
  support: 'Support',
  magic: 'Magical',
};

export type ProjectileStyle =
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

export type ProjectilePath = 'arc' | 'direct' | 'instant';

export interface ProjectileDefinition {
  style: ProjectileStyle;
  path: ProjectilePath;
  speed: number;
  hitRadius: number;
  pierce: number;
  pierceDamageRatio: number;
  splashRadius: number;
  splashFalloff: number;
}

export interface UnitAbilities {
  barrierPulse?: { amount: number; radius: number; everyMs: number; maxShield: number };
  procEveryN?: { n: number; damageMultiplier: number };
  hex?: {
    durationMs: number;
    attackSpeedMultiplier: number;
    moveSpeedMultiplier: number;
    damageTakenMultiplier: number;
    radius: number;
  };
  charge?: { idleMs: number; damageMultiplier: number; knockbackPx: number };
  regen?: { percentPerSec: number; afterMs: number };
  cleave?: { everyNth: number; radius: number; damageRatio: number };
  deploy?: { unit: UnitId; afterDistancePx: number; lifetimeMs: number; count: number; redeployMs: number };
  phaseStep?: { everyMs: number; searchRangePx: number; invulnerableMs: number; target: 'backline' | 'wounded' };
  execute?: { threshold: number; damageMultiplier: number };
  lifesteal?: { ratio: number };
  debuffImmune?: boolean;
  burnGround?: { durationMs: number; dpsRatio: number; radius: number };
  hexBurn?: { dpsRatio: number };
  rootOnCleave?: { durationMs: number };
}

/** Elite units must be unlocked (once per age) before they can be recruited; their stats are the upgraded ones. */
export interface EliteDefinition {
  unlockCost: number;
  /** Recruit cost before the upgrade (for the Codex). */
  baseCost: number;
  abilityName: string;
  abilityText: string;
  icon: string;
}

export type FormationId = 'shield_wall' | 'volley_line' | 'spearhead';
export const FORMATION_IDS: FormationId[] = ['shield_wall', 'volley_line', 'spearhead'];
export const FORMATION_LABELS: Record<FormationId, string> = {
  shield_wall: 'Shield Wall',
  volley_line: 'Volley Line',
  spearhead: 'Spearhead',
};

export interface FormationsDefinition {
  ranks: number;
  rankSpacingPx: number;
  rankSwitchCooldownMs: number;
  linkPx: number;
  minUnits: number;
  grandUnits: number;
  tickMs: number;
  shieldWall: { minGuards: number; damageTaken: [number, number] };
  volleyLine: { minRanged: number; minMelee: number; attackSpeed: [number, number] };
  spearhead: { minRaiders: number; damage: [number, number]; moveSpeed: [number, number] };
}

export interface UnitDefinition {
  id: UnitId;
  name: string;
  role: string;
  unitClass: UnitClass;
  age: AgeId;
  ageIndex: number;
  cost: number;
  spawnMs: number;
  maxHp: number;
  damage: number;
  attackIntervalMs: number;
  windupMs: number;
  attackRange: number;
  moveSpeed: number;
  bodyWidth: number;
  heightPx: number;
  bounty: number;
  tags: string[];
  isRanged: boolean;
  isFlying: boolean;
  isStationary: boolean;
  hidden: boolean;
  projectile?: ProjectileDefinition;
  abilities: UnitAbilities;
  elite?: EliteDefinition;
}

export interface TurretLevelDefinition {
  label: string;
  fullLabel: string;
  upgradeCost: number | null;
  damage: number;
  attackIntervalMs: number;
  range: number;
  pierce: number;
  splashRadius: number;
  chain: number;
  knockbackPx: number;
  slow?: { durationMs: number; moveSpeedMultiplier: number };
}

export type TurretRole = 'marksman' | 'barrage' | 'rapid';

export const TURRET_ROLE_LABELS: Record<TurretRole, string> = {
  marksman: 'Marksman',
  barrage: 'Barrage',
  rapid: 'Rapid fire',
};

export interface TurretDefinition {
  id: string;
  name: string;
  role: TurretRole;
  description: string;
  age: AgeId;
  ageIndex: number;
  /** Index of this turret within its age (0..n-1); lines of the same index form an upgrade path across ages. */
  line: number;
  buildCost: number;
  aim: 'direct' | 'lob' | 'none';
  targeting: 'nearest' | 'cluster' | 'air';
  canHitFlying: boolean;
  bonusVs: Partial<Record<UnitClass, number>>;
  projectile: ProjectileDefinition;
  levels: TurretLevelDefinition[];
}

/** A turret platform on the fortress: x toward the enemy and height above the lane, in world pixels. */
export interface TurretSlotPosition {
  x: number;
  h: number;
}

export interface AgeDefinition {
  id: AgeId;
  index: number;
  label: string;
  fullName: string;
  tagline: string;
  /** Cost to advance from this age to the next one (null on the final age). */
  advanceCost: number | null;
  passiveIncome: number;
  fortressMaxHp: number;
  unitRoster: UnitId[];
  turrets: TurretDefinition[];
  turretSlots: TurretSlotPosition[];
  accentColor: string;
}

export type AbilityId = 'rally' | 'aegis' | 'ancestral_echo' | 'chrono_strike';
export const ABILITY_IDS: AbilityId[] = ['rally', 'aegis', 'ancestral_echo', 'chrono_strike'];

export interface AbilityDefinition {
  id: AbilityId;
  name: string;
  hotkey: string;
  cost: number;
  cooldownMs: number;
  description: string;
  durationMs: number;
  radiusPx: number;
  moveSpeedBonus: number;
  attackSpeedBonus: number;
  targets: number;
  barrierByAge: number[];
  damageByAge: number[];
  delayMs: number;
  slow?: { durationMs: number; multiplier: number };
  summonsByAge: Array<{ unit: UnitId; count: number; statScale: number; lifetimeMs: number }>;
  requiresTarget: boolean;
}

export interface EchoDefinition {
  max: number;
  start: number;
  perKill: number;
  perKillSameOrHigherAge: number;
  perEngagedUnitPerSec: number;
  maxEngagedPerSec: number;
  perFortressDamagePct: number;
  onAdvance: number;
  globalLockoutMs: number;
  abilities: Record<AbilityId, AbilityDefinition>;
}

export interface RelicDefinition {
  x: number;
  radiusPx: number;
  captureRatePerSec: number;
  extraUnitRateBonus: number;
  maxRatePerSec: number;
  incomeBonusRatio: number;
  echoPerSec: number;
  surgeEveryMs: number;
  surgeShieldRatio: number;
}

export type DoctrineId = 'vanguard' | 'arcane' | 'siege';

export interface DoctrineDefinition {
  id: DoctrineId;
  name: string;
  summary: string;
  tradeoff: string;
  frontlineHpMult: number;
  backlineDamageMult: number;
  echoCostMult: number;
  echoPotencyMult: number;
  echoGainMult: number;
  turretDamageMult: number;
  fortressDamageMult: number;
  siegeDamageMult: number;
  turretRangeBonus: number;
  allHpMult: number;
}

export type DifficultyId = 'casual' | 'normal' | 'veteran' | 'nightmare';
export const DIFFICULTY_IDS: DifficultyId[] = ['casual', 'normal', 'veteran', 'nightmare'];

export interface DifficultyDefinition {
  id: DifficultyId;
  name: string;
  description: string;
  decisionIntervalMs: number;
  mistakeChance: number;
  counterAwareness: number;
  abilityUseChance: number;
  abilityReactionMs: number;
  incomeMultiplier: number;
  bankingDiscipline: number;
  relicAwareness: number;
  fortifyDrive: number;
}

export interface GameMeta {
  version: string;
  baseFortressHp: number;
  startGold: number;
  killBountyRatio: number;
  maxQueue: number;
  populationCap: number;
  worldWidth: number;
  laneY: number;
  playerBaseX: number;
  aiBaseX: number;
  baseTouchRangePx: number;
  spawnOffsetPx: number;
  minUnitSpacingPx: number;
  flyingHeightPx: number;
  doctrineAges: number[];
  ageWard: { startMultiplier: number; fullAtMs: number };
  ageGatesMs: number[];
  bastion: { untilMs: number; floorRatio: number };
  ageCatchUp: { sides: Side[]; behindDiscount: number; decayMs: number; minCostFraction: number };
  formations: FormationsDefinition;
  drills: { maxRanks: number; baseCost: number; costGrowth: number; damagePerRank: number; hpPerRank: number };
  lateGame: {
    startMs: number;
    stackEveryMs: number;
    fortressDamageBonusPerStack: number;
    turretDamagePenaltyPerStack: number;
    unitDamageBonusPerStack: number;
    sustainPenaltyPerStack: number;
    incomeBonusPerStack: number;
    momentumPerStack: number;
    maxStacks: number;
  };
  lastStand: { hpThreshold: number; cooldownMs: number; defenders: number; lifetimeMs: number };
  catchUp: { homeBountyBonus: number; homeZoneRatio: number };
  fortressDamageByClass: Record<UnitClass, number>;
  turretDamageVsClass: Record<UnitClass, number>;
  turretSlots: { initial: number; max: number; unlockCosts: number[]; sellRefund: number };
}

export interface ResolvedGameConfig {
  meta: GameMeta;
  counters: Record<UnitClass, Record<UnitClass, number>>;
  echo: EchoDefinition;
  relic: RelicDefinition;
  doctrines: Record<DoctrineId, DoctrineDefinition>;
  difficulties: Record<DifficultyId, DifficultyDefinition>;
  ages: AgeDefinition[];
  units: Record<UnitId, UnitDefinition>;
  /** Every turret type of every age, by id. */
  turrets: Record<string, TurretDefinition>;
}
