import type { AbilityId, DifficultyId, DoctrineId, Side, UnitClass, UnitId } from '../game/types';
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
  | 'challenger';

export interface Settings {
  masterMuted: boolean;
  musicVolume: number;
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
  };
  codex: { discovered: UnitId[]; encountered: UnitId[] };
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
}

export interface SideHud {
  ageIndex: number;
  baseHp: number;
  baseMaxHp: number;
  turretLevel: number;
  doctrines: DoctrineId[];
  population: number;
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
  turretLabel: string;
  nextTurretLabel: string | null;
  turretUpgradeCost: number | null;
  advanceCost: number | null;
  nextAgeLabel: string | null;
  units: UnitCardHud[];
  queue: { items: UnitId[]; headProgress: number; headEtaMs: number; limit: number; blockedByCap: boolean };
  abilities: AbilityHud[];
  relic: { owner: Side | null; control: number; contested: boolean; playerCount: number; aiCount: number };
  fervorStacks: number;
  doctrineOffer: { ageIndex: number } | null;
  aiVsAi: boolean;
}

export interface MatchSummary {
  winner: Side;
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
}

export type GameCommand =
  | { type: 'start_match' }
  | { type: 'restart_match' }
  | { type: 'return_to_menu' }
  | { type: 'queue_unit'; unitId: UnitId }
  | { type: 'advance_age' }
  | { type: 'upgrade_turret' }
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
  | { type: 'set_debug_ai_vs_ai'; value: boolean };
