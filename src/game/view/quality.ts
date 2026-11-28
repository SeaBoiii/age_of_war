export type QualityPreset = 'low' | 'medium' | 'high';

export interface QualitySettings {
  preset: QualityPreset;
  /** Internal canvas resolution relative to the 1920x1080 world. */
  resolutionScale: number;
  particleScale: number;
  maxParticlesPerEmitter: number;
  ambientParticles: number;
  clouds: number;
  birds: number;
  foregroundProps: number;
  projectileTrails: boolean;
  fortressFx: boolean;
  postFx: boolean;
  unitShadows: boolean;
}

export const QUALITY_PRESETS: Record<QualityPreset, QualitySettings> = {
  low: {
    preset: 'low',
    resolutionScale: 2 / 3,
    particleScale: 0.4,
    maxParticlesPerEmitter: 60,
    ambientParticles: 10,
    clouds: 3,
    birds: 0,
    foregroundProps: 10,
    projectileTrails: false,
    fortressFx: true,
    postFx: false,
    unitShadows: false,
  },
  medium: {
    preset: 'medium',
    resolutionScale: 5 / 6,
    particleScale: 0.7,
    maxParticlesPerEmitter: 140,
    ambientParticles: 24,
    clouds: 5,
    birds: 3,
    foregroundProps: 22,
    projectileTrails: true,
    fortressFx: true,
    postFx: true,
    unitShadows: true,
  },
  high: {
    preset: 'high',
    resolutionScale: 1,
    particleScale: 1,
    maxParticlesPerEmitter: 260,
    ambientParticles: 40,
    clouds: 7,
    birds: 5,
    foregroundProps: 34,
    projectileTrails: true,
    fortressFx: true,
    postFx: true,
    unitShadows: true,
  },
};

/** Conservative default: phones and low-core machines start on Low/Medium. */
export function detectDefaultQuality(): QualityPreset {
  if (typeof navigator === 'undefined') {
    return 'high';
  }
  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  if (coarse && (cores <= 4 || memory <= 3)) {
    return 'low';
  }
  if (coarse || cores <= 4 || memory <= 4) {
    return 'medium';
  }
  return 'high';
}
