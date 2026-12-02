import type {
  AbilityId,
  DifficultyId,
  DoctrineId,
  FormationId,
  ProjectilePath,
  ProjectileStyle,
  Side,
  UnitClass,
  UnitDefinition,
  UnitId,
} from '../types';

export type UnitActionState = 'advancing' | 'holding' | 'windup' | 'recover';

export interface SimUnit {
  uid: number;
  side: Side;
  def: UnitDefinition;
  alive: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  /** Vertical offset from the lane line (rank row plus a little jitter); the renderer sorts depth by it. */
  laneOffset: number;
  /** Depth row (0 = centre, 1 = back, 2 = front, ...); -1 for flyers. Allies only block allies in their own rank. */
  rank: number;
  rankCooldownMs: number;
  /** Formation this unit currently fights in (recomputed a few times a second), its tier (1, or 2 = grand) and
   *  whether it leads (is the front of) its group. */
  formation: FormationId | null;
  formationTier: number;
  formationLead: boolean;
  /** Burning: damage per second until burnUntilMs, from burnAttacker. */
  burnUntilMs: number;
  burnDps: number;
  burnTickMs: number;
  burnAttacker: AttackerInfo | null;
  /** Deployables: the unit that placed them. Deployers: time until they may place another. */
  ownerUid: number | null;
  deployTimerMs: number;
  hp: number;
  maxHp: number;
  damageMult: number;
  shield: number;
  shieldExpiresAtMs: number;
  /** Last time a barrier pulse landed on this unit: pulses from several supports do not stack. */
  lastBarrierAtMs: number;
  spectral: boolean;
  /** 'echo' = Ancestral Echo summon, 'garrison' = Last Stand defender. */
  spectralKind: 'echo' | 'garrison' | null;
  expiresAtMs: number | null;
  facing: 1 | -1;
  state: UnitActionState;
  attackCooldownMs: number;
  windupRemainingMs: number;
  pendingTargetUid: number | null;
  pendingTargetBase: boolean;
  attackCount: number;
  lastAttackAtMs: number;
  lastDamagedAtMs: number;
  spawnedAtMs: number;
  spawnX: number;
  abilityTimerMs: number;
  deployed: boolean;
  hexUntilMs: number;
  hexAttackMult: number;
  hexMoveMult: number;
  hexDamageTakenMult: number;
  slowUntilMs: number;
  slowMoveMult: number;
  slowAttackMult: number;
  rallyUntilMs: number;
  rallyMoveBonus: number;
  rallyAttackBonus: number;
  invulnerableUntilMs: number;
  chargedAttack: boolean;
  damageDealt: number;
}

export interface ProjectileEffects {
  hex?: UnitDefinition['abilities']['hex'];
  hexBurn?: UnitDefinition['abilities']['hexBurn'];
  burnGround?: UnitDefinition['abilities']['burnGround'];
  slow?: { durationMs: number; moveMult: number; attackMult: number };
  chain?: number;
  knockbackPx?: number;
}

export interface AttackerInfo {
  side: Side;
  uid: number | null;
  unitId: UnitId | 'turret' | 'ability';
  unitClass: UnitClass | 'turret' | 'ability';
  ageIndex: number;
  tags: string[];
  /** Set when the attacker is a fortress turret. */
  turretId?: string;
}

export interface SimProjectile {
  uid: number;
  side: Side;
  style: ProjectileStyle;
  path: ProjectilePath;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  flightMs: number;
  elapsedMs: number;
  arcHeight: number;
  ttlMs: number;
  damage: number;
  hitRadius: number;
  pierceRemaining: number;
  pierceDamageRatio: number;
  splashRadius: number;
  splashFalloff: number;
  targetUid: number | null;
  targetBase: boolean;
  hitUids: number[];
  attacker: AttackerInfo;
  effects: ProjectileEffects;
  ageIndex: number;
  turretLevel: number;
  turretId: string | null;
  /** Lobbed barrage shells burst on the ground and never touch flyers. */
  hitsFlying: boolean;
  alive: boolean;
}

/** A patch of burning ground: enemies standing in it burn. */
export interface SimHazard {
  id: number;
  side: Side;
  x: number;
  radius: number;
  dps: number;
  untilMs: number;
  attacker: AttackerInfo;
}

