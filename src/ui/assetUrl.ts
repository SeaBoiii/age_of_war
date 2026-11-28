import type { UnitId } from '../game/types';

/** Resolve public asset URLs under the Vite base path (works on GitHub Pages sub-directories). */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
}

export function portraitUrl(unitId: UnitId): string {
  return assetUrl(`assets/ui/portraits/${unitId}.webp`);
}
