import type { AbilityId, DifficultyId, DoctrineId, Side, TurretRole, UnitClass, UnitId } from '../game/types';
import type { QualityPreset } from '../game/view/quality';
import type { BattlefieldVariant } from '../game/view/BattlefieldRenderer';
import type { FactionPaletteId } from '../game/view/theme';

export type MatchMode = 'menu' | 'playing' | 'ended';
export type MenuPanel = null | 'howto' | 'codex' | 'settings' | 'progress';

export type ChallengeId = 'iron_bastion' | 'echo_storm' | 'underdog' | 'silent_relic';

export type AchievementId =
  | 'first_victory'
  | 'ascendant'
  | 'relic_keeper'
  | 'echo_maestro'
  | 'untouched'
  | 'veteran_victor'
  | 'nightmare_slayer'
  | 'codex_scholar'
  | 'comeback'
  | 'swift_conquest'
  | 'doctrinaire'
  | 'challenger'
  | 'master_engineer'
  | 'iron_rain'
  | 'arsenal';

/** 'echoes' is the original adaptive score; 'waterflame' plays the licensed track "Glorious Morning". */
export type SoundtrackId = 'echoes' | 'waterflame';

export interface Settings {
  masterMuted: boolean;
  musicVolume: number;
  soundtrack: SoundtrackId;
  sfxVolume: number;
  quality: QualityPreset;
  reducedMotion: boolean;
  cameraShake: number;
  showHotkeys: boolean;
  largeText: boolean;
}

export interface MatchHistoryEntry {
  at: number;
  winner: Side;
  difficulty: DifficultyId;
  challenge: ChallengeId | null;
  durationMs: number;
  highestAge: number;
  kills: number;
}

export interface ProgressState {
  version: 2;
  shards: number;
  xp: number;
  level: number;
  highestAgeReached: number;
  selectedDifficulty: DifficultyId;
  stats: {
    matches: number;
    wins: number;
    losses: number;
    totalKills: number;
    totalPlayTimeMs: number;
    fastestWinMs: number | null;
    longestMatchMs: number;
    highestDifficultyWon: DifficultyId | null;
    turretsBuilt: number;
    turretKills: number;
    mostTurretsFielded: number;
  };
  /** `turrets` lists every turret design the player has built at least once. */
  codex: { discovered: UnitId[]; encountered: UnitId[]; turrets: string[] };
  achievements: Partial<Record<AchievementId, number>>;
  doctrinesUsed: DoctrineId[];
  history: MatchHistoryEntry[];
  cosmetics: {
    unlockedPalettes: FactionPaletteId[];
    palette: FactionPaletteId;
    unlockedVariants: BattlefieldVariant[];
    variant: BattlefieldVariant;
  };
  challengesCompleted: ChallengeId[];
}

export interface AbilityHud {
  id: AbilityId;
  name: string;
  flavour: string;
  hotkey: string;
  description: string;
  cost: number;
  cooldownMs: number;
  cooldownTotalMs: number;
  lockoutMs: number;
  ready: boolean;
  affordable: boolean;
}

export interface UnitCardHud {
  unitId: UnitId;
  name: string;
  role: string;
  unitClass: UnitClass;
  cost: number;
  spawnMs: number;
  queuedCount: number;
  affordable: boolean;
  hp: number;
  dps: number;
  range: number;
  hotkey: string;
  /** Elite units: locked until unlocked (once per age), with their elite ability. */
  elite: {
    locked: boolean;
    unlockCost: number;
    affordable: boolean;
    abilityName: string;
    abilityText: string;
    icon: string;
  } | null;
}

export interface SideHud {
  ageIndex: number;
  baseHp: number;
  baseMaxHp: number;
  turretCount: number;
  slotsUnlocked: number;
  /** Highest turret mark on the fortress (0 = Mk I), -1 with no turrets. */
  bestTurretLevel: number;
  doctrines: DoctrineId[];
  population: number;
}

