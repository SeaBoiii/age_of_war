import Phaser from 'phaser';
import { AGE_IDS, type AgeId, type UnitId } from '../types';
import { GAME_CONFIG } from '../config/resolveConfig';

/** Phaser asset keys + lazy, per-age loading of the pre-rendered Blender atlases. */

export const ENV_LAYERS = ['sky', 'far', 'mid', 'ground'] as const;
export type EnvLayerName = (typeof ENV_LAYERS)[number];

export interface EnvLayerMeta {
  name: EnvLayerName;
  file: string;
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
  worldY: number;
  scroll: number;
  displayScale: number;
  depth: number;
}

export interface EnvManifest {
  age: AgeId;
  layers: EnvLayerMeta[];
  props: Record<string, { kind: 'cloud' | 'sway' | 'static' | 'spin' }>;
  points: Record<string, { x: number; y: number }>;
  palette: Record<string, string>;
}

export interface UnitAnimMeta {
  frames: number;
  fps: number;
  loop: boolean;
  impact: number | null;
}

export const unitAtlasKey = (unitId: UnitId) => `unit_${unitId}`;
export const structureKey = (age: AgeId) => `struct_${age}`;
export const envLayerKey = (age: AgeId, layer: EnvLayerName) => `env_${age}_${layer}`;
export const envPropsKey = (age: AgeId) => `envprops_${age}`;
export const envMetaKey = (age: AgeId) => `envmeta_${age}`;
export const portraitKey = (unitId: UnitId) => `portrait_${unitId}`;

export function unitsOfAge(ageIndex: number): UnitId[] {
  const age = AGE_IDS[ageIndex]!;
  return (Object.values(GAME_CONFIG.units) as Array<{ id: UnitId; age: AgeId }>).filter((u) => u.age === age).map((u) => u.id);
}

const queuedKeys = new Set<string>();

/** Queue every asset an age needs. Returns true if anything new was queued. */
export function queueAgeAssets(scene: Phaser.Scene, ageIndex: number): boolean {
  const age = AGE_IDS[Math.max(0, Math.min(AGE_IDS.length - 1, ageIndex))]!;
  const load = scene.load;
  const textures = scene.textures;
  let queued = false;
  const queueAtlas = (key: string, base: string) => {
    if (!textures.exists(key) && !queuedKeys.has(key)) {
      queuedKeys.add(key);
      load.atlas(key, `${base}.webp`, `${base}.json`);
      queued = true;
    }
  };

  for (const unitId of unitsOfAge(ageIndex)) {
    queueAtlas(unitAtlasKey(unitId), `assets/atlases/units/${unitId}`);
  }
  queueAtlas(structureKey(age), `assets/atlases/structures/${age}`);
  queueAtlas(envPropsKey(age), `assets/environments/${age}/props`);
  for (const layer of ENV_LAYERS) {
    const key = envLayerKey(age, layer);
    if (!textures.exists(key) && !queuedKeys.has(key)) {
      queuedKeys.add(key);
      load.image(key, `assets/environments/${age}/${layer}.webp`);
      queued = true;
    }
  }
  const metaKey = envMetaKey(age);
  if (!scene.cache.json.exists(metaKey) && !queuedKeys.has(metaKey)) {
    queuedKeys.add(metaKey);
    load.json(metaKey, `assets/environments/${age}/layers.json`);
    queued = true;
  }
  return queued;
}

/** Forget queued keys that failed so a later attempt can retry them. */
export function markAssetFailed(key: string): void {
  queuedKeys.delete(key);
}

export function isAgeLoaded(scene: Phaser.Scene, ageIndex: number): boolean {
  const age = AGE_IDS[ageIndex]!;
  return (
    scene.textures.exists(structureKey(age)) &&
    scene.textures.exists(envLayerKey(age, 'ground')) &&
    scene.cache.json.exists(envMetaKey(age)) &&
    unitsOfAge(ageIndex).every((id) => scene.textures.exists(unitAtlasKey(id)))
  );
}

export function getEnvManifest(scene: Phaser.Scene, age: AgeId): EnvManifest | null {
  return (scene.cache.json.get(envMetaKey(age)) as EnvManifest | undefined) ?? null;
}

interface AtlasMeta {
  anims?: Record<string, UnitAnimMeta>;
  anchor?: { x: number; y: number };
  anchors?: Record<string, { x: number; y: number }>;
  hasTeam?: boolean;
  /** Pixels-per-metre multiplier the atlas was rendered at (sprites draw at 1/renderScale). */
  renderScale?: number;
}

export function getAtlasMeta(scene: Phaser.Scene, key: string): AtlasMeta {
  const texture = scene.textures.get(key);
  const custom = (texture as unknown as { customData?: { meta?: AtlasMeta } }).customData;
  return custom?.meta ?? {};
}

export function frameAnchor(scene: Phaser.Scene, key: string, frame: string): { x: number; y: number } {
  const meta = getAtlasMeta(scene, key);
  return meta.anchors?.[frame] ?? meta.anchor ?? { x: 0.5, y: 1 };
}

/** Create Phaser animations for a unit atlas once it has loaded. */
export function ensureUnitAnimations(scene: Phaser.Scene, unitId: UnitId): Record<string, UnitAnimMeta> {
  const key = unitAtlasKey(unitId);
  const meta = getAtlasMeta(scene, key).anims ?? {};
  for (const [name, anim] of Object.entries(meta)) {
    const animKey = `${key}_${name}`;
    if (scene.anims.exists(animKey)) {
      continue;
    }
    const frames = Array.from({ length: anim.frames }, (_, index) => ({ key, frame: `${name}_${String(index).padStart(2, '0')}` }));
    scene.anims.create({ key: animKey, frames, frameRate: anim.fps, repeat: anim.loop ? -1 : 0 });
  }
  return meta;
}
