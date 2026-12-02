import { FORMATION_LABELS, type FormationId, type ResolvedGameConfig } from '../types';

const pct = (value: number) => `${Math.round(Math.abs(value - 1) * 100)}%`;

/** One-line effect of a formation at a tier (1 = formation, 2 = grand formation), from the live config. */
export function formationEffect(config: ResolvedGameConfig, id: FormationId, tier: number): string {
  const rules = config.meta.formations;
  const k = tier >= 2 ? 1 : 0;
  switch (id) {
    case 'shield_wall':
      return `melee fighters take ${pct(rules.shieldWall.damageTaken[k])} less damage`;
    case 'volley_line':
      return `ranged fighters attack ${pct(rules.volleyLine.attackSpeed[k])} faster`;
    case 'spearhead':
      return `${pct(rules.spearhead.damage[k])} more damage and ${pct(rules.spearhead.moveSpeed[k])} more speed`;
    default:
      return '';
  }
}

/** What a group needs to form each formation, from the live config. */
export function formationRequirement(config: ResolvedGameConfig, id: FormationId): string {
  const rules = config.meta.formations;
  switch (id) {
    case 'shield_wall':
      return `${rules.shieldWall.minGuards}+ heavy or support warriors in the group`;
    case 'volley_line':
      return `${rules.volleyLine.minRanged}+ ranged and ${rules.volleyLine.minMelee}+ melee warriors`;
    case 'spearhead':
      return `${rules.spearhead.minRaiders}+ light or cavalry warriors and no heavy ones`;
    default:
      return '';
  }
}

export function formationTitle(id: FormationId, tier: number): string {
  return `${tier >= 2 ? 'Grand ' : ''}${FORMATION_LABELS[id]}`;
}