export interface TurretHud {
  typeId: string;
  name: string;
  role: TurretRole;
  ageIndex: number;
  level: number;
  levelLabel: string;
  dps: number;
  range: number;
  upgradeCost: number | null;
  nextDps: number | null;
  sellValue: number;
  /** Built in an earlier age than the fortress is in now. */
  outdated: boolean;
  engaged: boolean;
}

export interface TurretSlotHud {
  slot: number;
  state: 'locked' | 'empty' | 'turret';
  turret: TurretHud | null;
}

export interface TurretOptionHud {
  typeId: string;
  name: string;
  role: TurretRole;
  description: string;
  buildCost: number;
  dps: number;
  range: number;
  canHitFlying: boolean;
  affordable: boolean;
  /** Age the design comes from; older designs are cheaper and weaker. */
  ageIndex: number;
  older: boolean;
}

export interface FortificationsHud {
  slots: TurretSlotHud[];
  options: TurretOptionHud[];
  slotsUnlocked: number;
  maxSlots: number;
  unlockCost: number | null;
  upgradesDisabled: boolean;
  power: number;
}

/**
 * Per-frame view of the battlefield for the lane map. Mutated in place by the scene (never part of the
 * React state, so it costs no re-renders); the map reads it on its own animation frame.
 */
export interface LiveView {
  active: boolean;
  worldWidth: number;
  viewLeft: number;
  viewWidth: number;
  follow: boolean;
  relicX: number;
  relicOwner: Side | null;
  bases: [number, number];
  /** Packed markers: x, side (0 = player, 1 = ai), flying (0/1), repeated `unitCount` times. */
  units: Float32Array;
  unitCount: number;
}

export interface BattleHud {
  timeMs: number;
  gold: number;
  income: number;
  echo: number;
  echoMax: number;
  player: SideHud;
  ai: SideHud;
  populationCap: number;
  fortifications: FortificationsHud;
  /** Both commanders' resources while spectating (null in a normal match). */
  spectator: { player: SpectatorSideHud; ai: SpectatorSideHud } | null;
  advanceCost: number | null;
  /** Time until the next age opens on the shared timetable (0 = open now). */
  advanceGateMs: number;
  /** Veteran Drills (final age): current rank, price of the next rank (null = unavailable or maxed). */
  drills: { rank: number; maxRanks: number; cost: number | null; bonusPct: number };
  /** Seconds left of the Bastion of Ages (fortresses cannot fall below 25%), 0 once it has faded. */
  bastionMs: number;
  nextAgeLabel: string | null;
  units: UnitCardHud[];
  queue: { items: UnitId[]; headProgress: number; headEtaMs: number; limit: number; blockedByCap: boolean };
  abilities: AbilityHud[];
  relic: { owner: Side | null; control: number; contested: boolean; playerCount: number; aiCount: number };
  fervorStacks: number;
  doctrineOffer: { ageIndex: number } | null;
  aiVsAi: boolean;
}

/** Watch mode: two AI commanders fight while the player spectates. */
export interface SpectateSetup {
  enabled: boolean;
  left: DifficultyId;
  right: DifficultyId;
  speed: 1 | 2 | 4;
}

/** One line of live battle commentary in watch mode. */
export interface FeedEntry {
  id: number;
  side: Side | null;
  text: string;
  ageIndex: number;
  atMs: number;
}

export interface SpectatorSideHud {
  gold: number;
  income: number;
  echo: number;
  army: number;
  kills: number;
  turrets: Array<{ typeId: string; role: TurretRole; level: number; ageIndex: number } | null>;
  slotsUnlocked: number;
  topUnits: Array<{ unitId: UnitId; count: number }>;
}

export interface SpectatorSummary {
  left: DifficultyId;
  right: DifficultyId;
  ages: [number, number];
  kills: [number, number];
  turretKills: [number, number];
  fortressDamage: [number, number];
  echoUsed: [number, number];
}