/** One turret mounted on a fortress slot. */
export interface SimTurret {
  slot: number;
  typeId: string;
  ageIndex: number;
  /** 0 = Mk I .. 2 = Mk III. */
  level: number;
  /** Gold spent on this turret (build + upgrades); selling refunds a share of it. */
  invested: number;
  cooldownMs: number;
  targetUid: number | null;
  aimX: number;
  aimY: number;
  builtAtMs: number;
  /** The fortress's own turret: reforged into each new age's marksman when the side advances. */
  builtIn: boolean;
}

export interface SimBase {
  side: Side;
  x: number;
  hp: number;
  maxHp: number;
  /** Fixed-length array (meta.turretSlots.max); null = empty or locked slot. */
  turrets: Array<SimTurret | null>;
  slotsUnlocked: number;
  lastDamagedAtMs: number;
}

export interface QueueEntry {
  unitId: UnitId;
  def: UnitDefinition;
  spawnMs: number;
}

export interface SideStats {
  unitsDeployed: number;
  kills: number;
  losses: number;
  damageDealt: number;
  fortressDamageDealt: number;
  goldEarned: number;
  goldSpent: number;
  echoEarned: number;
  abilitiesUsed: Record<AbilityId, number>;
  highestAge: number;
  relicHeldMs: number;
  relicCaptures: number;
  damageByUnit: Partial<Record<UnitId, number>>;
  killsByUnit: Partial<Record<UnitId, number>>;
  deployedByUnit: Partial<Record<UnitId, number>>;
  ageReachedAtMs: number[];
  turretUpgrades: number;
  turretsBuilt: number;
  turretsSold: number;
  turretKills: number;
  turretDamage: number;
  slotsUnlocked: number;
  /** Most turrets standing on the walls at the same time. */
  maxTurretsFielded: number;
  /** Distinct turret designs this side built (not counting the free built-in turret). */
  turretTypesBuilt: string[];
  /** Highest turret level reached (0 = Mk I). */
  bestTurretLevel: number;
  lastStands: number;
}

export interface SideState {
  side: Side;
  ageIndex: number;
  gold: number;
  echo: number;
  queue: QueueEntry[];
  queueCooldownMs: number;
  queueSpawnWindowMs: number;
  abilityCooldowns: Record<AbilityId, number>;
  abilityLockoutMs: number;
  doctrines: DoctrineId[];
  pendingDoctrine: boolean;
  lastStandCooldownMs: number;
  incomeMultiplier: number;
  echoGainMultiplier: number;
  /** Veteran Drills rank (each rank: more damage and health for every warrior). */
  drillRank: number;
  /** Elite units unlocked for recruiting (each age's elite is unlocked separately). */
  unlockedElites: UnitId[];
  stats: SideStats;
}

export interface PendingChronoStrike {
  id: number;
  side: Side;
  x: number;
  triggerAtMs: number;
  radius: number;
  damage: number;
  ageIndex: number;
}

export interface RelicState {
  /** -1 (AI) .. +1 (player). */
  control: number;
  owner: Side | null;
  contested: boolean;
  playerCount: number;
  aiCount: number;
  heldSinceMs: number;
  nextSurgeAtMs: number;
}

export interface ChallengeModifiers {
  id: string;
  playerIncomeMult?: number;
  aiIncomeMult?: number;
  playerEchoGainMult?: number;
  aiEchoGainMult?: number;
  disableTurretUpgrades?: boolean;
  disableRelic?: boolean;
  playerStartGoldBonus?: number;
  playerFortressHpMult?: number;
  aiStartAgeBonus?: number;
}

export interface MatchOptions {
  seed: number;
  /** AI difficulty used by the opponent (and by the player side in AI-vs-AI). */
  difficulty: DifficultyId;
  startAgeIndex?: number;
  challenge?: ChallengeModifiers;
  /** Sides that get the age catch-up discount while behind (default: meta.ageCatchUp.sides). AI-vs-AI runs pass
   *  both sides, since both are computer-controlled. */
  catchUpSides?: Side[];
}

export type QueueResult = 'queued' | 'queue_full' | 'insufficient_gold' | 'unit_locked' | 'match_over';
export type UnlockResult = 'ok' | 'insufficient_gold' | 'not_available' | 'already_unlocked' | 'match_over';
export type TurretResult =
  | 'ok'
  | 'insufficient_gold'
  | 'slot_locked'
  | 'slot_occupied'
  | 'slot_empty'
  | 'max_level'
  | 'max_slots'
  | 'not_available'
  | 'disabled'
  | 'match_over';
