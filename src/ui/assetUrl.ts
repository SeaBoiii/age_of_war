import type { UnitId } from '../game/types';
import { PAINTED_PORTRAITS } from './paintedPortraits';

/** Resolve public asset URLs under the Vite base path (works on GitHub Pages sub-directories). */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
}

/** Card portrait: the painted one when the unit has it, otherwise the Blender render. */
export function portraitUrl(unitId: UnitId): string {
  return assetUrl(PAINTED_PORTRAITS.has(unitId) ? `assets/ui/portraits_painted/${unitId}.webp` : `assets/ui/portraits/${unitId}.webp`);
}

/** Rendered turret portrait (Mk III, head on its mount) produced by the Blender structure build. */
export function turretIconUrl(turretId: string): string {
  return assetUrl(`assets/ui/turrets/${turretId}.webp`);
}
