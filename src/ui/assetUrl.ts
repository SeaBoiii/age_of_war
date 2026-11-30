import type { UnitId } from '../game/types';

/** Resolve public asset URLs under the Vite base path (works on GitHub Pages sub-directories). */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
}

export function portraitUrl(unitId: UnitId): string {
  return assetUrl(`assets/ui/portraits/${unitId}.webp`);
}

/** Rendered turret portrait (Mk III, head on its mount) produced by the Blender structure build. */
export function turretIconUrl(turretId: string): string {
  return assetUrl(`assets/ui/turrets/${turretId}.webp`);
}
