import type { DifficultyId } from '../types';
import type { ChallengeModifiers } from '../sim/simTypes';
import type { AchievementId, ChallengeId, MatchSummary, ProgressState } from '../../state/types';
import type { FactionPaletteId } from '../view/theme';
import type { BattlefieldVariant } from '../view/BattlefieldRenderer';

/** Long-term progression is cosmetic or sidegrade only: no permanent combat power is ever granted. */

export interface ChallengeDefinition {
  id: ChallengeId;
  name: string;
  description: string;
  unlockLevel: number;
  modifiers: ChallengeModifiers;
}

export const CHALLENGES: ChallengeDefinition[] = [
  {
    id: 'iron_bastion',
    name: 'Iron Bastion',
    description: 'Turret upgrades are forbidden for both sides. Armies alone decide the war.',
    unlockLevel: 2,
    modifiers: { id: 'iron_bastion', disableTurretUpgrades: true },
  },
  {
    id: 'echo_storm',
    name: 'Echo Storm',
    description: 'The veil is thin: both commanders build Echo Energy twice as fast.',
    unlockLevel: 3,
    modifiers: { id: 'echo_storm', playerEchoGainMult: 2, aiEchoGainMult: 2 },
  },
  {
    id: 'underdog',
    name: 'Underdog',
    description: 'The enemy begins one age ahead. You start with +30% income to catch up.',
    unlockLevel: 4,
    modifiers: { id: 'underdog', aiStartAgeBonus: 1, playerIncomeMult: 1.3 },
  },
  {
    id: 'silent_relic',
    name: 'Silent Relic',
    description: 'The central relic sleeps. A pure tug-of-war with no objective bonuses.',
    unlockLevel: 5,
    modifiers: { id: 'silent_relic', disableRelic: true },
  },
];

export const ACHIEVEMENTS: Record<AchievementId, { name: string; description: string }> = {
  first_victory: { name: 'First Victory', description: 'Win your first battle.' },
  ascendant: { name: 'Ascendant', description: 'Reach the Astral Age in a battle.' },
  relic_keeper: { name: 'Relic Keeper', description: 'Hold the relic for at least half of a battle you win.' },
  echo_maestro: { name: 'Echo Maestro', description: 'Use 10 Echo commands in a single battle.' },
  untouched: { name: 'Untouched Walls', description: 'Win with your fortress above 80% health.' },
  veteran_victor: { name: 'Veteran Victor', description: 'Defeat a Veteran commander.' },
  nightmare_slayer: { name: 'Nightmare Slayer', description: 'Defeat a Nightmare commander.' },
  codex_scholar: { name: 'Codex Scholar', description: 'Discover every unit in the Codex.' },
  comeback: { name: 'Back from the Brink', description: 'Win a battle after your fortress called a Last Stand.' },
  swift_conquest: { name: 'Swift Conquest', description: 'Win in under seven minutes.' },
  doctrinaire: { name: 'Doctrinaire', description: 'Adopt all three doctrines across your battles.' },
  challenger: { name: 'Challenger', description: 'Win any challenge mode.' },
  master_engineer: { name: 'Master Engineer', description: 'Field five turrets on your walls at the same time.' },
  iron_rain: { name: 'Iron Rain', description: 'Your turrets defeat 30 enemies in a single battle.' },
  arsenal: { name: 'Arsenal of Ages', description: 'Build eight different turret designs across your battles.' },
};

export const PALETTE_UNLOCKS: Array<{ id: FactionPaletteId; level: number; shards: number }> = [
  { id: 'azure', level: 1, shards: 0 },
  { id: 'verdant', level: 2, shards: 6 },
  { id: 'amber', level: 3, shards: 8 },
  { id: 'violet', level: 5, shards: 12 },
  { id: 'frost', level: 7, shards: 16 },
];

export const VARIANT_UNLOCKS: Array<{ id: BattlefieldVariant; name: string; level: number; shards: number }> = [
  { id: 'dawn', name: 'Golden Dawn', level: 1, shards: 0 },
  { id: 'dusk', name: 'Ember Dusk', level: 2, shards: 6 },
  { id: 'moonlit', name: 'Moonlit Vigil', level: 4, shards: 10 },
  { id: 'tempest', name: 'Tempest', level: 6, shards: 14 },
];

export const DIFFICULTY_REWARD: Record<DifficultyId, { xp: number; shards: number }> = {
  casual: { xp: 0.7, shards: 2 },
  normal: { xp: 1, shards: 3 },
  veteran: { xp: 1.35, shards: 5 },
  nightmare: { xp: 1.8, shards: 8 },
};

export function xpForLevel(level: number): number {
  return Math.round(120 * Math.pow(level, 1.35));
}

export function levelFromXp(xp: number): number {
  let level = 1;
  let remaining = xp;
  while (remaining >= xpForLevel(level) && level < 99) {
    remaining -= xpForLevel(level);
    level += 1;
  }
  return level;
}

export function xpIntoLevel(xp: number): { level: number; into: number; needed: number } {
  let level = 1;
  let remaining = xp;
  while (remaining >= xpForLevel(level) && level < 99) {
    remaining -= xpForLevel(level);
    level += 1;
  }
  return { level, into: remaining, needed: xpForLevel(level) };
}

export function computeRewards(summary: Omit<MatchSummary, 'rewards'>): { xp: number; shards: number } {
  const won = summary.winner === 'player';
  const mult = DIFFICULTY_REWARD[summary.difficulty];
  const base = 40 + summary.enemiesDefeated * 1.2 + summary.highestAge * 12 + Math.min(40, summary.durationMs / 15000);
  const xp = Math.round((base + (won ? 70 : 0) + (summary.challenge && won ? 40 : 0)) * mult.xp);
  const shards = won ? mult.shards + (summary.challenge ? 2 : 0) : 1;
  return { xp, shards };
}

export function levelUnlocksBetween(before: number, after: number): string[] {
  const out: string[] = [];
  for (const palette of PALETTE_UNLOCKS) {
    if (palette.level > before && palette.level <= after) {
      out.push(`Banner colours available: ${palette.id}`);
    }
  }
  for (const variant of VARIANT_UNLOCKS) {
    if (variant.level > before && variant.level <= after) {
      out.push(`Battlefield variant available: ${variant.name}`);
    }
  }
  for (const challenge of CHALLENGES) {
    if (challenge.unlockLevel > before && challenge.unlockLevel <= after) {
      out.push(`Challenge unlocked: ${challenge.name}`);
    }
  }
  return out;
}

export function isChallengeUnlocked(progress: ProgressState, id: ChallengeId): boolean {
  const challenge = CHALLENGES.find((c) => c.id === id);
  return challenge !== undefined && progress.level >= challenge.unlockLevel;
}
