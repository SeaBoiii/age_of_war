import type { AbilityId, AgeId, Side } from '../types';

/** Faction colours. The player palette can be swapped by cosmetic banner unlocks. */
export const FACTION_PALETTES = {
  azure: { name: 'Azure Vanguard', color: 0x3f8cff, light: 0x9cc7ff, css: '#3f8cff' },
  crimson: { name: 'Crimson Host', color: 0xe0453a, light: 0xff9b8f, css: '#e0453a' },
  verdant: { name: 'Verdant Oath', color: 0x3fbf6a, light: 0x9df0b5, css: '#3fbf6a' },
  amber: { name: 'Amber Crown', color: 0xf0a531, light: 0xffd88f, css: '#f0a531' },
  violet: { name: 'Violet Covenant', color: 0x9b6bff, light: 0xd2bdff, css: '#9b6bff' },
  frost: { name: 'Frost Wardens', color: 0x5fd3e6, light: 0xc0f3fa, css: '#5fd3e6' },
} as const;

export type FactionPaletteId = keyof typeof FACTION_PALETTES;

export function teamColor(side: Side, playerPalette: FactionPaletteId = 'azure'): number {
  if (side === 'player') {
    return FACTION_PALETTES[playerPalette].color;
  }
  return playerPalette === 'crimson' ? FACTION_PALETTES.azure.color : FACTION_PALETTES.crimson.color;
}

export interface AgeVisualTheme {
  primary: number;
  secondary: number;
  glow: number;
  ambient: 'pollen' | 'wisp' | 'firefly' | 'ember' | 'stardust';
  ambientColor: number;
  hitColor: number;
  css: string;
}

export const AGE_THEME: Record<AgeId, AgeVisualTheme> = {
  hearth: { primary: 0xffc35a, secondary: 0xfff0c2, glow: 0xffb347, ambient: 'pollen', ambientColor: 0xfff3c4, hitColor: 0xfff1c9, css: '#e8a547' },
  arcane: { primary: 0xa58bff, secondary: 0x63d5ff, glow: 0x8d74ff, ambient: 'wisp', ambientColor: 0x9fd8ff, hitColor: 0xd6c8ff, css: '#9b7cff' },
  beast: { primary: 0x7dff8a, secondary: 0xc6ff7a, glow: 0x5ee86b, ambient: 'firefly', ambientColor: 0xe6ff8f, hitColor: 0xe0ffc2, css: '#59c27a' },
  runeforge: { primary: 0xff8a3c, secondary: 0xffd166, glow: 0xff6a1a, ambient: 'ember', ambientColor: 0xffa045, hitColor: 0xffd9a8, css: '#ff8a3c' },
  astral: { primary: 0x9fe8ff, secondary: 0xe4f6ff, glow: 0x6fd8ff, ambient: 'stardust', ambientColor: 0xd9f4ff, hitColor: 0xe9fbff, css: '#8fe3ff' },
};

/** Each age re-skins the Echo commands (name flavour + colour). */
export const ECHO_FLAVOUR: Record<AgeId, Record<AbilityId, string>> = {
  hearth: { rally: 'War Horn', aegis: 'Shield Wall', ancestral_echo: 'Echo of the First Hearth', chrono_strike: 'Sundering Bell' },
  arcane: { rally: 'Mana Surge', aegis: 'Ward Lattice', ancestral_echo: 'Echo of the Pike Line', chrono_strike: 'Starlit Rift' },
  beast: { rally: 'Primal Howl', aegis: 'Barkskin', ancestral_echo: 'Echo of the Ward Circle', chrono_strike: 'Thunderroot' },
  runeforge: { rally: 'Overdrive', aegis: 'Rune Plating', ancestral_echo: 'Echo of the Wild Hunt', chrono_strike: 'Forgefall' },
  astral: { rally: 'Celestial Chorus', aegis: 'Aurora Shell', ancestral_echo: 'Echo of the Iron Giants', chrono_strike: 'Starfall Fracture' },
};

export const FX_DEPTH = {
  sky: -100,
  clouds: -95,
  far: -90,
  birds: -86,
  mid: -80,
  midProps: -78,
  ground: -70,
  backProps: -60,
  relic: -45,
  fortress: -40,
  fortressFx: -35,
  decals: 40,
  turret: 60,
  units: 100,
  projectiles: 700,
  fx: 750,
  foreground: 800,
  overlay: 900,
  flash: 1000,
};
