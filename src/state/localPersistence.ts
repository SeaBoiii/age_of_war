import { AGE_COUNT } from '../game/constants/ages';
import { GAME_CONFIG } from '../game/config/resolveConfig';
import { DIFFICULTY_IDS, UNIT_IDS, type DifficultyId, type UnitId } from '../game/types';
import { detectDefaultQuality } from '../game/view/quality';
import { FACTION_PALETTES, type FactionPaletteId } from '../game/view/theme';
import type { BattlefieldVariant } from '../game/view/BattlefieldRenderer';
import type { ChallengeId, ProgressState, Settings } from './types';

/**
 * Versioned localStorage persistence.
 *  - `aow_echoes_progress_v2`: progression (migrated from the original `age_of_war_progress_v1`)
 *  - `aow_echoes_settings_v1`: audio/graphics/accessibility settings
 * Reads are defensive: corrupt or partial data falls back to defaults field by field.
 */

export const PROGRESS_KEY = 'aow_echoes_progress_v2';
export const LEGACY_PROGRESS_KEY = 'age_of_war_progress_v1';
export const SETTINGS_KEY = 'aow_echoes_settings_v1';

const VARIANTS: BattlefieldVariant[] = ['dawn', 'dusk', 'moonlit', 'tempest'];
const CHALLENGE_IDS: ChallengeId[] = ['iron_bastion', 'echo_storm', 'underdog', 'silent_relic'];

export function defaultProgress(): ProgressState {
  return {
    version: 2,
    shards: 0,
    xp: 0,
    level: 1,
    highestAgeReached: 0,
    selectedDifficulty: 'normal',
    stats: {
      matches: 0,
      wins: 0,
      losses: 0,
      totalKills: 0,
      totalPlayTimeMs: 0,
      fastestWinMs: null,
      longestMatchMs: 0,
      highestDifficultyWon: null,
      turretsBuilt: 0,
      turretKills: 0,
      mostTurretsFielded: 0,
    },
    codex: { discovered: ['militia_swordsman', 'hedge_archer', 'pike_guard'], encountered: [], turrets: [] },
    achievements: {},
    doctrinesUsed: [],
    history: [],
    cosmetics: { unlockedPalettes: ['azure'], palette: 'azure', unlockedVariants: ['dawn'], variant: 'dawn' },
    challengesCompleted: [],
  };
}

export function defaultSettings(): Settings {
  return {
    masterMuted: false,
    musicVolume: 0.55,
    soundtrack: 'echoes',
    sfxVolume: 0.8,
    quality: detectDefaultQuality(),
    reducedMotion: typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
    cameraShake: 0.8,
    showHotkeys: true,
    largeText: false,
  };
}

function num(value: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function unitList(value: unknown): UnitId[] {
  return Array.isArray(value) ? (value.filter((v) => (UNIT_IDS as readonly string[]).includes(v)) as UnitId[]) : [];
}

function turretList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v in GAME_CONFIG.turrets) : [];
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Convert the original v1 save (highest age, shards, meta power upgrades) into v2. */
export function migrateV1(raw: unknown): ProgressState {
  const progress = defaultProgress();
  if (!raw || typeof raw !== 'object') {
    return progress;
  }
  const v1 = raw as { highestAgeUnlocked?: unknown; shards?: unknown; meta?: { incomeLevel?: unknown; baseHpLevel?: unknown } };
  progress.highestAgeReached = Math.floor(num(v1.highestAgeUnlocked, 0, 0, AGE_COUNT - 1));
  // v1's `selectedStartAge` is deliberately dropped: every battle starts in the Hearth Age.
  // Permanent power upgrades were retired in favour of cosmetics: refund every shard spent on them.
  const refund = (level: number) => {
    let total = 0;
    for (let i = 0; i < level; i += 1) {
      total += 2 + i;
    }
    return total;
  };
  const incomeLevel = Math.floor(num(v1.meta?.incomeLevel, 0, 0, 50));
  const baseHpLevel = Math.floor(num(v1.meta?.baseHpLevel, 0, 0, 50));
  progress.shards = Math.floor(num(v1.shards, 0, 0, 1e6)) + refund(incomeLevel) + refund(baseHpLevel);
  return progress;
}