export type AbilityResult =
  | 'ok'
  | 'insufficient_echo'
  | 'cooldown'
  | 'lockout'
  | 'no_allies'
  | 'needs_target'
  | 'match_over';

export type SimEvent =
  | { type: 'unit_spawned'; uid: number; side: Side; unitId: UnitId; spectral: boolean; reason: 'queue' | 'echo' | 'garrison' | 'deploy' }
  | { type: 'unit_attack'; uid: number; side: Side; windupMs: number; targetX: number; targetY: number; atBase: boolean }
  | { type: 'unit_strike'; uid: number; side: Side; targetX: number; targetY: number; hit: boolean; cleave: boolean }
  | { type: 'unit_hit'; uid: number; side: Side; amount: number; absorbed: number; x: number; y: number; sourceClass: string; critical: boolean }
  | { type: 'unit_died'; uid: number; side: Side; unitId: UnitId; x: number; y: number; killerSide: Side | null; bounty: number; spectral: boolean }
  | { type: 'unit_expired'; uid: number; side: Side; x: number; y: number }
  | { type: 'unit_blink'; uid: number; side: Side; fromX: number; toX: number; y: number }
  | { type: 'unit_shielded'; uid: number; side: Side; amount: number; source: 'barrier' | 'aegis' | 'relic' }
  | { type: 'unit_hexed'; uid: number; side: Side }
  | { type: 'unit_knockback'; uid: number; side: Side; distance: number }
  | { type: 'projectile_spawned'; pid: number; side: Side; style: ProjectileStyle; fromTurret: boolean }
  | { type: 'projectile_impact'; pid: number; side: Side; style: ProjectileStyle; x: number; y: number; splashRadius: number; hitUnit: boolean }
  | { type: 'turret_fired'; side: Side; slot: number; turretId: string; pid: number; muzzleX: number; muzzleY: number; angle: number; level: number; ageIndex: number; aimX: number; aimY: number }
  | { type: 'turret_chain'; side: Side; fromX: number; fromY: number; toX: number; toY: number }
  | { type: 'base_damaged'; side: Side; amount: number; hpRatio: number }
  | { type: 'base_destroyed'; side: Side }
  | { type: 'age_advanced'; side: Side; ageIndex: number }
  | { type: 'turret_built'; side: Side; slot: number; turretId: string; ageIndex: number }
  | { type: 'turret_upgraded'; side: Side; slot: number; turretId: string; level: number }
  | { type: 'turret_sold'; side: Side; slot: number; turretId: string; refund: number }
  | { type: 'drill_upgraded'; side: Side; rank: number }
  | { type: 'turret_slot_unlocked'; side: Side; slot: number }
  | { type: 'ability_cast'; side: Side; ability: AbilityId; x: number; ageIndex: number; uids: number[] }
  | { type: 'chrono_telegraph'; side: Side; id: number; x: number; radius: number; delayMs: number; ageIndex: number }
  | { type: 'chrono_impact'; side: Side; id: number; x: number; radius: number; ageIndex: number; hits: number }
  | { type: 'relic_captured'; side: Side }
  | { type: 'relic_lost'; side: Side }
  | { type: 'relic_surge'; side: Side }
  | { type: 'doctrine_offer'; side: Side; ageIndex: number }
  | { type: 'doctrine_chosen'; side: Side; doctrine: DoctrineId }
  | { type: 'last_stand'; side: Side }
  | { type: 'gold_gain'; side: Side; amount: number; x: number; y: number }
  | { type: 'echo_gain'; side: Side; amount: number; reason: 'kill' | 'advance' | 'relic' | 'defense' | 'combat' }
  | { type: 'fervor'; stacks: number }
  | { type: 'totem_deployed'; uid: number; side: Side; x: number }
  | { type: 'elite_unlocked'; side: Side; unitId: UnitId }
  | { type: 'formation_formed'; side: Side; formation: FormationId; tier: number; x: number; size: number }
  | { type: 'hazard_spawned'; id: number; side: Side; x: number; radius: number; durationMs: number }
  | { type: 'unit_rooted'; uid: number; side: Side; durationMs: number }
  | { type: 'match_finished'; winner: Side };
