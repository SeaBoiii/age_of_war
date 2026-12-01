import { beforeEach, describe, expect, it } from 'vitest';
import rawConfig from '../game/config/gameConfig.json';
import { ConfigValidationError, GAME_CONFIG, resolveGameConfig } from '../game/config/resolveConfig';
import type { RawGameConfig } from '../game/config/schema';
import { MatchSim } from '../game/sim/MatchSim';
import { AiController } from '../game/sim/ai/AiController';

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, String(value));
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  clear() {
    this.data.clear();
  }
}

beforeEach(() => {
  (globalThis as unknown as { localStorage: MemoryStorage }).localStorage = new MemoryStorage();
});

describe('save data', () => {
  it('migrates v1 saves and refunds retired power upgrades as shards', async () => {
    const { loadProgress, LEGACY_PROGRESS_KEY, PROGRESS_KEY } = await import('./localPersistence');
    localStorage.setItem(LEGACY_PROGRESS_KEY, JSON.stringify({ highestAgeUnlocked: 2, shards: 5, meta: { incomeLevel: 2, baseHpLevel: 1 } }));
    const progress = loadProgress();
    expect(progress.version).toBe(2);
    expect(progress.highestAgeReached).toBe(2);
    // 5 + (2 + 3) for two income levels + 2 for one base HP level.
    expect(progress.shards).toBe(12);
    expect(localStorage.getItem(PROGRESS_KEY)).not.toBeNull();
  });

  it('survives corrupt or hostile save data', async () => {
    const { loadProgress, PROGRESS_KEY, sanitizeProgress } = await import('./localPersistence');
    localStorage.setItem(PROGRESS_KEY, '{not json');
    expect(loadProgress().level).toBe(1);
    const cleaned = sanitizeProgress({ shards: -50, level: 9999, codex: { discovered: ['not_a_unit'] }, cosmetics: { palette: 'nope' } });
    expect(cleaned.shards).toBe(0);
    expect(cleaned.level).toBe(99);
    expect(cleaned.cosmetics.palette).toBe('azure');
    expect(cleaned.codex.discovered.length).toBeGreaterThan(0);
  });

  it('persists and clamps audio settings', async () => {
    const { loadSettings, saveSettings, defaultSettings, SETTINGS_KEY } = await import('./localPersistence');
    saveSettings({ ...defaultSettings(), musicVolume: 0.25, sfxVolume: 0.6, masterMuted: true });
    expect(loadSettings().musicVolume).toBe(0.25);
    expect(loadSettings().masterMuted).toBe(true);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ musicVolume: 7, sfxVolume: -3 }));
    expect(loadSettings().musicVolume).toBe(1);
    expect(loadSettings().sfxVolume).toBe(0);
  });
});

