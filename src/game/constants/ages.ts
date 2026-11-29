import { GAME_CONFIG } from '../config/resolveConfig';
import type { AgeDefinition, AgeId, TurretDefinition } from '../types';

export const AGE_DEFINITIONS: AgeDefinition[] = GAME_CONFIG.ages;
export const AGE_COUNT = AGE_DEFINITIONS.length;

export function clampAgeIndex(ageIndex: number): number {
  return Math.max(0, Math.min(Math.floor(ageIndex), AGE_COUNT - 1));
}

export function ageIndexToId(ageIndex: number): AgeId {
  return AGE_DEFINITIONS[clampAgeIndex(ageIndex)]!.id;
}

export function getAgeDefinition(ageIndex: number): AgeDefinition {
  return AGE_DEFINITIONS[clampAgeIndex(ageIndex)]!;
}

export function getAgeLabel(ageIndex: number): string {
  return getAgeDefinition(ageIndex).label;
}

export function canAdvanceAge(ageIndex: number): boolean {
  return ageIndex < AGE_COUNT - 1;
}

/** Turret types a fortress can build while in the given age. */
export function getAgeTurrets(ageIndex: number): TurretDefinition[] {
  return getAgeDefinition(ageIndex).turrets;
}