export function sanitizeProgress(raw: unknown): ProgressState {
  const base = defaultProgress();
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const p = raw as Partial<ProgressState>;
  const palettes = Array.isArray(p.cosmetics?.unlockedPalettes)
    ? (p.cosmetics!.unlockedPalettes.filter((id) => id in FACTION_PALETTES) as FactionPaletteId[])
    : base.cosmetics.unlockedPalettes;
  const variants = Array.isArray(p.cosmetics?.unlockedVariants)
    ? p.cosmetics!.unlockedVariants.filter((id) => VARIANTS.includes(id))
    : base.cosmetics.unlockedVariants;
  if (!palettes.includes('azure')) {
    palettes.unshift('azure');
  }
  if (!variants.includes('dawn')) {
    variants.unshift('dawn');
  }
  const palette = p.cosmetics?.palette && palettes.includes(p.cosmetics.palette) ? p.cosmetics.palette : 'azure';
  const variant = p.cosmetics?.variant && variants.includes(p.cosmetics.variant) ? p.cosmetics.variant : 'dawn';
  const discovered = unitList(p.codex?.discovered);
  return {
    version: 2,
    shards: Math.floor(num(p.shards, 0, 0, 1e7)),
    xp: Math.floor(num(p.xp, 0, 0, 1e9)),
    level: Math.floor(num(p.level, 1, 1, 99)),
    highestAgeReached: Math.floor(num(p.highestAgeReached, 0, 0, AGE_COUNT - 1)),
    selectedDifficulty: DIFFICULTY_IDS.includes(p.selectedDifficulty as DifficultyId) ? (p.selectedDifficulty as DifficultyId) : 'normal',
    stats: {
      matches: Math.floor(num(p.stats?.matches, 0, 0)),
      wins: Math.floor(num(p.stats?.wins, 0, 0)),
      losses: Math.floor(num(p.stats?.losses, 0, 0)),
      totalKills: Math.floor(num(p.stats?.totalKills, 0, 0)),
      totalPlayTimeMs: num(p.stats?.totalPlayTimeMs, 0, 0),
      fastestWinMs: typeof p.stats?.fastestWinMs === 'number' ? p.stats.fastestWinMs : null,
      longestMatchMs: num(p.stats?.longestMatchMs, 0, 0),
      highestDifficultyWon: DIFFICULTY_IDS.includes(p.stats?.highestDifficultyWon as DifficultyId)
        ? (p.stats!.highestDifficultyWon as DifficultyId)
        : null,
      turretsBuilt: Math.floor(num(p.stats?.turretsBuilt, 0, 0)),
      turretKills: Math.floor(num(p.stats?.turretKills, 0, 0)),
      mostTurretsFielded: Math.floor(num(p.stats?.mostTurretsFielded, 0, 0, 5)),
    },
    codex: {
      discovered: discovered.length > 0 ? discovered : base.codex.discovered,
      encountered: unitList(p.codex?.encountered),
      turrets: turretList(p.codex?.turrets),
    },
    achievements: typeof p.achievements === 'object' && p.achievements !== null ? { ...p.achievements } : {},
    doctrinesUsed: Array.isArray(p.doctrinesUsed) ? p.doctrinesUsed.filter((d) => d === 'vanguard' || d === 'arcane' || d === 'siege') : [],
    history: Array.isArray(p.history) ? p.history.slice(0, 15) : [],
    cosmetics: { unlockedPalettes: palettes, palette, unlockedVariants: variants, variant },
    challengesCompleted: Array.isArray(p.challengesCompleted) ? p.challengesCompleted.filter((c) => CHALLENGE_IDS.includes(c)) : [],
  };
}

export function loadProgress(): ProgressState {
  const store = storage();
  if (!store) {
    return defaultProgress();
  }
  try {
    const raw = store.getItem(PROGRESS_KEY);
    if (raw) {
      return sanitizeProgress(JSON.parse(raw));
    }
    const legacy = store.getItem(LEGACY_PROGRESS_KEY);
    if (legacy) {
      const migrated = migrateV1(JSON.parse(legacy));
      saveProgress(migrated);
      return migrated;
    }
  } catch {
    // Corrupt save: fall through to defaults without throwing.
  }
  return defaultProgress();
}

export function saveProgress(progress: ProgressState): void {
  try {
    storage()?.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Storage full or unavailable (private mode): progression simply is not persisted.
  }
}

export function loadSettings(): Settings {
  const defaults = defaultSettings();
  try {
    const raw = storage()?.getItem(SETTINGS_KEY);
    if (!raw) {
      return defaults;
    }
    const s = JSON.parse(raw) as Partial<Settings>;
    return {
      masterMuted: typeof s.masterMuted === 'boolean' ? s.masterMuted : defaults.masterMuted,
      musicVolume: num(s.musicVolume, defaults.musicVolume, 0, 1),
      soundtrack: s.soundtrack === 'waterflame' || s.soundtrack === 'echoes' ? s.soundtrack : defaults.soundtrack,
      sfxVolume: num(s.sfxVolume, defaults.sfxVolume, 0, 1),
      quality: s.quality === 'low' || s.quality === 'medium' || s.quality === 'high' ? s.quality : defaults.quality,
      reducedMotion: typeof s.reducedMotion === 'boolean' ? s.reducedMotion : defaults.reducedMotion,
      cameraShake: num(s.cameraShake, defaults.cameraShake, 0, 1),
      showHotkeys: typeof s.showHotkeys === 'boolean' ? s.showHotkeys : defaults.showHotkeys,
      largeText: typeof s.largeText === 'boolean' ? s.largeText : defaults.largeText,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    storage()?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
