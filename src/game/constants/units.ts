import { GAME_CONFIG } from '../config/resolveConfig';
import { AGE_DEFINITIONS, getAgeDefinition } from './ages';
import type { UnitDefinition, UnitId } from '../types';

export const UNIT_DEFINITIONS: Record<UnitId, UnitDefinition> = GAME_CONFIG.units;

export function getUnitsForAge(ageIndex: number): UnitDefinition[] {
  return getAgeDefinition(ageIndex).unitRoster.map((unitId) => UNIT_DEFINITIONS[unitId]);
}

export function getUnitDefinition(unitId: UnitId): UnitDefinition {
  return UNIT_DEFINITIONS[unitId];
}

export function getUnitsUpToAge(ageIndex: number): UnitDefinition[] {
  return AGE_DEFINITIONS.slice(0, Math.max(0, ageIndex) + 1).flatMap((age) =>
    age.unitRoster.map((unitId) => UNIT_DEFINITIONS[unitId]),
  );
}

export function getCheapestUnitCost(ageIndex: number): number {
  return Math.min(...getUnitsForAge(ageIndex).map((unit) => unit.cost));
}
