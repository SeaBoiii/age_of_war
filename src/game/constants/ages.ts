import { GAME_CONFIG } from '../config/resolveConfig';
import type { AgeDefinition, AgeId, TurretLevelDefinition } from '../types';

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

export function getTurretMaxLevel(ageIndex: number): number {
  return getAgeDefinition(ageIndex).turret.levels.length - 1;
}

export function getTurretLevelDefinition(ageIndex: number, turretLevel: number): TurretLevelDefinition {
  const levels = getAgeDefinition(ageIndex).turret.levels;
  return levels[Math.max(0, Math.min(turretLevel, levels.length - 1))]!;
}

export function getTurretUpgradeCost(ageIndex: number, turretLevel: number): number | null {
  return getTurretLevelDefinition(ageIndex, turretLevel).upgradeCost;
}

export function canUpgradeTurret(ageIndex: number, turretLevel: number): boolean {
  return getTurretUpgradeCost(ageIndex, turretLevel) !== null;
}
