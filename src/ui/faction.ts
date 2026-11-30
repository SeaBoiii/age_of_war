import type { Side } from '../game/types';
import { FACTION_PALETTES } from '../game/view/theme';
import type { GameUiState } from '../state/types';

/** Faction names and colours for both sides, derived from the player's banner palette. */
export function factionInfo(state: GameUiState, side: Side): { name: string; css: string } {
  const palette = state.progress.cosmetics.palette;
  const id = side === 'player' ? palette : palette === 'crimson' ? 'azure' : 'crimson';
  const def = FACTION_PALETTES[id];
  return { name: def.name.split(' ')[0] ?? def.name, css: def.css };
}
