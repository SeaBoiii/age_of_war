import type { TurretRole } from '../game/types';

/** Accent colour per turret role, shared by the HUD, Codex and Chronicle. */
export const TURRET_ROLE_COLORS: Record<TurretRole, string> = {
  marksman: '#ffd36b',
  barrage: '#ff9a5a',
  rapid: '#8fdcff',
};