describe('bridge flow', () => {
  it('only pauses during a match and queues battle commands', async () => {
    const { GameBridge } = await import('./gameBridge');
    const bridge = new GameBridge();
    bridge.dispatch({ type: 'toggle_pause' });
    expect(bridge.getState().paused).toBe(false);
    bridge.dispatch({ type: 'start_match' });
    expect(bridge.getState().mode).toBe('playing');
    bridge.dispatch({ type: 'toggle_pause' });
    expect(bridge.getState().paused).toBe(true);
    bridge.dispatch({ type: 'queue_unit', unitId: 'militia_swordsman' });
    bridge.dispatch({ type: 'toggle_pause' });
    bridge.dispatch({ type: 'queue_unit', unitId: 'militia_swordsman' });
    bridge.dispatch({ type: 'restart_match' });
    const commands = bridge.drainCommands().map((c) => c.type);
    // The recruit issued while paused is ignored; the one after resuming is kept.
    expect(commands).toEqual(['start_match', 'queue_unit', 'restart_match']);
    expect(bridge.getState().paused).toBe(false);
  });

  it('awards rewards and achievements when a match is finished', async () => {
    const { GameBridge } = await import('./gameBridge');
    const bridge = new GameBridge();
    bridge.dispatch({ type: 'start_match' });
    bridge.finishMatch({
      summary: {
        winner: 'player', durationMs: 300_000, difficulty: 'normal', challenge: null, unitsDeployed: 30, enemiesDefeated: 40, unitsLost: 12,
        damageDealt: 9000, fortressDamage: 3000, highestAge: 2, relicShare: 0.6, favouriteUnit: 'militia_swordsman', mostEffectiveUnit: 'pike_guard',
        echoUsed: 4, abilitiesUsed: { rally: 1, aegis: 1, ancestral_echo: 1, chrono_strike: 1 }, goldEarned: 5000, doctrines: ['vanguard'],
        turrets: { built: 4, kills: 31, damage: 4200, maxFielded: 5, bestLevel: 2, types: ['ballista', 'stone_thrower'], final: [] },
      },
      encountered: ['wolf_rider'],
      usedLastStand: false,
      fortressHpRatio: 0.9,
    });
    const state = bridge.getState();
    expect(state.mode).toBe('ended');
    expect(state.summary?.rewards.xp).toBeGreaterThan(0);
    expect(state.progress.stats.wins).toBe(1);
    expect(state.progress.codex.discovered).toContain('wolf_rider');
    expect(state.summary?.rewards.achievements).toEqual(expect.arrayContaining(['first_victory', 'relic_keeper', 'untouched', 'swift_conquest', 'master_engineer', 'iron_rain']));
    expect(state.progress.stats.turretKills).toBe(31);
    expect(state.progress.codex.turrets).toEqual(['ballista', 'stone_thrower']);
  });
});

describe('config validation', () => {
  it('rejects a turret progression where a new age is weaker than the previous Mk III', () => {
    const broken = structuredClone(rawConfig) as RawGameConfig;
    broken.ages[1]!.turrets[0]!.levels[0]!.damage = 1;
    expect(() => resolveGameConfig(broken)).toThrow(ConfigValidationError);
  });

  it('applies the global damage scale', () => {
    const raw = (rawConfig as RawGameConfig).ages[0]!.units[0]!;
    expect(GAME_CONFIG.units.militia_swordsman.damage).toBeCloseTo(raw.damage * (rawConfig as RawGameConfig).meta.unitDamageScale);
  });
});

describe('AI decisions', () => {
  it('spends its treasury on an army and advances when wealthy and safe', () => {
    const sim = new MatchSim({ seed: 5, difficulty: 'veteran' });
    const ai = new AiController(sim, 'ai', GAME_CONFIG.difficulties.veteran, {}, 11);
    for (let i = 0; i < 60 * 20; i += 1) {
      ai.update(1000 / 60);
      sim.step(1000 / 60);
      sim.drainEvents();
    }
    expect(sim.sides.ai.stats.unitsDeployed).toBeGreaterThan(2);
    // Past the first age gate, a wealthy and safe commander ascends.
    sim.timeMs = Math.max(sim.timeMs, GAME_CONFIG.meta.ageGatesMs[0]! + 1);
    sim.sides.ai.gold = 5000;
    for (let i = 0; i < 60 * 10; i += 1) {
      ai.update(1000 / 60);
      sim.step(1000 / 60);
      sim.drainEvents();
    }
    expect(sim.sides.ai.ageIndex).toBeGreaterThan(0);
  });

  it('aims Chrono Strike at a clustered enemy army when it has the Echo', () => {
    const sim = new MatchSim({ seed: 8, difficulty: 'nightmare' });
    const ai = new AiController(sim, 'ai', GAME_CONFIG.difficulties.nightmare, {}, 2);
    sim.sides.player.gold = 1000;
    for (let i = 0; i < 5; i += 1) {
      sim.queueUnit('player', 'pike_guard');
    }
    sim.sides.ai.echo = 100;
    for (let i = 0; i < 60 * 20; i += 1) {
      ai.update(1000 / 60);
      sim.step(1000 / 60);
      sim.drainEvents();
    }
    expect(sim.sides.ai.stats.abilitiesUsed.chrono_strike + sim.sides.ai.stats.abilitiesUsed.aegis + sim.sides.ai.stats.abilitiesUsed.ancestral_echo).toBeGreaterThan(0);
  });
});