export interface MatchTurretSummary {
  built: number;
  kills: number;
  damage: number;
  maxFielded: number;
  bestLevel: number;
  types: string[];
  /** Turrets standing at the end of the battle, by slot. */
  final: Array<{ typeId: string; level: number } | null>;
}

export interface MatchSummary {
  winner: Side;
  /** Present when the match was watched rather than played: no rewards are granted. */
  spectator?: SpectatorSummary;
  durationMs: number;
  difficulty: DifficultyId;
  challenge: ChallengeId | null;
  unitsDeployed: number;
  enemiesDefeated: number;
  unitsLost: number;
  damageDealt: number;
  fortressDamage: number;
  highestAge: number;
  relicShare: number;
  favouriteUnit: UnitId | null;
  mostEffectiveUnit: UnitId | null;
  echoUsed: number;
  abilitiesUsed: Record<AbilityId, number>;
  /** The player's fortifications for this battle. */
  turrets: MatchTurretSummary;
  goldEarned: number;
  doctrines: DoctrineId[];
  rewards: {
    xp: number;
    shards: number;
    levelBefore: number;
    levelAfter: number;
    unlocks: string[];
    achievements: AchievementId[];
  };
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'good' | 'warn' | 'bad' | 'echo';
}

export interface GameUiState {
  mode: MatchMode;
  panel: MenuPanel;
  paused: boolean;
  settings: Settings;
  progress: ProgressState;
  difficulty: DifficultyId;
  challenge: ChallengeId | null;
  hud: BattleHud | null;
  summary: MatchSummary | null;
  toasts: ToastMessage[];
  targeting: AbilityId | null;
  debugAiVsAi: boolean;
  debugLogs: string[];
  loading: { loaded: number; total: number; ready: boolean };
  cinematic: 'none' | 'victory' | 'defeat';
  /** The fortification panel (turret slots) and the slot it is focused on. */
  turretPanel: { open: boolean; slot: number };
  spectate: SpectateSetup;
  feed: FeedEntry[];
}

export type GameCommand =
  | { type: 'start_match' }
  | { type: 'restart_match' }
  | { type: 'return_to_menu' }
  | { type: 'queue_unit'; unitId: UnitId }
  | { type: 'unlock_elite'; unitId: UnitId }
  | { type: 'advance_age' }
  | { type: 'buy_drill' }
  | { type: 'build_turret'; slot: number; turretId: string }
  | { type: 'upgrade_turret'; slot: number }
  | { type: 'sell_turret'; slot: number }
  | { type: 'unlock_turret_slot' }
  | { type: 'set_turret_panel'; open: boolean; slot?: number }
  | { type: 'start_spectate' }
  | { type: 'set_spectate'; patch: Partial<Omit<SpectateSetup, 'enabled'>> }
  | { type: 'cast_ability'; ability: AbilityId; targetX?: number }
  | { type: 'begin_targeting'; ability: AbilityId }
  | { type: 'cancel_targeting' }
  | { type: 'choose_doctrine'; doctrine: DoctrineId }
  | { type: 'toggle_pause' }
  | { type: 'set_paused'; value: boolean }
  | { type: 'set_panel'; panel: MenuPanel }
  | { type: 'update_settings'; patch: Partial<Settings> }
  | { type: 'set_difficulty'; difficulty: DifficultyId }
  | { type: 'set_challenge'; challenge: ChallengeId | null }
  | { type: 'set_palette'; palette: FactionPaletteId }
  | { type: 'set_variant'; variant: BattlefieldVariant }
  | { type: 'unlock_cosmetic'; kind: 'palette' | 'variant'; id: string }
  | { type: 'set_debug_ai_vs_ai'; value: boolean }
  | { type: 'camera'; action: 'jump' | 'follow' | 'free' | 'home' | 'enemy'; x?: number };
